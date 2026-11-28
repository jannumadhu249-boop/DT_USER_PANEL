import React, { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, Info } from "lucide-react";
import { URLS } from "../url";
import {
  clearPaymentOutcome,
  clearPaymentSnapshot,
  clearPendingPayment,
  getAuthToken,
  isInProgressStatus,
  isSuccessStatus,
  normalizeStatus,
  readPendingPayment,
  savePaymentOutcome,
  savePaymentReceipt,
  toReceipt,
} from "../utils/paymentReceipt";
import "../styles/PaymentInProgress.css";

// The gateway settles asynchronously: verifyAndUpdatePayment can answer
// INPROGRESS first, so the page keeps asking until the status is final.
const VERIFY_POLL_ATTEMPTS = 5;
const VERIFY_POLL_DELAY_MS = 3000;

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const PaymentInProgress = ({
  title = "Payment In Progress...",
  message = "Your payment is being processed. Please wait...",
  standalone = true,
  onBack,
  onComplete,
}) => {
  const navigate = useNavigate();
  const hasCalledRef = useRef(false);
  const aliveRef = useRef(true);
  const [statusTitle, setStatusTitle] = useState(title);
  const [statusMessage, setStatusMessage] = useState(message);

  useEffect(() => {
    setStatusTitle(title);
  }, [title]);

  useEffect(() => {
    setStatusMessage(message);
  }, [message]);

  useEffect(() => {
    aliveRef.current = true;
    if (hasCalledRef.current) {
      return () => {
        aliveRef.current = false;
      };
    }
    hasCalledRef.current = true;

    // A backend-confirmed success ends the flow: the receipt is stored before
    // navigating so the Make Payment page renders it even when calculatePayment
    // has not caught up with the confirmed payment yet.
    const finishSuccessfully = (result, pending) => {
      const receipt = toReceipt(result?.data || {}, {
        gid: pending?.gid || "",
        amount: pending?.amount,
        currency: pending?.currency,
        paidAt: new Date().toISOString(),
      });

      savePaymentReceipt(receipt);
      clearPendingPayment();
      clearPaymentSnapshot();
      clearPaymentOutcome();

      setStatusTitle("Payment Completed");
      setStatusMessage(result?.message || "Your payment has been completed successfully.");

      if (typeof onComplete === "function") {
        onComplete({ ...result, receipt });
        return;
      }

      setTimeout(() => {
        navigate("/dashboard/make-payment", { replace: true });
      }, 1200);
    };

    const completePayment = async () => {
      const token = getAuthToken();
      if (!token) {
        setStatusMessage("Authentication required. Please log in again.");
        return;
      }

      const pending = readPendingPayment();
      let result = null;

      try {
        for (let attempt = 0; attempt < VERIFY_POLL_ATTEMPTS; attempt += 1) {
          const res = await fetch(URLS.UpdatePayment, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({}),
          });

          result = await res.json().catch(() => null);
          if (!aliveRef.current) return;

          if (!res.ok || !result?.success) break;

          // An HTTP 200 with success:true is not a completed payment: only a
          // SUCCESS payment_status finishes the flow.
          const status = normalizeStatus(result?.data?.payment_status);
          if (isSuccessStatus(status)) {
            finishSuccessfully(result, pending);
            return;
          }

          if (!isInProgressStatus(status)) break;
          if (attempt < VERIFY_POLL_ATTEMPTS - 1) await wait(VERIFY_POLL_DELAY_MS);
          if (!aliveRef.current) return;
        }
      } catch {
        if (!aliveRef.current) return;
        setStatusMessage("Unable to reach the server right now. Please try again.");
        return;
      }

      if (!aliveRef.current) return;

      // The status never became final. Hand the exact backend status to the
      // payment page so it shows the real state instead of a payable form, and
      // keep the pending context because nothing was confirmed.
      const data = result?.data || {};
      const status = normalizeStatus(data.payment_status);
      if (!status) {
        setStatusMessage(
          result?.message || "Payment is still being processed. Please wait or check back shortly."
        );
        return;
      }

      savePaymentOutcome({
        gid: String(data.gid || pending?.gid || ""),
        merchantTxnId: String(data.merchantTxnId || pending?.merchantTxnId || ""),
        paymentId: data.payment_id || "",
        amount: Number(data.amount ?? pending?.amount ?? 0) || 0,
        currency: String(data.currency || pending?.currency || "USD").toUpperCase(),
        status,
        message:
          result?.message ||
          (isInProgressStatus(status)
            ? "Your payment is still being processed by the payment gateway. Please check the payment page again in a few minutes."
            : ""),
        retryAllowed: false,
        checkedAt: Date.now(),
      });

      setStatusMessage(
        result?.message || "Payment is still being processed. Please check the payment page."
      );

      if (typeof onComplete === "function") {
        onComplete(result);
        return;
      }

      setTimeout(() => {
        navigate("/dashboard/make-payment", { replace: true });
      }, 1200);
    };

    completePayment();

    return () => {
      aliveRef.current = false;
    };
  }, [navigate, onComplete]);

  // const handleBackClick = () => {
  //   if (typeof onBack === "function") {
  //     onBack();
  //   } else {
  //     navigate(-1);
  //   }
  // };

  return (
    <div className={`pip-wrapper ${standalone ? "pip-fullscreen" : "pip-embedded"}`}>
      <div className="pip-bg-pattern" />

      {/* Top Header */}
      <div className="pip-header">
        {/* <button
          type="button"
          className="pip-back-btn"
          onClick={handleBackClick}
          aria-label="Go back"
        >
          <ArrowLeft size={20} />
        </button> */}
        {/* <h2 className="pip-header-title">{statusTitle}</h2> */}
      </div>

      {/* Center Animated Concentric Rings & Fluid Blobs */}
      <div className="pip-center">
        {/* <div className="pip-orbit-stage">
          <div className="pip-ring-dotted-outer" />
          <div className="pip-ring-dotted-mid" />
          <div className="pip-ring-solid-inner" />

          <div className="pip-blobs-core">
            <div className="pip-blob pip-blob-teal" />
            <div className="pip-blob pip-blob-lime" />
            <div className="pip-blob pip-blob-purple" />
          </div>
        </div> */}
        {/* <div className="pip-center"> */}
          <div className="pip-loader"></div>
          <p>Processing your payment...</p>
        {/* </div> */}
      </div>

      {/* Bottom Status Message */}
      <div className="pip-footer-info">
        {/* <Info size={24} className="pip-info-icon" /> */}
        {/* <p className="pip-info-text">{statusMessage}</p> */}
      </div>
    </div>
  );
};

export default PaymentInProgress;
