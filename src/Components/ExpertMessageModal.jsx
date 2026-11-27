import { useEffect, useRef, useState } from "react";
import { AlertCircle, Check, Loader2, Send, X } from "lucide-react";
import { URLS } from "../url";
import "../styles/ExpertMessageModal.css";

/**
 * "Send Message" dialog for the Your Tax Expert card.
 *
 * The modal owns its own form state (message / sending / success / error) so the
 * dashboard page no longer has to hold four flags for a popup it does not
 * render, and every reset happens in one place instead of three onClick
 * handlers.
 *
 * Props:
 *   isOpen         – whether the dialog is visible
 *   onClose        – called after the dialog closes (state is reset first)
 *   expertName     – displayed in the header
 *   expertInitials – avatar fallback when no photo exists
 *   expertContact  – phone (or email) line under the name
 *   user           – logged-in client, used for first_name / mobile in the payload
 */
const ExpertMessageModal = ({
  isOpen,
  onClose,
  expertName = "",
  expertInitials = "TP",
  expertContact = "",
  user = null,
}) => {
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [success, setSuccess] = useState("");
  const [error, setError] = useState("");

  // Timer that hides the success banner after a moment. Cleared on unmount so
  // nothing tries to update state once the dialog is gone.
  const successTimer = useRef(null);

  useEffect(
    () => () => {
      if (successTimer.current) clearTimeout(successTimer.current);
    },
    []
  );

  // Close on Escape and stop the page behind the overlay from scrolling while
  // the dialog is open. Both are undone on close/unmount.
  useEffect(() => {
    if (!isOpen) return undefined;

    const handleKeyDown = (event) => {
      if (event.key !== "Escape") return;
      if (successTimer.current) clearTimeout(successTimer.current);
      setMessage("");
      setSuccess("");
      setError("");
      onClose?.();
    };

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [isOpen, onClose]);

  // Single close path: drop the draft and any previous banner, then notify the
  // parent so it can flip its own visibility state.
  const handleClose = () => {
    if (successTimer.current) clearTimeout(successTimer.current);
    setMessage("");
    setSuccess("");
    setError("");
    onClose?.();
  };

  const handleSend = async () => {
    const text = message.trim();
    if (!text || sending) return;

    setSending(true);
    setError("");
    setSuccess("");
    try {
      const token = localStorage.getItem("token") || sessionStorage.getItem("token");
      if (!token) {
        setError("You are not logged in.");
        return;
      }

      // Payload keeps the same shape the backend already accepts for this route.
      const response = await fetch(URLS.SendMessage, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          first_name: user?.first_name || user?.name || "Client",
          mobile: user?.contact_number || user?.mobile || "",
          message: text,
        }),
      });

      const data = await response.json().catch(() => null);
      if (data?.success) {
        setSuccess("Message sent successfully!");
        setMessage("");
        successTimer.current = setTimeout(() => setSuccess(""), 3500);
      } else {
        setError(data?.message || "Failed to send message.");
      }
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setSending(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="expert-modal-overlay" onClick={handleClose}>
      <div
        className="expert-modal-card"
        role="dialog"
        aria-modal="true"
        aria-label={`Send a message to ${expertName || "your tax expert"}`}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="expert-modal-head">
          <div className="expert-modal-identity">
            <div className="expert-modal-avatar">{expertInitials}</div>
            <div>
              <h3 className="expert-modal-name">{expertName || "Support Specialist"}</h3>
              <p className="expert-modal-contact">{expertContact}</p>
            </div>
          </div>
          <button type="button" className="expert-modal-close" onClick={handleClose} aria-label="Close message dialog">
            <X size={24} />
          </button>
        </div>

        <div className="expert-modal-body">
          {success && (
            <div className="expert-modal-alert is-success">
              <Check size={18} />
              <span>{success}</span>
            </div>
          )}
          {error && (
            <div className="expert-modal-alert is-error">
              <AlertCircle size={18} />
              <span>{error}</span>
            </div>
          )}

          <label className="expert-modal-label" htmlFor="expert-modal-message">
            Your Message
          </label>
          <textarea
            id="expert-modal-message"
            className="expert-modal-textarea"
            value={message}
            onChange={(event) => setMessage(event.target.value)}
            placeholder="Type your message here..."
            rows={5}
            disabled={sending}
            autoFocus
          />
        </div>

        <div className="expert-modal-foot">
          <button type="button" className="expert-modal-btn is-cancel" onClick={handleClose}>
            Cancel
          </button>
          <button
            type="button"
            className="expert-modal-btn is-send"
            onClick={handleSend}
            disabled={sending || !message.trim()}
          >
            {sending ? (
              <>
                <Loader2 size={16} className="expert-modal-spinner" />
                <span>Sending...</span>
              </>
            ) : (
              <>
                <Send size={16} />
                <span>Send Message</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};

export default ExpertMessageModal;
