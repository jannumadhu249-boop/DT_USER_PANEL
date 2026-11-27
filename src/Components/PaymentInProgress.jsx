import React, { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, Info } from "lucide-react";
import { URLS } from "../url";
import "../styles/PaymentInProgress.css";

const getAuthToken = () =>
  localStorage.getItem("token") || sessionStorage.getItem("token") || "";

const clearPendingStorage = () => {
  localStorage.removeItem("pending_payment");
  sessionStorage.removeItem("pending_payment");
};

const PaymentInProgress = ({
  title = "Payment In Progress...",
  message = "Your payment is being processed. Please wait...",
  standalone = true,
  onBack,
  onComplete,
}) => {
  const navigate = useNavigate();
  const hasCalledRef = useRef(false);
  const [statusTitle, setStatusTitle] = useState(title);
  const [statusMessage, setStatusMessage] = useState(message);

  useEffect(() => {
    setStatusTitle(title);
  }, [title]);

  useEffect(() => {
    setStatusMessage(message);
  }, [message]);

  useEffect(() => {
    if (hasCalledRef.current) return;
    hasCalledRef.current = true;

    const completePayment = async () => {
      const token = getAuthToken();
      if (!token) {
        setStatusMessage("Authentication required. Please log in again.");
        return;
      }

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

        if (res.ok && result?.success) {
          clearPendingStorage();
          setStatusTitle("Payment Completed");
          setStatusMessage(
            result?.message || "Your payment has been completed successfully."
          );

          if (typeof onComplete === "function") {
            onComplete(result);
          } else {
            setTimeout(() => {
              navigate("/dashboard/make-payment", { replace: true });
            }, 1500);
          }
          return;
        }

        setStatusMessage(
          result?.message || "Payment is still being processed. Please wait or check back shortly."
        );
      } catch {
        setStatusMessage("Unable to reach the server right now. Please try again.");
      }
    };

    completePayment();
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
