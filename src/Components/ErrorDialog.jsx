import { useEffect, useRef } from "react";
import { XCircle, X } from "lucide-react";

const ErrorDialog = ({ error, onClose, duration = 4000 }) => {
  const timeoutRef = useRef(null);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    if (error) {
      timeoutRef.current = setTimeout(() => {
        onCloseRef.current?.();
      }, duration);
    }
    return () => {
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
    };
  }, [error, duration]);

  if (!error) return null;

  return (
    <div className="taxpayer-error-dialog" role="alert" aria-live="assertive">
      <div className="taxpayer-error-dialog-body">
        <div className="taxpayer-error-dialog-content">
          <XCircle
            size={19}
            style={{ color: "#dc3545", flexShrink: 0, marginTop: "2px" }}
          />
          <div>
            <div className="taxpayer-error-dialog-title">Error</div>
            <div className="taxpayer-error-dialog-message">{error}</div>
          </div>
        </div>
        <button
          type="button"
          className="taxpayer-error-dialog-close"
          onClick={() => onCloseRef.current?.()}
          aria-label="Close error message"
        >
          <X size={18} />
        </button>
      </div>
      <div key={error} className="taxpayer-error-progress" />
    </div>
  );
};

export default ErrorDialog;
