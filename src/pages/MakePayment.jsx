import React, { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import Sidebar from "../Components/Sidebar";
import Header from "../Components/Header";
import Footer from "../Components/Footer";
import PaymentCompleted from "../Components/PaymentCompleted";
import {
  Lock,
  FileText,
  Loader2,
  Check,
  BadgeCheck,
  ShieldCheck,
  Clock,
  ArrowLeft,
} from "lucide-react";
import { getStoredUser } from "../utils/user";
import { URLS } from "../url";
import "../styles/Dashboard.css";
import "../styles/MakePayment.css";

// Storage keys used by the PayGlocal round trip
const PENDING_PAYMENT_KEY = "pending_payment";
const PAYMENT_SNAPSHOT_KEY = "dt_payment_snapshot";
const PAYMENT_OUTCOME_KEY = "dt_payment_outcome";
const PAYMENT_RECEIPT_KEY = "dt_payment_receipt";

// Auth token created at login; both storages are used across the panel
const getAuthToken = () =>
  localStorage.getItem("token") || sessionStorage.getItem("token") || "";

// member_id is signed into the login JWT
const getMemberIdFromToken = (token = getAuthToken()) => {
  try {
    if (!token) return "";
    const base64Url = token.split(".")[1];
    if (!base64Url) return "";
    const base64 = base64Url.replace(/-/g, "+").replace(/_/g, "/");
    const jsonPayload = decodeURIComponent(
      atob(base64)
        .split("")
        .map((c) => "%" + ("00" + c.charCodeAt(0).toString(16)).slice(-2))
        .join("")
    );
    const parsed = JSON.parse(jsonPayload);
    return parsed.member_id || parsed.id || parsed.userId || "";
  } catch {
    return "";
  }
};

const readPendingPayment = () => {
  try {
    const raw =
      localStorage.getItem(PENDING_PAYMENT_KEY) || sessionStorage.getItem(PENDING_PAYMENT_KEY);
    const pending = JSON.parse(raw || "null");
    return pending && typeof pending === "object" ? pending : null;
  } catch {
    return null;
  }
};

const savePendingPayment = (context) => {
  try {
    const serialized = JSON.stringify(context);
    localStorage.setItem(PENDING_PAYMENT_KEY, serialized);
    sessionStorage.setItem(PENDING_PAYMENT_KEY, serialized);
  } catch {
  }
};

const clearPendingPayment = () => {
  try {
    localStorage.removeItem(PENDING_PAYMENT_KEY);
    sessionStorage.removeItem(PENDING_PAYMENT_KEY);
  } catch {
  }
};

// Last confirmed calculatePayment payload
const readPaymentSnapshot = (memberId = "") => {
  try {
    const saved = JSON.parse(localStorage.getItem(PAYMENT_SNAPSHOT_KEY) || "null");
    if (!saved || !saved.details) return null;
    if (memberId && saved.memberId && saved.memberId !== memberId) return null;
    return saved.details;
  } catch {
    return null;
  }
};

const savePaymentSnapshot = (details) => {
  try {
    localStorage.setItem(
      PAYMENT_SNAPSHOT_KEY,
      JSON.stringify({ memberId: details?.member_id || "", details, savedAt: Date.now() })
    );
  } catch {
  }
};

const clearPaymentSnapshot = () => {
  try {
    localStorage.removeItem(PAYMENT_SNAPSHOT_KEY);
  } catch {
  }
};

// Clears PayGlocal return parameters so a refresh does not verify again.
const clearReturnQuery = () => {
  if (typeof window === "undefined") return;
  window.history.replaceState(
    {},
    document.title,
    `${window.location.pathname}${window.location.hash}`
  );
};

// Gateway status is only used to recognise a completed payment. Every other
// outcome is displayed with the status returned by the backend.
const SUCCESS_STATUSES = ["SUCCESS", "SUCCESSFUL", "COMPLETED", "PAID"];

const normalizeStatus = (value = "") =>
  String(value || "").trim().toUpperCase().replace(/[\s-]+/g, "_");

const isSuccessStatus = (status) =>
  SUCCESS_STATUSES.includes(normalizeStatus(status));

// Amounts always follow the currency reported by calculatePayment.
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

const formatDateValue = (value) => {
  if (!value) return "";
  const parsed = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(parsed.getTime())) return "";
  return parsed.toLocaleString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

const formatNow = () => formatDateValue(new Date());

// Receipt shown on the completed step. Every value comes from the
// verifyAndUpdatePayment response of a SUCCESS payment; the camelCase keys are
// read too so a receipt restored from storage keeps the same shape.
const toReceipt = (source = {}, fallback = {}) => {
  const toAmount = (value, fallbackValue = 0) => {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
    const fallbackParsed = Number(fallbackValue);
    return Number.isFinite(fallbackParsed) ? fallbackParsed : 0;
  };

  return {
    paymentId: String(source.payment_id ?? source.paymentId ?? ""),
    transactionId: String(source.transaction_id ?? source.transactionId ?? ""),
    payglocalGid: String(source.payglocal_gid ?? source.payglocalGid ?? fallback.gid ?? ""),
    paidAmount: toAmount(source.paid_amount ?? source.paidAmount ?? source.amount, fallback.amount),
    referralBonusUsed: toAmount(source.referral_bonus_used ?? source.referralBonusUsed, 0),
    referralCreditUsed: toAmount(source.referral_credit_used ?? source.referralCreditUsed, 0),
    payableAmount: toAmount(source.payable_amount ?? source.payableAmount, 0),
    totalSettledAmount: toAmount(source.total_settled_amount ?? source.totalSettledAmount, 0),
    currency: String(source.currency || fallback.currency || "USD").toUpperCase(),
    paymentStatus: normalizeStatus(source.payment_status ?? source.paymentStatus) || "SUCCESS",
    paidAt: source.paid_at ?? source.paidAt ?? fallback.paidAt ?? "",
  };
};

// Last outcome returned by verifyAndUpdatePayment. A refresh restores this view
// instead of silently showing an empty payment form.
const readPaymentOutcome = (memberId = "") => {
  try {
    const saved = JSON.parse(sessionStorage.getItem(PAYMENT_OUTCOME_KEY) || "null");
    if (!saved || !saved.outcome) return null;
    if (memberId && saved.memberId && saved.memberId !== memberId) return null;
    return saved.outcome;
  } catch {
    return null;
  }
};

const savePaymentOutcome = (outcome) => {
  try {
    sessionStorage.setItem(
      PAYMENT_OUTCOME_KEY,
      JSON.stringify({ memberId: getMemberIdFromToken(), outcome })
    );
  } catch {
  }
};

const clearPaymentOutcome = () => {
  try {
    sessionStorage.removeItem(PAYMENT_OUTCOME_KEY);
  } catch {
  }
};

// Receipt of the last backend-confirmed payment, used to restore the receipt
// fields after a refresh (the receipt is only shown when the backend still
// reports a successful payment_status).
const readPaymentReceipt = (memberId = "") => {
  try {
    const saved = JSON.parse(localStorage.getItem(PAYMENT_RECEIPT_KEY) || "null");
    if (!saved || !saved.receipt) return null;
    if (memberId && saved.memberId && saved.memberId !== memberId) return null;
    return saved.receipt;
  } catch {
    return null;
  }
};

const savePaymentReceipt = (receipt) => {
  try {
    localStorage.setItem(
      PAYMENT_RECEIPT_KEY,
      JSON.stringify({ memberId: receipt?.memberId || getMemberIdFromToken(), receipt })
    );
  } catch {
  }
};

const PAYMENT_NOT_CONFIRMED_MESSAGE =
  "The payment gateway did not report this payment as successful. Only a status confirmed as successful by the server completes the payment.";

const PAYMENT_STATUS_UNKNOWN_MESSAGE =
  "We could not confirm this payment with the server. Please reload this page in a few minutes to check the status again.";

// Status view for a payment the backend did not confirm as successful. It shows
// exactly the status returned by verifyAndUpdatePayment and never renders a
// success receipt.
const PaymentOutcomeCard = ({ outcome, notice, onBack, onRetry }) => (
  <div className="mp-outcome-card">
    <div className="mp-outcome-icon">
      <Clock size={54} />
    </div>

    <h3 className="mp-success-title">Payment Not Completed</h3>
    <p className="mp-success-subtitle">{outcome.message || PAYMENT_NOT_CONFIRMED_MESSAGE}</p>

    <div className="mp-receipt-box">
      <div className="mp-receipt-row">
        <span className="mp-receipt-label">Transaction ID</span>
        <span className="mp-receipt-value">{outcome.gid || "—"}</span>
      </div>
      <div className="mp-receipt-row">
        <span className="mp-receipt-label">Merchant Transaction ID</span>
        <span className="mp-receipt-value">{outcome.merchantTxnId || "—"}</span>
      </div>
      {outcome.paymentId && (
        <div className="mp-receipt-row">
          <span className="mp-receipt-label">Payment ID</span>
          <span className="mp-receipt-value">{outcome.paymentId}</span>
        </div>
      )}
      <div className="mp-receipt-row">
        <span className="mp-receipt-label">Amount</span>
        <span className="mp-receipt-value">
          {Number(outcome.amount) > 0 ? formatMoney(outcome.amount, outcome.currency) : "—"}
        </span>
      </div>
      <div className="mp-receipt-row">
        <span className="mp-receipt-label">Payment Status</span>
        <span className="mp-outcome-status-pill">{outcome.status || "—"}</span>
      </div>
      {Number(outcome.checkedAt) > 0 && (
        <div className="mp-receipt-row">
          <span className="mp-receipt-label">Last Checked</span>
          <span className="mp-receipt-value">
            {formatDateValue(new Date(Number(outcome.checkedAt)))}
          </span>
        </div>
      )}
    </div>

    <p className="mp-outcome-note">
      This payment is treated as completed only when the server confirms a successful payment
      status.
    </p>

    {notice && <div className="mp-promo-message error">{notice}</div>}

    <div className="mp-actions-group">
      <button className="mp-btn-secondary" onClick={onBack}>
        <ArrowLeft size={18} />
        Back to Calculate Payment
      </button>

      {outcome.retryAllowed && (
        <button className="mp-btn-primary" onClick={onRetry}>
          <Lock size={18} />
          Retry Payment
        </button>
      )}
    </div>
  </div>
);

const MakePayment = () => {
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [user, setUser] = useState(null);
  const [loadingStatus, setLoadingStatus] = useState(true);
  const [fileStatusObj, setFileStatusObj] = useState(null);
  const [error, setError] = useState(null);

  // calculatePayment result: the whole payload is kept so the summary and
  // receipt can read the raw keys without extra mapping state.
  const [paymentDetails, setPaymentDetails] = useState(null);
  const [loadingPaymentDetails, setLoadingPaymentDetails] = useState(false);

  // initiatePayment / verifyAndUpdatePayment state
  const [activeStep, setActiveStep] = useState(1);
  const [isProcessing, setIsProcessing] = useState(false);
  const [transactionId, setTransactionId] = useState("");
  const [paidAmount, setPaidAmount] = useState(0);
  const [paidDate, setPaidDate] = useState("");
  // Receipt fields as returned by verifyAndUpdatePayment for a SUCCESS payment.
  const [paymentReceipt, setPaymentReceipt] = useState(null);
  const [paymentError, setPaymentError] = useState(null);
  const [returnCheckTick, setReturnCheckTick] = useState(0);

  // A payment the backend did not confirm as successful is rendered by the
  // dedicated status view instead of the payment form / receipt.
  const [paymentOutcome, setPaymentOutcome] = useState(null);
  const [isVerifying, setIsVerifying] = useState(false);

  const verificationRef = useRef(false);
  const verificationKeyRef = useRef("");
  const paymentDetailsLoadingRef = useRef(false);
  const navigate = useNavigate();

  // calculatePayment----------
  const fetchPaymentDetails = async () => {
    const token = getAuthToken();
    if (!token) {
      setPaymentError("Authentication required. Please log in again.");
      return null;
    }

    // StrictMode mounts effects twice in development; one request is enough
    if (paymentDetailsLoadingRef.current) return null;
    paymentDetailsLoadingRef.current = true;
    setLoadingPaymentDetails(true);

    try {
      const res = await fetch(URLS.GetPayment, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({}),
      });

      const response = await res.json().catch(() => null);

      // 409: the member already has an open PayGlocal transaction
      if (res.status === 409) {
        const snapshot = readPaymentSnapshot(getMemberIdFromToken(token));
        if (snapshot) setPaymentDetails(snapshot);
        setPaymentError(response?.message || "A previous payment is already in progress.");
        return null;
      }

      if (!res.ok || !response?.success || !response?.data) {
        setPaymentError(
          response?.message || `Unable to load your payment details (HTTP ${res.status}).`
        );
        return null;
      }

      // Keep the whole payload: the summary and receipt read these keys.
      const details = response.data;
      setPaymentDetails(details);
      savePaymentSnapshot(details);

      // A completed payment is restored from the backend status, never from
      // the URL, so a refresh after checkout shows the confirmed receipt.
      const backendStatus = normalizeStatus(details?.payment_status);
      if (isSuccessStatus(backendStatus)) {
        const storedReceipt = readPaymentReceipt(getMemberIdFromToken(token));
        const receiptMatches =
          Boolean(storedReceipt) &&
          (!details?.payment_id ||
            !storedReceipt.paymentId ||
            String(details.payment_id) === String(storedReceipt.paymentId));

        // The stored receipt holds the verifyAndUpdatePayment fields, so a
        // refresh keeps every receipt line exactly as the server returned it.
        const restoredReceipt = receiptMatches ? toReceipt(storedReceipt) : null;
        if (restoredReceipt) setPaymentReceipt(restoredReceipt);

        clearPaymentOutcome();
        setPaymentOutcome(null);
        setActiveStep(2);
        setFileStatusObj((prev) => (prev ? { ...prev, name: "Payment Completed" } : prev));

        const transactionRef =
          details?.transaction_id ||
          restoredReceipt?.transactionId ||
          details?.gid ||
          details?.payment_id ||
          "";
        if (transactionRef) setTransactionId(String(transactionRef));

        const confirmedAmount = Number(
          details?.paid_amount ??
            details?.amount_paid ??
            restoredReceipt?.paidAmount ??
            details?.total_amount_due ??
            0
        );
        if (Number.isFinite(confirmedAmount) && confirmedAmount > 0) {
          setPaidAmount(confirmedAmount);
        }

        const confirmedDate = formatDateValue(
          details?.paid_at ||
            details?.payment_date ||
            details?.transaction_date ||
            restoredReceipt?.paidAt ||
            ""
        );
        if (confirmedDate) setPaidDate(confirmedDate);
      }

      setPaymentError(null);
      return details;
    } catch (err) {
      console.error("calculatePayment request failed:", err);
      setPaymentError("Unable to reach the payment service. Please check your connection and retry.");
      return null;
    } finally {
      paymentDetailsLoadingRef.current = false;
      setLoadingPaymentDetails(false);
    }
  };

  // Loads the file status; the payment sheet follows from calculatePayment.
  const fetchStatus = async () => {
    setLoadingStatus(true);
    setError(null);
    try {
      const token = getAuthToken();
      const headers = { "Content-Type": "application/json" };
      if (token) headers.Authorization = `Bearer ${token}`;

      // 1. GetProfile   -> file status
      // 2. GetDashboard -> header/status used by the sidebar summary
      const [profileData, dashboardData] = await Promise.all([
        fetch(URLS.GetProfile, { method: "POST", headers })
          .then((res) => (res.ok ? res.json() : null))
          .catch((pErr) => {
            console.warn("Profile fetch error in MakePayment:", pErr);
            return null;
          }),
        fetch(URLS.GetDashboard, {
          method: "POST",
          headers,
          body: JSON.stringify({}),
        })
          .then((res) => (res.ok ? res.json() : null))
          .catch((dErr) => {
            console.warn("Dashboard fetch error in MakePayment:", dErr);
            return null;
          }),
      ]);

      const profile = profileData?.data || {};
      const dashboard = dashboardData?.data || {};

      const statusObj = profile.file_status || dashboard.file_status || dashboard.header?.file_status;

      const statusName =
        dashboard.header?.file_status_name ||
        dashboard.header?.file_status ||
        dashboard.file_status_name ||
        (typeof statusObj === "string" ? statusObj : statusObj?.name || "") ||
        "";

      const statusCode =
        dashboard.header?.file_status_code ||
        dashboard.file_status_code ||
        (typeof statusObj === "object" ? statusObj?.code : "") ||
        "";

      setFileStatusObj({ name: statusName, code: statusCode, raw: { ...profile, ...dashboard } });

      // The file status above only drives the page copy. The payment sheet is
      // always loaded from calculatePayment, which resolves the member from
      // the Bearer token — no ids needed from the profile or dashboard.
      await fetchPaymentDetails();
    } catch (err) {
      console.error("Error fetching file status for payment:", err);
      setError("Unable to load latest file status from server.");
    } finally {
      setLoadingStatus(false);
    }
  };

  useEffect(() => {
    const storedUser = getStoredUser();
    if (!storedUser) {
      navigate("/login");
      return;
    }
    setUser(storedUser);

    // Restore the last handled gateway outcome so a refresh keeps showing the
    // real payment status instead of an empty payment form.
    const storedOutcome = readPaymentOutcome(getMemberIdFromToken());
    if (storedOutcome) setPaymentOutcome(storedOutcome);

    fetchStatus();

    // Responsive sidebar
    const handleResize = () => {
      setSidebarOpen(window.innerWidth > 768);
    };
    handleResize();
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, [navigate]);

  // Browser Back from PayGlocal may restore the page from the bfcache, where no
  // effect runs again. Bump the tick so the return verification re-executes.
  useEffect(() => {
    const handlePageShow = (event) => {
      if (!event.persisted) return;
      const pending = readPendingPayment();
      const hasGid = Boolean(new URLSearchParams(window.location.search).get("gid"));
      if (!pending && !hasGid) return;
      verificationRef.current = false;
      setReturnCheckTick((tick) => tick + 1);
    };

    window.addEventListener("pageshow", handlePageShow);
    return () => window.removeEventListener("pageshow", handlePageShow);
  }, []);

  // Determine effective status reported by getDashboard/getMemberProfile.
  const getEffectiveStatus = () => fileStatusObj?.name || "";

  const checkPaymentEligibility = () => {
    const statusText = getEffectiveStatus().toLowerCase().trim();

    if (!statusText) {
      return { isEligible: true, type: "efiling", title: "Payment Pending E-Filing" };
    }

    const isEfiling =
      statusText.includes("payment pending efiling") ||
      statusText.includes("payment pending e-filing") ||
      statusText.includes("payment pending e filing") ||
      statusText.includes("efiling payment pending") ||
      (statusText.includes("payment pending") && statusText.includes("efiling")) ||
      (statusText.includes("payment pending") && statusText.includes("e-filing"));

    const isPaperFiling =
      statusText.includes("payment pending paper filing") ||
      statusText.includes("payment pending paper-filing") ||
      statusText.includes("paper filing payment pending") ||
      (statusText.includes("payment pending") && statusText.includes("paper"));

    if (isEfiling) {
      return { isEligible: true, type: "efiling", title: "Payment Pending E-Filing" };
    }
    if (isPaperFiling) {
      return { isEligible: true, type: "paper_filing", title: "Payment Pending Paper Filing" };
    }

    // If general payment pending
    if (statusText.includes("payment pending") || statusText.includes("payment")) {
      return { isEligible: true, type: "efiling", title: "Payment Pending E-Filing" };
    }

    return { isEligible: true, type: "efiling", title: getEffectiveStatus() || "Payment Pending" };
  };

  const eligibility = checkPaymentEligibility();

  const basePrepFee = Number(paymentDetails?.tax_preparation_fee ?? 0);
  const referralBonus = Number(paymentDetails?.available_referral_bonus ?? 0);
  const referralCredit = Number(paymentDetails?.available_referral_credit ?? 0);

  // total_amount_due is the backend source. Nothing is recalculated on
  // the client: a missing, zero, negative or invalid amount means no payment.
  const rawAmountDue = paymentDetails?.total_amount_due;
  const amountDueNumber = Number(rawAmountDue);
  const hasValidAmountDue =
    rawAmountDue !== null &&
    rawAmountDue !== undefined &&
    String(rawAmountDue).trim() !== "" &&
    Number.isFinite(amountDueNumber);
  const amountDue = hasValidAmountDue ? amountDueNumber : 0;
  const payableAmount = amountDue > 0 ? amountDue : 0;
  const paymentRequired = paymentDetails?.payment_required !== false;
  const isPayable = hasValidAmountDue && amountDue > 0 && paymentRequired;

  const currency = String(paymentDetails?.currency || "USD").toUpperCase();

  // The Pay button is available only for a positive backend amount and while
  // nothing else is loading or updating the payment status.
  const canPay = isPayable && !isProcessing && !loadingPaymentDetails && !isVerifying;

  // ---------------------------------------------------------------------
  const handlePayGlocalPayment = async () => {
    if (isProcessing || isVerifying) return;

    if (!isPayable) {
      setPaymentError(
        "A payment can only be started when the server reports a payable amount. Please refresh your payment details."
      );
      return;
    }

    setIsProcessing(true);
    setPaymentError(null);

    try {
      const token = getAuthToken();
      if (!token) {
        setPaymentError("Authentication required. Please log in again.");
        return;
      }

      const res = await fetch(URLS.InitiatePayment, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({}),
      });

      const responseData = await res.json().catch(() => null);
      const payload = responseData?.data || {};
      const checkoutToken = payload.token || "";
      const gid = payload.gid || "";
      const merchantTxnId = payload.merchantTxnId || "";

      const redirectUrl =
        payload.redirect_url ||
        payload.redirectUrl ||
        payload.payment_url ||
        payload.paymentUrl ||
        (checkoutToken
          ? `${URLS.PayGlocalCheckout}/?x-gl-token=${encodeURIComponent(checkoutToken)}`
          : "");

      // console.log("initiatePayment status:", {
      //   success: responseData?.success,
      //   message: responseData?.message,
      //   gid,
      //   merchantTxnId,
      //   hasToken: Boolean(checkoutToken),
      //   hasRedirectUrl: Boolean(redirectUrl),
      // });

      if (!redirectUrl) {
        setPaymentError(
          responseData?.message ||
          responseData?.errors?.[0]?.message ||
          `Unable to initiate the payment session (HTTP ${res.status}). Please try again or contact support.`
        );
        return;
      }

      // verifyAndUpdatePayment needs when the customer comes back.
      savePendingPayment({
        gid,
        merchantTxnId,
        amount: payableAmount,
        currency,
        timestamp: Date.now(),
      });

      // A new checkout attempt must be verified again when the gateway returns,
      verificationRef.current = false;
      verificationKeyRef.current = "";

      // A 409 with a URL means an earlier checkout is still open and the same
      // page resumes it; a 200 with a URL is a brand new session.
      window.location.assign(redirectUrl);
    } catch (err) {
      // console.error("Payment initiation error:", err);
      setPaymentError("An unexpected error occurred while initiating payment. Please try again.");
    } finally {
      setIsProcessing(false);
    }
  };

  // ----verifyAndUpdatePayment------------
  // The backend resolves the member's checkout from the Bearer token, so the
  // body stays empty; the response carries the confirmed payment record.
  const verifyAndUpdatePayment = async () => {
    const token = getAuthToken();
    if (!token) return null;

    try {
      const res = await fetch(URLS.UpdatePayment, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({}),
      });

      const result = await res.json().catch(() => null);
      return { ...(result || { success: false }), httpStatus: res.status };
    } catch (err) {
      return null;
    }
  };

  // Applies the result of verifyAndUpdatePayment.
  const applyVerificationOutcome = async ({
    verifyResult,
    gid,
    merchantTxnId,
    status,
    amount,
    currency: txnCurrency,
  }) => {
    const gatewayStatus = normalizeStatus(status);
    const backendData = verifyResult?.data || {};
    const backendStatus = normalizeStatus(backendData.payment_status);
    const outcomeGid = String(backendData.gid || gid || "").trim();
    const outcomeTxnId = String(backendData.merchantTxnId || merchantTxnId || "").trim();
    const outcomeAmount = Number(backendData.amount ?? amount ?? 0) || 0;
    const outcomeCurrency = String(backendData.currency || txnCurrency || "USD").toUpperCase();

    // 404: the stored checkout no longer exists on the backend. Drop the stale
    // pending record, allow a fresh verification later and reload the sheet.
    if (verifyResult && verifyResult.httpStatus === 404) {
      clearPendingPayment();
      clearPaymentOutcome();
      setPaymentOutcome(null);
      verificationRef.current = false;
      verificationKeyRef.current = "";
      await fetchPaymentDetails();
      return;
    }

    // Completed payment: the backend success flag and a SUCCESS payment_status
    // are both required. The receipt shows exactly the response fields.
    if (verifyResult?.success === true && isSuccessStatus(backendStatus)) {
      const receipt = toReceipt(backendData, {
        gid: outcomeGid,
        amount,
        currency: txnCurrency,
        paidAt: new Date().toISOString(),
      });

      clearPendingPayment();
      clearPaymentSnapshot();
      clearPaymentOutcome();

      setPaymentReceipt(receipt);
      savePaymentReceipt({ memberId: getMemberIdFromToken(), ...receipt });
      setPaymentOutcome(null);
      setPaymentError(null);
      setActiveStep(2);
      setTransactionId(receipt.transactionId || receipt.payglocalGid);
      setPaidAmount(receipt.paidAmount);
      setPaidDate(formatDateValue(receipt.paidAt) || formatNow());
      setFileStatusObj((prev) => (prev ? { ...prev, name: "Payment Completed" } : prev));
      setPaymentDetails((prev) =>
        prev
          ? {
            ...prev,
            payment_id: receipt.paymentId || prev.payment_id,
            payment_status: receipt.paymentStatus,
            payment_required: false,
          }
          : prev
      );

      // Re-read calculatePayment so the stored amounts stay in sync.
      await fetchPaymentDetails();
      return;
    }

    // Every other outcome is displayed with exactly the status returned
    // no extra client-side status is invented
    const httpStatus = Number(verifyResult?.httpStatus || 0);
    const backendProcessed = Boolean(verifyResult) && httpStatus >= 200 && httpStatus < 300;
    const backendMessage = String(verifyResult?.message || "").trim();

    if (backendProcessed) clearPendingPayment();

    // Retry is offered only when the backend still reports a payable amount.
    let retryAllowed = false;
    if (backendProcessed) {
      const refreshedDetails = await fetchPaymentDetails();
      // A concurrent backend confirmation wins: the receipt is already restored.
      if (isSuccessStatus(refreshedDetails?.payment_status)) return;

      const eligibilitySource =
        refreshedDetails || readPaymentSnapshot(getMemberIdFromToken()) || paymentDetails;
      const retryAmount = Number(eligibilitySource?.total_amount_due);
      retryAllowed =
        Boolean(eligibilitySource) &&
        eligibilitySource.payment_required !== false &&
        Number.isFinite(retryAmount) &&
        retryAmount > 0;
    }

    const outcome = {
      gid: outcomeGid,
      merchantTxnId: outcomeTxnId,
      paymentId: backendData.payment_id || "",
      amount: outcomeAmount,
      currency: outcomeCurrency,
      status: backendStatus || gatewayStatus,
      message:
        backendMessage ||
        (verifyResult ? PAYMENT_NOT_CONFIRMED_MESSAGE : PAYMENT_STATUS_UNKNOWN_MESSAGE),
      retryAllowed,
      checkedAt: Date.now(),
    };

    savePaymentOutcome(outcome);
    setPaymentOutcome(outcome);
    setPaymentError(null);
  };

  // Leaves the status view and reloads the payment sheet from calculatePayment.
  const handleBackToCalculatePayment = () => {
    clearPaymentOutcome();
    clearReturnQuery();
    setPaymentOutcome(null);
    setPaymentError(null);
    setActiveStep(1);
    setIsVerifying(false);
    verificationRef.current = false;
    verificationKeyRef.current = "";
    navigate("/dashboard/make-payment", { replace: true });
    fetchPaymentDetails();
  };

  // Return handler: runs after PayGlocal sends the customer back.
  // Verification only starts on a real return: gateway params in the URL, or a
  // bfcache restore (pageshow bumps returnCheckTick). A leftover pending
  // record from an older visit must not verify anything by itself.
  useEffect(() => {
    if (verificationRef.current) return;

    const urlParams = new URLSearchParams(window.location.search);
    const queryGid = (urlParams.get("gid") || "").trim();
    const queryTxnId = (
      urlParams.get("merchantTxnId") ||
      urlParams.get("txnId") ||
      urlParams.get("merchant_txn_id") ||
      ""
    ).trim();
    const queryStatus = normalizeStatus(
      urlParams.get("status") || urlParams.get("payment_status") || ""
    );

    const hasReturnSignal =
      Boolean(queryGid || queryTxnId || queryStatus) || returnCheckTick > 0;
    if (!hasReturnSignal) return;

    const pendingObj = readPendingPayment();
    const gid = queryGid || pendingObj?.gid || "";
    const merchantTxnId = queryTxnId || pendingObj?.merchantTxnId || "";
    const returnKey = `${gid}|${merchantTxnId}|${queryStatus}`;

    // Duplicate callbacks for the same gateway transaction are ignored
    if (returnKey === verificationKeyRef.current) return;

    const amountSource = pendingObj?.amount ?? paymentDetails?.total_amount_due;
    // Wait for calculatePayment when no stored amount exists yet; the effect
    // re-runs as soon as the payment sheet arrives
    if (amountSource === undefined || amountSource === null) return;

    verificationRef.current = true;
    verificationKeyRef.current = returnKey;
    clearReturnQuery();

    const verificationContext = {
      gid,
      merchantTxnId,
      status: queryStatus,
      amount: Number(amountSource) || 0,
      currency: pendingObj?.currency || paymentDetails?.currency || "USD",
    };

    // Missing transaction reference: verifyAndUpdatePayment requires a gid, so
    // only the status reported back by the gateway can be shown.
    if (!gid) {
      if (!queryStatus) return;
      (() => {
        const outcome = {
          gid: "",
          merchantTxnId,
          paymentId: "",
          amount: verificationContext.amount,
          currency: verificationContext.currency,
          status: queryStatus,
          checkedAt: Date.now(),
          message: PAYMENT_NOT_CONFIRMED_MESSAGE,
          retryAllowed:
            Boolean(paymentDetails) &&
            paymentDetails.payment_required !== false &&
            verificationContext.amount > 0,
        };
        savePaymentOutcome(outcome);
        setPaymentOutcome(outcome);
      })();
      return;
    }

    // Keep the identifiers so a failed verification can be retried after a refresh.
    if (!pendingObj) savePendingPayment({ ...verificationContext, timestamp: Date.now() });

    (async () => {
      setPaymentError(null);
      setIsVerifying(true);

      try {
        const verifyResult = await verifyAndUpdatePayment();
        await applyVerificationOutcome({ verifyResult, ...verificationContext });
      } finally {
        setIsVerifying(false);
      }
    })();
  }, [paymentDetails, returnCheckTick]);

  return (
    <div className="dashboard-container">
      {/* Sidebar */}
      <Sidebar sidebarOpen={sidebarOpen} setSidebarOpen={setSidebarOpen} />

      {/* Mobile Overlay */}
      {sidebarOpen && (
        <div
          className="sidebar-overlay"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Main Content */}
      <main className="main-content">
        <Header sidebarOpen={sidebarOpen} setSidebarOpen={setSidebarOpen} />

        {/* Breadcrumb */}
        <div className="make-payment-container">
          <div className="mp-breadcrumb">
            <a href="/dashboard">Home</a>
            <span className="mp-breadcrumb-separator">›</span>
            <span className="mp-breadcrumb-current">Make Payment</span>
          </div>

          {/* Main Content Logic */}
          {loadingStatus ? (
            <div
              className="mp-card"
              style={{ textAlign: "center", padding: "4rem 2rem" }}
            >
              <Loader2
                size={44}
                style={{
                  margin: "0 auto 1.25rem auto",
                  color: "#2563eb",
                  animation: "spin 1s linear infinite",
                }}
              />
              <h4 style={{ margin: "0 0 0.5rem 0", color: "#0f172a", fontSize: "1.1rem" }}>
                Verifying Tax Return Status & Authorization...
              </h4>
              <p style={{ color: "#64748b", margin: 0, fontSize: "0.925rem" }}>
                Connecting to Dollar Tax Secure System
              </p>
            </div>
          ) : eligibility.isEligible ? (
            paymentOutcome ? (
              <PaymentOutcomeCard
                outcome={paymentOutcome}
                notice={paymentError}
                onBack={handleBackToCalculatePayment}
                onRetry={handlePayGlocalPayment}
              />
            ) : (
            <div>
              {/* Stepper */}
              <div className="mp-stepper">
                <div
                  className={`mp-step ${activeStep >= 1 ? (activeStep === 1 ? "active" : "completed") : ""
                    }`}
                >
                  <div className="mp-step-number">
                    {activeStep > 1 ? <Check size={20} /> : "1"}
                  </div>
                  <span>1. Review & Payment Method</span>
                </div>
                <div className="mp-step-divider"></div>
                <div className={`mp-step ${activeStep === 2 ? "active completed" : ""}`}>
                  <div className="mp-step-number">2</div>
                  <span>2. Instant Receipt & Transmission</span>
                </div>
              </div>

              {activeStep === 1 ? (
                /* STEP 1: PAYMENT FORM & SUMMARY GRID */
                <div className="mp-grid">
                  {/* LEFT COLUMN: Payment Options & Details */}
                  <div>
                    {/* Filing Type Info Box */}
                    <div className="mp-card">
                      <div className="mp-card-header">
                        <h3 className="mp-card-title">
                          <FileText className="mp-card-title-icon" size={24} />
                          Filing Summary & Authorization
                        </h3>
                      </div>

                      {/* PayGlocal Payment Container (Direct) */}
                      <div className="mp-paypal-container">
                        <div className="mp-paypal-buttons-box">
                          <div className="mp-paypal-box-header">
                            <div className="mp-paypal-box-title">
                              <span className="mp-paypal-brand-badge">
                                <span style={{ color: "#0066cc", fontWeight: 900 }}>Pay</span>
                                <span style={{ color: "#00a8e8", fontWeight: 900 }}>Glocal</span>
                              </span>
                              <span className="mp-paypal-box-heading">Secure Checkout</span>
                            </div>
                            <span className="mp-paypal-secure-pill">
                              <Lock size={12} /> 256-Bit Encrypted
                            </span>
                          </div>

                          <p style={{ fontSize: "0.875rem", color: "#64748b", margin: "0 0 1.25rem 0", lineHeight: 1.5 }}>
                            Pay securely using International Credit/Debit Cards, UPI, NetBanking, or local currencies powered by PayGlocal global payment gateway.
                          </p>

                          <div className="mp-paypal-buttons-wrapper" style={{ minHeight: "auto" }}>
                            <button
                              type="button"
                              className="mp-payglocal-button"
                              onClick={handlePayGlocalPayment}
                              disabled={!canPay}
                              style={{
                                width: "100%",
                                padding: "1rem 1.5rem",
                                backgroundColor: canPay ? "#0066cc" : "#94a3b8",
                                color: "white",
                                border: "none",
                                borderRadius: "10px",
                                fontSize: "1.05rem",
                                fontWeight: 700,
                                cursor: canPay ? "pointer" : "not-allowed",
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "center",
                                gap: "0.5rem",
                                boxShadow: canPay ? "0 4px 14px rgba(0, 102, 204, 0.25)" : "none",
                                transition: "all 0.2s ease",
                                opacity: canPay ? 1 : 0.7,
                              }}
                              onMouseOver={(e) => {
                                if (canPay) e.currentTarget.style.backgroundColor = "#0052a3";
                              }}
                              onMouseOut={(e) => {
                                e.currentTarget.style.backgroundColor = canPay ? "#0066cc" : "#94a3b8";
                              }}
                            >
                              {isProcessing ? (
                                <>
                                  <Loader2
                                    size={20}
                                    style={{ animation: "spin 1s linear infinite" }}
                                  />
                                  <span>Processing PayGlocal Payment...</span>
                                </>
                              ) : isVerifying ? (
                                <>
                                  <Loader2
                                    size={20}
                                    style={{ animation: "spin 1s linear infinite" }}
                                  />
                                  <span>Updating Payment Status...</span>
                                </>
                              ) : (
                                <>
                                  <Lock size={20} />
                                  <span>
                                    {isPayable
                                      ? `Pay ${formatMoney(payableAmount, currency)}`
                                      : "Payment Not Available"}
                                  </span>
                                </>
                              )}
                            </button>
                          </div>

                          {loadingPaymentDetails && (
                            <div className="mp-pay-disabled-note">
                              <Loader2 size={16} style={{ animation: "spin 1s linear infinite" }} />
                              <span>Loading the payable amount from the server...</span>
                            </div>
                          )}

                          <div className="mp-paypal-guarantee-footer">
                            <ShieldCheck size={18} className="mp-shield-icon" />
                            <span>
                              <strong>PCI DSS Level 1 Certified</strong> &bull; Your payment data is fully encrypted and secure.
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* RIGHT COLUMN: Order Summary */}
                  <div>
                    <div className="mp-summary-card">
                      <h3 className="mp-summary-title">
                        Order Summary
                        <BadgeCheck size={22} style={{ color: "#2c2f7e" }} />
                      </h3>

                      <div className="mp-summary-line">
                        <span>Tax Preparation Fee</span>
                        <span>{formatMoney(basePrepFee, currency)}</span>
                      </div>

                      <div className="mp-summary-line">
                        <span>Referral Bonus</span>
                        <span>{formatMoney(referralBonus, currency)}</span>
                      </div>

                      <div className="mp-summary-line">
                        <span>Referral Credit</span>
                        <span>{formatMoney(referralCredit, currency)}</span>
                      </div>

                      {/* Total Line */}
                      <div className="mp-total-line">
                        <span className="mp-total-label">Total Amount Due</span>
                        <span className="mp-total-amount">
                          {hasValidAmountDue ? formatMoney(amountDue, currency) : "—"}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                /* STEP 2: CONFIRMATION & RECEIPT */
                <PaymentCompleted
                  clientName={paymentDetails?.member_name || user?.name || "Valued Client"}
                  receipt={paymentReceipt}
                  transactionId={transactionId}
                  paymentId={paymentDetails?.payment_id}
                  paidDate={paidDate || "—"}
                  formattedAmount={formatMoney(paidAmount || payableAmount, currency)}
                  onGoToDashboard={() => navigate("/dashboard")}
                  onViewTaxReturns={() => navigate("/dashboard/download")}
                  standalone={false}
                />
              )}
            </div>
            )
          ) : null}
        </div>

        {/* Footer */}
        <Footer />
      </main>
    </div>
  );
};

export default MakePayment;
