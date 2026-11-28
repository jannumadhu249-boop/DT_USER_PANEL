// Shared storage contract for the PayGlocal round trip. The checkout leaves the
// SPA, so the payment screens hand the confirmed result to each other through
// storage: PaymentInProgress stores it and Make Payment / Payment Completed
// render it from here instead of asking the backend again.

const PENDING_PAYMENT_KEY = "pending_payment";
const PAYMENT_SNAPSHOT_KEY = "dt_payment_snapshot";
const PAYMENT_OUTCOME_KEY = "dt_payment_outcome";
const PAYMENT_RECEIPT_KEY = "dt_payment_receipt";

// Gateway status is only used to recognise a completed payment.
export const SUCCESS_STATUSES = ["SUCCESS", "SUCCESSFUL", "COMPLETED", "PAID"];

export const getAuthToken = () =>
  localStorage.getItem("token") || sessionStorage.getItem("token") || "";

// member_id is signed into the login JWT.
export const getMemberIdFromToken = (token = getAuthToken()) => {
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

export const normalizeStatus = (value = "") =>
  String(value || "").trim().toUpperCase().replace(/[\s-]+/g, "_");

export const isSuccessStatus = (status) => SUCCESS_STATUSES.includes(normalizeStatus(status));

// The gateway settles asynchronously, so a verified payment can still be
// reported as processing before it becomes final.
const IN_PROGRESS_STATUSES = ["INPROGRESS", "IN_PROGRESS", "PROCESSING", "PENDING"];

export const isInProgressStatus = (status) =>
  IN_PROGRESS_STATUSES.includes(normalizeStatus(status));

// Receipt shape shown on the completed step. The snake_case keys of
// verifyAndUpdatePayment are read first, the camelCase keys keep a receipt that
// was restored from storage in the same shape.
export const toReceipt = (source = {}, fallback = {}) => {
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

// --- pending checkout context (initiatePayment identifiers) ---
export const readPendingPayment = () => {
  try {
    const raw =
      localStorage.getItem(PENDING_PAYMENT_KEY) || sessionStorage.getItem(PENDING_PAYMENT_KEY);
    const pending = JSON.parse(raw || "null");
    return pending && typeof pending === "object" ? pending : null;
  } catch {
    return null;
  }
};

export const savePendingPayment = (context) => {
  try {
    const serialized = JSON.stringify(context);
    localStorage.setItem(PENDING_PAYMENT_KEY, serialized);
    sessionStorage.setItem(PENDING_PAYMENT_KEY, serialized);
  } catch {
    // Storage unavailable: the return trip falls back to the URL parameters.
  }
};

export const clearPendingPayment = () => {
  try {
    localStorage.removeItem(PENDING_PAYMENT_KEY);
    sessionStorage.removeItem(PENDING_PAYMENT_KEY);
  } catch {
    // Nothing to clean up.
  }
};

// --- last confirmed calculatePayment payload (409 display source) ---
export const readPaymentSnapshot = (memberId = "") => {
  try {
    const saved = JSON.parse(localStorage.getItem(PAYMENT_SNAPSHOT_KEY) || "null");
    if (!saved || !saved.details) return null;
    if (memberId && saved.memberId && saved.memberId !== memberId) return null;
    return saved.details;
  } catch {
    return null;
  }
};

export const savePaymentSnapshot = (details) => {
  try {
    localStorage.setItem(
      PAYMENT_SNAPSHOT_KEY,
      JSON.stringify({ memberId: details?.member_id || "", details, savedAt: Date.now() })
    );
  } catch {
    // Snapshot is only a display cache.
  }
};

export const clearPaymentSnapshot = () => {
  try {
    localStorage.removeItem(PAYMENT_SNAPSHOT_KEY);
  } catch {
    // Nothing to clean up.
  }
};

// --- last handled gateway outcome (non-success status view) ---
export const readPaymentOutcome = (memberId = "") => {
  try {
    const saved = JSON.parse(sessionStorage.getItem(PAYMENT_OUTCOME_KEY) || "null");
    if (!saved || !saved.outcome) return null;
    if (memberId && saved.memberId && saved.memberId !== memberId) return null;
    return saved.outcome;
  } catch {
    return null;
  }
};

export const savePaymentOutcome = (outcome) => {
  try {
    sessionStorage.setItem(
      PAYMENT_OUTCOME_KEY,
      JSON.stringify({ memberId: getMemberIdFromToken(), outcome })
    );
  } catch {
    // Outcome is only a display cache.
  }
};

export const clearPaymentOutcome = () => {
  try {
    sessionStorage.removeItem(PAYMENT_OUTCOME_KEY);
  } catch {
    // Nothing to clean up.
  }
};

// --- confirmed receipt (source of truth for the completed step) ---
export const readPaymentReceipt = (memberId = "") => {
  try {
    const saved = JSON.parse(localStorage.getItem(PAYMENT_RECEIPT_KEY) || "null");
    if (!saved || !saved.receipt) return null;
    if (memberId && saved.memberId && saved.memberId !== memberId) return null;
    return saved.receipt;
  } catch {
    return null;
  }
};

export const savePaymentReceipt = (receipt, memberId = getMemberIdFromToken()) => {
  if (!receipt) return;
  try {
    const stamped =
      Number(receipt.confirmedAt) > 0
        ? receipt
        : { ...receipt, confirmedAt: Date.now() };
    localStorage.setItem(
      PAYMENT_RECEIPT_KEY,
      JSON.stringify({ memberId: memberId || receipt.memberId || "", receipt: stamped })
    );
  } catch {
    // Storage unavailable: the receipt is still rendered from page state.
  }
};

export const clearPaymentReceipt = () => {
  try {
    localStorage.removeItem(PAYMENT_RECEIPT_KEY);
  } catch {
    // Nothing to clean up.
  }
};

// calculatePayment can lag behind verifyAndUpdatePayment (or answer 409 while
// the transaction settles), so a receipt the backend already confirmed stays
// authoritative for a short while. Older receipts are ignored so a settled
// payment from an earlier file never masks a new amount due.
export const RECEIPT_TRUST_WINDOW_MS = 24 * 60 * 60 * 1000;

export const isTrustedReceipt = (receipt, { paymentId = "" } = {}) => {
  if (!receipt) return false;
  if (!isSuccessStatus(receipt.paymentStatus)) return false;

  const stamp = Number(receipt.confirmedAt) || Date.parse(receipt.paidAt || "");
  if (Number.isFinite(stamp) && stamp > 0 && Date.now() - stamp > RECEIPT_TRUST_WINDOW_MS) {
    return false;
  }

  // A different payment_id means calculatePayment is already working on another
  // payment, so this receipt belongs to a previous one.
  if (paymentId && receipt.paymentId && String(paymentId) !== String(receipt.paymentId)) {
    return false;
  }

  return true;
};