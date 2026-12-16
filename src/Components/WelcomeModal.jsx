import { Sparkles, X, AlertCircle } from "lucide-react";
import { resolveFilingStatusInfo } from "../utils/filingStatus";
import { getStoredUser } from "../utils/user";
import "../styles/Modal.css";

const WelcomeModal = ({ isOpen, onClose, userData }) => {
  if (!isOpen) return null;

  const storedUser = getStoredUser();

  // Merge localStorage data with passed userData prop (ignoring non-object values)
  const user = {
    ...(storedUser && typeof storedUser === "object" ? storedUser : {}),
    ...(userData && typeof userData === "object" ? userData : {}),
  };

  // Build display name from multiple sources with proper fallback
  let displayName = "Valued Client";
  if (user?.name) {
    displayName = user.name;
  } else if (user?.first_name || user?.last_name) {
    displayName = `${user?.first_name || ""} ${user?.last_name || ""}`.trim();
  }
  
  const fileNo = user?.file_no || "N/A";
  
  // Check if user is an old/existing member (cmember: false means old member, true means new member)
  const isOldMember =
    user?.cmember === false ||
    user?.cmember === "false" ||
    user?.cmember === 0;
  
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

          {isOldMember && (
            <div
              style={{
                marginTop: "12px",
                padding: "10px 12px",
                borderRadius: "8px",
                backgroundColor: "#eff6ff",
                border: "1px solid #bfdbfe",
                display: "flex",
                gap: "8px",
                alignItems: "flex-start",
              }}
            >
              <AlertCircle size={18} style={{ color: "#1e40af", flexShrink: 0, marginTop: "2px" }} />
              <p
                style={{
                  margin: 0,
                  fontSize: "0.9rem",
                  color: "#1e3a8a",
                  lineHeight: "1.5",
                  textAlign: "left",
                }}
              >
                Your personal information has been carried forward from last year. Please review and update it if necessary.
              </p>
            </div>
          )}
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
