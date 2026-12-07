import { useState, useEffect, useCallback } from "react";
import { useLocation } from "react-router-dom";
import { MessageSquareHeart, Star, X, CheckCircle2, Loader2 } from "lucide-react";
import { URLS } from "../url";
import { getStoredUser } from "../utils/user";
import "../styles/Modal.css";
import "../styles/FeedbackWidget.css";

const HIDDEN_ROUTES = new Set([
  "/",
  "/login",
  "/register",
  "/forgot-password",
  "/verify-email",
]);

const FeedbackWidget = () => {
  const { pathname } = useLocation();
  const [isOpen, setIsOpen] = useState(false);
  const [rating, setRating] = useState(0);
  const [hoverRating, setHoverRating] = useState(0);
  const [comment, setComment] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [successMessage, setSuccessMessage] = useState("");

  const resetForm = useCallback(() => {
    setRating(0);
    setHoverRating(0);
    setComment("");
    setLoading(false);
    setError("");
    setSubmitted(false);
    setSuccessMessage("");
  }, []);

  const handleClose = useCallback(() => {
    setIsOpen(false);
    resetForm();
  }, [resetForm]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === "Escape") {
        handleClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, handleClose]);

  if (HIDDEN_ROUTES.has(pathname)) {
    return null;
  }

  const activeRating = hoverRating || rating;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (rating < 1) {
      setError("Please select a star rating before submitting.");
      return;
    }

    const token = localStorage.getItem("token");
    if (!token) {
      setError("You are not logged in.");
      return;
    }

    const user = getStoredUser();
    const userId =
      user?.user_id || user?.member_id || user?.userId || user?.id || user?._id || "";

    if (!userId) {
      setError("Unable to identify user. Please log in again.");
      return;
    }

    setError("");
    setLoading(true);

    try {
      const payload = {
        user_id: userId,
        rating,
        feedback: comment.trim(),
      };

      const response = await fetch(URLS.SendFeedback, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });

      const data = await response.json();

      if (response.ok && data?.success !== false) {
        setSuccessMessage(data?.message || `Your ${rating}-star rating has been recorded.`);
        setSubmitted(true);
        setTimeout(() => {
          handleClose();
        }, 1500);
      } else {
        setError(data?.message || "Failed to submit feedback. Please try again.");
      }
    } catch (err) {
      console.error("Send feedback error:", err);
      setError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <button
        type="button"
        className="feedback-fab"
        onClick={() => setIsOpen(true)}
        aria-label="Open feedback dialog"
      >
        <MessageSquareHeart size={18} />
        <span>Feedback</span>
      </button>

      {isOpen && (
        <div
          className="modal-overlay"
          onClick={handleClose}
          role="dialog"
          aria-modal="true"
          aria-labelledby="feedback-dialog-title"
        >
          <div
            className="modal-content feedback-modal-content"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <h3 id="feedback-dialog-title">Share Your Feedback</h3>
              <button
                type="button"
                className="modal-close"
                onClick={handleClose}
                aria-label="Close feedback dialog"
              >
                <X size={22} />
              </button>
            </div>

            {submitted ? (
              <div className="modal-body">
                <div className="feedback-success-box">
                  <CheckCircle2 size={44} color="#16a34a" />
                  <h4>Thank you for your feedback!</h4>
                  <p>{successMessage}</p>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmit}>
                <div className="modal-body">
                  <p className="feedback-subtitle">
                    How would you rate your experience with Dollar Tax?
                  </p>

                  {error && (
                    <div
                      className="alert alert-danger"
                      style={{ fontSize: "0.875rem", marginBottom: "1rem" }}
                    >
                      {error}
                    </div>
                  )}

                  <div className="feedback-stars-wrapper">
                    <label>Rating</label>
                    <div
                      className="feedback-stars-row"
                      onMouseLeave={() => setHoverRating(0)}
                    >
                      {[1, 2, 3, 4, 5].map((starValue) => {
                        const isFilled = starValue <= activeRating;
                        return (
                          <button
                            key={starValue}
                            type="button"
                            className="feedback-star-btn"
                            onClick={() => {
                              setRating(starValue);
                              if (error) setError("");
                            }}
                            onMouseEnter={() => setHoverRating(starValue)}
                            aria-label={`Rate ${starValue} out of 5 stars`}
                            aria-pressed={rating === starValue}
                          >
                            <Star
                              size={30}
                              color={isFilled ? "#f59e0b" : "#9ca3af"}
                              fill={isFilled ? "#f59e0b" : "none"}
                              strokeWidth={1.75}
                            />
                          </button>
                        );
                      })}
                    </div>
                    {/* <span className="feedback-rating-label">
                      {activeRating ? RATING_LABELS[activeRating] : "Select a rating"}
                    </span> */}
                  </div>

                  <div className="form-group">
                    <label htmlFor="feedback-comment">Feedback</label>
                    <textarea
                      id="feedback-comment"
                      className="form-control"
                      rows={4}
                      placeholder="Tell us what you liked or how we can improve..."
                      value={comment}
                      onChange={(e) => setComment(e.target.value)}
                      disabled={loading}
                    />
                  </div>
                </div>

                <div className="modal-footer feedback-modal-footer">
                  <button
                    type="button"
                    className="feedback-btn-cancel"
                    onClick={handleClose}
                    disabled={loading}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="btn-send-question feedback-btn-submit"
                    disabled={loading}
                  >
                    {loading ? (
                      <span className="d-inline-flex align-items-center gap-2">
                        <Loader2 size={16} className="spin" />
                        Submitting...
                      </span>
                    ) : (
                      "Submit"
                    )}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </>
  );
};

export default FeedbackWidget;
