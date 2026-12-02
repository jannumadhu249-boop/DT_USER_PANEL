import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import Sidebar from "./Sidebar";
import Header from "./Header";
import Footer from "./Footer";
import { CheckCircle2, Download, Sparkles } from "lucide-react";
import { getStoredUser } from "../utils/user";
import { getAuthToken, getMemberIdFromToken, readPaymentReceipt } from "../utils/paymentReceipt";
import { URLS } from "../url";
import "../styles/Dashboard.css";
import "../styles/MakePayment.css";


// Profile identity shown on the receipt: both the client name and the file
// number come from getMemberProfile. The dashboard header is only a file
// number fallback when the profile call fails.
const fetchProfileIdentity = async () => {
  const token = getAuthToken();
  if (!token) return { clientName: "", fileNumber: "" };

  const headers = { "Content-Type": "application/json", Authorization: `Bearer ${token}` };

  try {
    const res = await fetch(URLS.GetProfile, { method: "POST", headers });
    const result = res.ok ? await res.json().catch(() => null) : null;
    const data = result?.data || {};
    const clientName = String(data.name || "").trim();
    const fileNo = data.file_no;
    if (clientName || fileNo) {
      return { clientName, fileNumber: fileNo ? String(fileNo) : "" };
    }
  } catch {
    // Fall through to the dashboard request.
  }

  try {
    const res = await fetch(URLS.GetDashboard, {
      method: "POST",
      headers,
      body: JSON.stringify({}),
    });
    const result = res.ok ? await res.json().catch(() => null) : null;
    const fileNo = result?.data?.header?.file_no ?? result?.data?.member?.file_no;
    if (fileNo) return { clientName: "", fileNumber: String(fileNo) };
  } catch {
    // No file number available; the receipt line renders a dash.
  }

  return { clientName: "", fileNumber: "" };
};

// Receipt written by the checkout return trip (verifyAndUpdatePayment
// confirmation) and read back so a refresh never loses it.
const readStoredReceipt = () => readPaymentReceipt(getMemberIdFromToken());

const formatMoney = (value, currencyCode = "USD") => {
  const amount = Number(value);
  const code = String(currencyCode || "USD").toUpperCase();
  if (!Number.isFinite(amount)) return "—";
  try {
    return new Intl.NumberFormat("en-US", { style: "currency", currency: code }).format(amount);
  } catch {
    return `${amount.toFixed(2)} ${code}`;
  }
};

const formatDateTime = (value) => {
  if (!value) return "—";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return "—";
  return parsed.toLocaleString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

// Receipt lines of a SUCCESS payment: only the verifyAndUpdatePayment fields,
// plus the file number that identifies the tax file.
const buildReceiptRows = (receipt, fileNumber) => [
  { label: "File Number", value: fileNumber || "—" },
  {
    label: "Transaction ID",
    value: receipt.transactionId || receipt.payglocalGid || receipt.paymentId || "—",
  },
  {
    label: "Paid Amount",
    value: formatMoney(receipt.paidAmount ?? receipt.amount, receipt.currency),
    highlight: true,
  },
  { label: "Payment Status", value: receipt.paymentStatus || "SUCCESS", status: true },
  { label: "Paid On", value: formatDateTime(receipt.paidAt) },
];

const PaymentCompleted = ({
  receipt = null,
  transactionId = "",
  paymentId = "",
  paidDate = "—",
  formattedAmount = "",
  onGoToDashboard,
  onViewTaxReturns,
  standalone = true,
}) => {
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(true);
  // The client name is only ever taken from getMemberProfile. The stored user
  // seeds the file number so that line does not flash a dash on first paint.
  const [fileNumber, setFileNumber] = useState(() => getStoredUser()?.file_no || "");
  const [clientName, setClientName] = useState("");

  useEffect(() => {
    let active = true;
    fetchProfileIdentity().then((identity) => {
      if (!active) return;
      if (identity.fileNumber) setFileNumber(identity.fileNumber);
      if (identity.clientName) setClientName(identity.clientName);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const handleResize = () => setSidebarOpen(window.innerWidth > 768);
    handleResize();
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  const handleDashboard = () => {
    if (typeof onGoToDashboard === "function") {
      onGoToDashboard();
    } else {
      navigate("/client-dashboard");
    }
  };

  const handleViewTaxReturns = () => {
    if (typeof onViewTaxReturns === "function") {
      onViewTaxReturns();
    } else {
      navigate("/dashboard/download");
    }
  };

  // The backend-confirmed receipt wins; the older props stay as a fallback so
  // the standalone route still renders when nothing is stored yet.
  const confirmedReceipt = receipt || readStoredReceipt();

  const receiptRows = confirmedReceipt
    ? buildReceiptRows(confirmedReceipt, fileNumber)
    : [
        { label: "File Number", value: fileNumber || "—" },
        { label: "Transaction ID", value: transactionId || "—" },
        ...(paymentId ? [{ label: "Payment ID", value: paymentId }] : []),
        { label: "Payment Date", value: paidDate || "—" },
        { label: "Total Amount Paid", value: formattedAmount || "—", highlight: true },
      ];

  const card = (
    <div className="mp-success-card">
      <div className="mp-success-icon-wrapper">
        <CheckCircle2 size={54} />
      </div>

      <h3 className="mp-success-title">Payment Successfully Verified!</h3>
      <p className="mp-success-subtitle">
        {clientName
          ? `Thank you, ${clientName}. Your tax filing process is officially underway.`
          : "Your tax filing process is officially underway."}
      </p>

      <div className="mp-receipt-box">
        {receiptRows.map((row) => (
          <div className="mp-receipt-row" key={row.label}>
            <span className="mp-receipt-label">{row.label}</span>
            {row.status ? (
              <span
                className={`mp-receipt-status-pill${String(row.value).toUpperCase() === "SUCCESS" ? " success" : ""
                  }`}
              >
                {row.value}
              </span>
            ) : (
              <span
                className="mp-receipt-value"
                style={row.highlight ? { color: "#2c2f7e", fontSize: "1.15rem" } : undefined}
              >
                {row.value}
              </span>
            )}
          </div>
        ))}
      </div>

      <div className="mp-actions-group">
        <button className="mp-btn-primary" onClick={handleDashboard}>
          <Sparkles size={18} />
          Go to Dashboard
        </button>
        <button className="mp-btn-secondary" onClick={handleViewTaxReturns}>
          <Download size={18} />
          View Tax Returns
        </button>
      </div>
    </div>
  );

  if (!standalone) {
    return card;
  }

  return (
    <div className="dashboard-container">
      <Sidebar sidebarOpen={sidebarOpen} setSidebarOpen={setSidebarOpen} />
      {sidebarOpen && (
        <div className="sidebar-overlay" onClick={() => setSidebarOpen(false)} />
      )}
      <main className="main-content">
        <Header sidebarOpen={sidebarOpen} setSidebarOpen={setSidebarOpen} />
        <div className="make-payment-container">
          <div className="mp-breadcrumb">
            <a href="/dashboard">Home</a>
            <span className="mp-breadcrumb-separator">›</span>
            <a href="/dashboard/make-payment">Make Payment</a>
            <span className="mp-breadcrumb-separator">›</span>
            <span className="mp-breadcrumb-current">Payment Completed</span>
          </div>
          {card}
        </div>
        <Footer />
      </main>
    </div>
  );
};

export default PaymentCompleted;
