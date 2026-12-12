import { Sparkles, X } from "lucide-react";
import { useState, useEffect } from "react";
import { resolveFilingStatusInfo } from "../utils/filingStatus";
import "../styles/Modal.css";

const WelcomeModal = ({ isOpen, onClose, userData }) => {
  const [storedUser, setStoredUser] = useState(null);

  // Get user data from localStorage on mount and when modal opens
  useEffect(() => {
    if (isOpen) {
      try {
        const userStr = localStorage.getItem("user");
        if (userStr) {
          const user = JSON.parse(userStr);
          setStoredUser(user);
        }
      } catch (err) {
        console.error("Error parsing user from localStorage:", err);
      }
    }
  }, [isOpen]);

  if (!isOpen) return null;

  // Use localStorage data first, fallback to passed userData prop
  const user = storedUser || userData || {};

  // Build display name from multiple sources with proper fallback
  let displayName = "Valued Client";
  
  if (user?.name) {
    displayName = user.name;
  } else if (user?.first_name || user?.last_name) {
    displayName = `${user?.first_name || ""} ${user?.last_name || ""}`.trim();
  }
  
  const fileNo = user?.file_no || "N/A";
  
  // The profile endpoint can send `file_status` as a workflow code ("PP_EF"),
  // as a ready-made label, or as { code, name }. Route all three through the
  // shared mapping so the badge never shows a raw code.
  const rawStatus = user?.file_status;
  const rawStatusText = typeof rawStatus === "string" ? rawStatus.trim() : "";
  const stringIsCode = /^[A-Z][A-Z0-9_]*$/.test(rawStatusText);

  const statusCode =
    (stringIsCode ? rawStatusText : "") ||
    (typeof rawStatus === "object" ? rawStatus?.code : "") ||
    user?.file_status_code ||
    "";
  const statusText =
    (rawStatusText && !stringIsCode ? rawStatusText : "") ||
    (typeof rawStatus === "object" ? rawStatus?.name : "") ||
    user?.file_status_name ||
    "";

  const resolvedStatus = resolveFilingStatusInfo({
    fileStatusCode: statusCode,
    fileStatusName: statusText,
  });
  const statusName = statusText || resolvedStatus.name || resolvedStatus.label || "Registered";

  return (
    <div className="welcome-modal-overlay" onClick={onClose}>
      <div
        className="welcome-modal-card"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Banner Header */}
        <div className="welcome-modal-banner">
          <button
            type="button"
            className="welcome-modal-close-btn"
            onClick={onClose}
          >
            <X size={18} />
          </button>

          <div className="welcome-modal-icon-badge">
            <Sparkles size={32} color="#fbbf24" />
          </div>

          <h2 className="welcome-modal-title">
            Welcome to DollarTaxFiler! 🎉
          </h2>
          <p className="welcome-modal-subtitle">
            Hello <strong>{displayName}</strong>, we are thrilled to have you here. Your tax filing portal is ready!
          </p>
        </div>

        {/* Modal Body */}
        <div className="welcome-modal-body">
          <div className="welcome-modal-info-box">
            <div className="welcome-modal-info-row">
              <span className="welcome-modal-info-label">File Number:</span>
              <span className="welcome-modal-info-value">#{fileNo}</span>
            </div>

            <div className="welcome-modal-info-row">
              <span className="welcome-modal-info-label">Current File Status:</span>
              <span className="welcome-modal-status-badge">{statusName}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default WelcomeModal;
