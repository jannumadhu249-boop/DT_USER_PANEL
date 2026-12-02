import { Sparkles, X } from "lucide-react";
import { resolveFilingStatusInfo } from "../utils/filingStatus";
import "../styles/Modal.css";

const WelcomeModal = ({ isOpen, onClose, userData }) => {
  if (!isOpen) return null;

  const displayName = userData?.name || "Valued Client";
  const fileNo = userData?.file_no || "N/A";

  // The profile endpoint can send `file_status` as a workflow code ("PP_EF"),
  // as a ready-made label, or as { code, name }. Route all three through the
  // shared mapping so the badge never shows a raw code.
  const rawStatus = userData?.file_status;
  const rawStatusText = typeof rawStatus === "string" ? rawStatus.trim() : "";
  const stringIsCode = /^[A-Z][A-Z0-9_]*$/.test(rawStatusText);

  const statusCode =
    (stringIsCode ? rawStatusText : "") ||
    (typeof rawStatus === "object" ? rawStatus?.code : "") ||
    userData?.file_status_code ||
    "";
  const statusText =
    (rawStatusText && !stringIsCode ? rawStatusText : "") ||
    (typeof rawStatus === "object" ? rawStatus?.name : "") ||
    userData?.file_status_name ||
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
