import React, { useState, useEffect, useMemo, useCallback } from "react";
import DOMPurify from "dompurify";
import { useNavigate } from "react-router-dom";
import Sidebar from "../Components/Sidebar";
import Header from "../Components/Header";
import Footer from "../Components/Footer";
import {
  Upload,
  FileText,
  Calendar,
  Download,
  MessageSquare,
  Check,
  CheckCircle,
  Info,
  ArrowRight,
  ChevronRight,
  HelpCircle,
  Headphones,
  User,
  Edit3,
  Save,
} from "lucide-react";
import { getStoredUser, isEmailVerified } from "../utils/user";
import {
  PROGRESS_STATE,
  getDetailedStageProgress,
  getFilingStageProgress,
  getJourneyStepStates,
  resolveFileStatus,
  hasSubmittedTaxpayerInfo,
  hasUploadedDocuments,
} from "../utils/filingStatus";
import { getMediaUrlCandidates, resolveMediaUrl } from "../utils/media";
import { URLS } from "../url";
import WelcomeModal from "../Components/WelcomeModal";
import "../styles/Dashboard.css";
import "../styles/ClientDashboard.css";
import "../styles/ck-content.css";
import SendQueryModal from "../Components/SendQueryModal";
import ExpertMessageModal from "../Components/ExpertMessageModal";

// ── DOMPurify configuration ─────────────────────────────────────────────
const PURIFY_CONFIG = {
  USE_PROFILES: { html: true },
  ADD_TAGS: ["colgroup", "col", "figure", "figcaption", "mark", "u", "s", "strike"],
  ADD_ATTR: [
    "target",
    "rel",
    "data-ck-alignment",
    "style",
    "class",
    "align",
    "dir",
    "title",
    "border",
    "cellpadding",
    "cellspacing",
    "colspan",
    "rowspan",
    "width",
    "height",
  ],
  ALLOW_DATA_ATTR: true,
};


function sanitizeCkHtml(html) {
  if (!html || typeof html !== "string") return "";
  const trimmed = html.trim();
  if (!trimmed) return "";
  try {
    const raw = !/<[a-z][\s\S]*>/i.test(trimmed) ? `<p>${trimmed}</p>` : trimmed;
    if (typeof DOMPurify?.sanitize === "function") {
      return DOMPurify.sanitize(raw, PURIFY_CONFIG);
    }
    return raw;
  } catch (err) {
    console.error("DOMPurify sanitization error:", err);
    return trimmed;
  }
}

// Banner image component — tries all candidate URLs with fallback
const OverviewBannerImg = ({ imagePath }) => {
  const [candidateIndex, setCandidateIndex] = useState(0);
  const [failed, setFailed] = useState(false);
  const candidates = useMemo(() => getMediaUrlCandidates(imagePath), [imagePath]);

  useEffect(() => {
    setCandidateIndex(0);
    setFailed(false);
  }, [imagePath]);

  if (!imagePath || !candidates.length || failed) return null;
  const src = candidates[candidateIndex];
  const safeBgUrl = encodeURI(src).replace(/"/g, '\\"');

  return (
    <div className="cd-overview-banner">
      <div className="cd-overview-banner-bg" style={{ backgroundImage: `url("${safeBgUrl}")` }} />
      <img
        src={src}
        alt="Overview & Guidelines"
        onError={() => {
          if (candidateIndex < candidates.length - 1) setCandidateIndex((p) => p + 1);
          else setFailed(true);
        }}
      />
    </div>
  );
};

const ClientDashboard = () => {
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [user, setUser] = useState(null);
  const [dashboardData, setDashboardData] = useState(null);
  const [taxpayerData, setTaxpayerData] = useState(null);
  const [documentsData, setDocumentsData] = useState(null);
  const [schedulesData, setSchedulesData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [showWelcomeModal, setShowWelcomeModal] = useState(false);
  const [welcomeUserData, setWelcomeUserData] = useState(null);
  // The dialog owns its own message/sending/success/error state; the page only
  // needs to know whether it is visible.
  const [showPocModal, setShowPocModal] = useState(false);
  const [isQueryModalOpen, setIsQueryModalOpen] = useState(false);

  const navigate = useNavigate();

  const fetchTaxpayerData = async () => {
    try {
      const token = localStorage.getItem("token") || sessionStorage.getItem("token");
      if (!token) return;
      const res = await fetch(URLS.GetTaxPayer, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        const record = data?.success ? data.data : null;
        const submitted = hasSubmittedTaxpayerInfo(record);
        setTaxpayerData(submitted ? record : null);
        try {
          if (submitted) localStorage.setItem("taxpayer_completed", "true");
          else localStorage.removeItem("taxpayer_completed");
        } catch (_) { }
      }
    } catch (err) {
      console.error("Error fetching taxpayer data:", err);
    }
  };

  const fetchDocumentsData = async () => {
    try {
      const token = localStorage.getItem("token") || sessionStorage.getItem("token");
      if (!token) return;
      const res = await fetch(URLS.GetDocuments, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        const docs = Array.isArray(data.data)
          ? data.data
          : Array.isArray(data)
            ? data
            : Array.isArray(data?.documents)
              ? data.documents
              : [];
        setDocumentsData(docs);
        if (docs.length > 0) {
          try {
            localStorage.setItem("documents_completed", "true");
          } catch (_) { }
        } else {
          try {
            localStorage.removeItem("documents_completed");
          } catch (_) { }
        }
      }
    } catch (err) {
      console.error("Error fetching documents data:", err);
    }
  };

  const fetchScheduleData = async () => {
    try {
      const token = localStorage.getItem("token") || sessionStorage.getItem("token");
      if (!token) return;
      const res = await fetch(URLS.GetScheduleTaxNote, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        if (data.success && data.data) {
          const list = Array.isArray(data.data) ? data.data : [data.data];
          setSchedulesData(list);
          if (list.length > 0) {
            try {
              localStorage.setItem("consultation_scheduled", "true");
            } catch (_) { }
          }
        }
      }
    } catch (err) {
      console.error("Error fetching schedule data in ClientDashboard:", err);
    }
  };

  const fetchUserProfile = async () => {
    try {
      const token = localStorage.getItem("token") || sessionStorage.getItem("token");
      if (!token) return;
      const res = await fetch(URLS.GetProfile, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        if (data.success && data.data) {
          const profileData = data.data;
          const stored = getStoredUser() || {};
          const updated = {
            ...stored,
            ...profileData,
            cmember: profileData.cmember ?? stored.cmember,
            file_status: profileData.file_status || stored.file_status || { code: "", name: "" },
          };
          setUser(updated);
          localStorage.setItem("user", JSON.stringify(updated));
          setWelcomeUserData(updated);
          const shouldShowFromProfile =
            profileData.showWelcome === true ||
            profileData.showWelcome === "true" ||
            profileData.showWelcome === 1;
          if (shouldShowFromProfile && sessionStorage.getItem("welcome_dismissed") !== "true") {
            setShowWelcomeModal(true);
          }
        }
      }
    } catch (err) {
      console.error("Error fetching profile:", err);
    }
  };

  const fetchDashboardData = async () => {
    try {
      const token = localStorage.getItem("token") || sessionStorage.getItem("token");
      const headers = { "Content-Type": "application/json" };
      if (token) headers["Authorization"] = `Bearer ${token}`;
      const res = await fetch(URLS.GetDashboard,
        { method: "POST", headers, body: JSON.stringify({}) });
      if (res.ok) {
        const data = await res.json();
        if (data.success && data.data) setDashboardData(data.data);
        else if (data.data) setDashboardData(data.data);
        else if (data.success) setDashboardData(data);
      }
    } catch (err) {
      console.error("Error fetching dashboard:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const storedUser = JSON.parse(localStorage.getItem("user") || "{}");
    const shouldDisplay = localStorage.getItem("showWelcomeModal") === "true";

    // Only set welcome data if we should display the modal
    if (shouldDisplay && sessionStorage.getItem("welcome_dismissed") !== "true") {
      setWelcomeUserData({
        ...storedUser,
        name: [storedUser.first_name, storedUser.last_name]
          .filter(Boolean)
          .join(" "),
      });
      setShowWelcomeModal(true);
    }
  }, []);

  useEffect(() => {
    const loadUser = () => {
      const stored = getStoredUser();
      if (!stored) { navigate("/login"); return; }
      setUser(stored);
    };
    loadUser();
    fetchDashboardData();
    fetchUserProfile();
    fetchTaxpayerData();
    fetchDocumentsData();
    fetchScheduleData();
    const handleUserUpdated = () => {
      loadUser();
      fetchDashboardData();
      fetchUserProfile();
      fetchTaxpayerData();
      fetchDocumentsData();
      fetchScheduleData();
    };
    window.addEventListener("user-updated", handleUserUpdated);
    const handleResize = () => setSidebarOpen(window.innerWidth > 768);
    handleResize();
    window.addEventListener("resize", handleResize);
    return () => {
      window.removeEventListener("user-updated", handleUserUpdated);
      window.removeEventListener("resize", handleResize);
    };
  }, [navigate]);

  if (!user) return null;

  // ── Dashboard payload → UI mapping ───────────────────────────────────
  const header = dashboardData?.header;
  const deadlineCard = dashboardData?.cards?.days_to_deadline;
  const documentsCard = dashboardData?.cards?.documents;
  const preparerCard = dashboardData?.cards?.preparer;
  const contactCard = dashboardData?.point_of_contact;
  const referralRewards = dashboardData?.referral_rewards;

  const displayName = header?.name || dashboardData?.member?.name || user?.name || user?.first_name || "";
  const displayFileNo = header?.file_no ?? dashboardData?.member?.file_no ?? user?.file_no ?? "";
  const displayTaxYear = header?.year || "";

  // Single source of truth for the current file status: the raw API value is
  // normalised into one canonical workflow code used by every stage below.
  const {
    code: fileStatusCode,
    name: fileStatusName,
    info: currentStatusInfo,
  } = resolveFileStatus({ header, dashboardData, user });

  const isRejectedStatus =
    fileStatusCode === "EF_REJ" ||
    /rejected/i.test(fileStatusName) ||
    /rejected/i.test(currentStatusInfo?.label);

  const displayStatus = isRejectedStatus
    ? "E - Filed & Awaiting Acceptance - 1"
    : (currentStatusInfo.label || fileStatusName || "Registered");

  const detailedProgress = getDetailedStageProgress(currentStatusInfo.code);
  const graphProgress = detailedProgress.overallProgress;

  // Tax Deadline card: the backend owns the countdown. `days` arrives as null
  // until the deadline window opens, so we show a dash instead of inventing one.
  const deadlineDays =
    deadlineCard?.days !== null &&
      deadlineCard?.days !== undefined &&
      Number.isFinite(Number(deadlineCard.days))
      ? Number(deadlineCard.days)
      : null;
  const deadlineCaption =
    deadlineCard?.status || deadlineCard?.label || "Remaining until next filing deadline";

  // Referral Rewards card, mapped straight from `referral_rewards`:
  const referralBonusAmount = Number(referralRewards?.available_referral_bonus ?? 0);
  const referralCreditAvailable = Number(referralRewards?.my_available_registration_credit ?? 0);

  const formatAmount = (value) => {
    const num = typeof value === "number" ? value : Number(value);
    return Number.isFinite(num) ? num.toFixed(2) : "0.00";
  };

  // point_of_contact carries the full record (name, email, phone); the preparer
  const poc = contactCard || preparerCard || dashboardData?.preparer;
  const pocName = poc?.name || "";
  const pocPhone = poc?.contact_number || "";
  const pocEmail = poc?.email || "";

  const getInitials = (name) => {
    if (!name) return "TP";
    const parts = name.trim().split(/\s+/);
    return parts.length === 1 ? parts[0].substring(0, 2).toUpperCase() : (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  };
  const pocInitials = getInitials(pocName);

  const formatPhoneNumber = (phone) => {
    if (!phone) return "";
    const digits = phone.replace(/\D/g, "");
    return digits.length === 10 ? `${digits.slice(0, 3)} ${digits.slice(3, 6)} ${digits.slice(6)}` : phone;
  };
  const pocPhoneDisplay = pocPhone ? `+1 ${formatPhoneNumber(pocPhone)}` : pocEmail || "";

  const now = new Date();
  const dateDisplay = now.toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });

  // The IRS acceptance banner follows the same milestone rules as the stepper,
  // so "awaiting acceptance" never reads as "accepted".
  const filingStageProgress = getFilingStageProgress(fileStatusCode);
  const irsAccepted = filingStageProgress.irsAcceptance === PROGRESS_STATE.COMPLETED;

  const recentActivity = dashboardData?.recent_activity || dashboardData?.activities || [];

  // ── Intake visibility: RGO, BIP, SP, DP, and IP (Interview Pending) ──
  const showIntakeSteps = (() => {
    const code = (currentStatusInfo?.code || fileStatusCode || "").toUpperCase().trim();
    if (["RGO", "BIP", "SP", "DP", "IP"].includes(code)) return true;
    const norm = (fileStatusName || currentStatusInfo?.label || displayStatus || "").toLowerCase().trim();
    if (norm.includes("registered")) return true;
    if (norm.includes("basic information") || norm.includes("information pending")) return true;
    if (norm.includes("schedul")) return true;
    if (norm.includes("documents pending") || norm.includes("document pending")) return true;
    if (norm.includes("interview")) return true;
    return false;
  })();

  // ── Complete Your Intake: use status directly from API ──────────────
  const intakeStepsApi = Array.isArray(dashboardData?.complete_your_intake?.steps)
    ? dashboardData.complete_your_intake.steps
    : [];

  const getIntakeStatus = (key, fallback = "Pending") => {
    const found = intakeStepsApi.find((s) => s?.key === key);
    if (typeof found?.status === "string" && found.status.trim()) {
      return found.status.trim();
    }
    const secondary =
      dashboardData?.intake?.[key]?.status ||
      dashboardData?.[key]?.status ||
      fallback;
    return typeof secondary === "string" && secondary.trim() ? secondary.trim() : fallback;
  };

  // Intake step statuses directly from API complete_your_intake
  // complete_your_intake.steps is authoritative; the documents card only supplies
  // a fallback when the backend omits that step.
  const basicInfoStatus = getIntakeStatus("basic_information", "Pending");
  const documentsStatus = getIntakeStatus("documents", documentsCard?.status || "Pending");
  const consultationStatus = getIntakeStatus("consultation", "Not started");

  // Each intake step also carries an optional title/description. The backend may
  // leave them empty, so the panel keeps its own copy as the fallback text.
  const getIntakeStepCopy = (key, fallbackTitle, fallbackDescription) => {
    const found = intakeStepsApi.find((s) => s?.key === key);
    const title = typeof found?.title === "string" && found.title.trim() ? found.title.trim() : fallbackTitle;
    const description =
      typeof found?.description === "string" && found.description.trim()
        ? found.description.trim()
        : fallbackDescription;
    return { title, description };
  };

  const basicInfoCopy = getIntakeStepCopy(
    "basic_information",
    "Basic Information",
    "Personal identity, spouse info, dependents, and bank details."
  );
  const documentsCopy = getIntakeStepCopy(
    "documents",
    "Upload Tax Documents",
    "W-2 forms, 1099s, prior year returns, and related tax papers."
  );
  const consultationCopy = getIntakeStepCopy(
    "consultation",
    "Schedule Consultation",
    "Book a dedicated discussion with your tax preparation executive."
  );

  const isStepComplete = (status) => Boolean(status && /^(complete|completed|done)$/i.test(status.trim()));

  const totalIntakeSteps =
    typeof dashboardData?.complete_your_intake?.total === "number" && dashboardData.complete_your_intake.total > 0
      ? dashboardData.complete_your_intake.total
      : 3;

  const completedIntakeCount =
    typeof dashboardData?.complete_your_intake?.completed === "number"
      ? dashboardData.complete_your_intake.completed
      : [basicInfoStatus, documentsStatus, consultationStatus].filter(isStepComplete).length;

  const intakeProgressPercent = Math.round((completedIntakeCount / totalIntakeSteps) * 100);

  // Pill badge helper
  const getStatusPillClass = (status) => {
    if (!status) return "dt-pill not-started";
    const s = status.toLowerCase().trim();
    if (s === "complete" || s === "completed" || s === "done") return "dt-pill done";
    if (s === "in progress" || s === "in_progress" || s === "inprogress" || s === "todo") return "dt-pill todo";
    return "dt-pill not-started";
  };

  // Derive completion for journey step badges from intake status and submission data
  const isTaxpayerCompleted = Boolean(
    isStepComplete(basicInfoStatus) ||
    hasSubmittedTaxpayerInfo(taxpayerData) ||
    hasSubmittedTaxpayerInfo(dashboardData?.taxpayer)
  );

  const isDocumentsCompleted = Boolean(
    isStepComplete(documentsStatus) ||
    hasUploadedDocuments(
      documentsData,
      dashboardData?.documents,
      dashboardData?.uploaded_documents,
      dashboardData?.document_uploads
    )
  );

  // ── Overview content from API ─────────────────────────────────────────
  const dashboardContent = dashboardData?.dashboard_content || dashboardData?.dashboardContent;

  // Pick the first non-empty HTML/text value across all candidate field paths.
  const overviewBody = (() => {
    const candidates = [
      dashboardContent?.page_title,
      dashboardContent?.description,
      dashboardContent?.welcome_text,
      dashboardContent?.body,
      dashboardContent?.content,
      dashboardContent?.html,
      dashboardContent?.text,
      dashboardData?.page_title,
      dashboardData?.description,
      dashboardData?.content,
      dashboardData?.body,
    ];
    for (const c of candidates) {
      if (c && typeof c === "string" && c.trim()) return c.trim();
    }
    return "";
  })();

  // Sanitized HTML ready for dangerouslySetInnerHTML
  const overviewBodyHtml = sanitizeCkHtml(overviewBody);

  // Overview image — check all API paths the backend might use
  const pickImagePath = (v) => {
    if (!v) return "";
    if (typeof v === "string") return v;
    if (typeof v === "object") return v.url || v.path || v.src || v.image || "";
    return "";
  };
  const extractImg = (obj) => {
    if (!obj || typeof obj !== "object") return "";
    for (const k of ["banner_image", "bannerImage", "file_status_image", "status_image", "image", "img", "url", "path", "src"]) {
      const p = pickImagePath(obj[k]); if (p) return p;
    }
    return "";
  };
  const overviewImage = (() => {
    const statusCode = currentStatusInfo.code;
    // 1. From status list
    for (const list of [dashboardData?.file_statuses, dashboardData?.file_status_list, dashboardData?.status_list, dashboardContent?.file_statuses, dashboardContent?.status_images]) {
      if (!Array.isArray(list)) continue;
      const match = list.find((item) => (item?.code || item?.status_code || item?.file_status_code || "").toUpperCase().trim() === statusCode);
      const img = extractImg(match); if (img) return img;
    }
    // 2. From status map
    for (const map of [dashboardData?.file_status_images, dashboardData?.status_images, dashboardContent?.file_status_images, dashboardContent?.status_images]) {
      if (!map || typeof map !== "object" || Array.isArray(map)) continue;
      const v = map[statusCode] || map[statusCode?.toLowerCase()];
      const p = pickImagePath(v) || extractImg(v); if (p) return p;
    }
    // 3. Direct fields
    return (
      pickImagePath(dashboardContent?.banner_image) ||
      pickImagePath(dashboardContent?.bannerImage) ||
      pickImagePath(dashboardContent?.image) ||
      pickImagePath(dashboardContent?.file_status_image) ||
      extractImg(dashboardData?.file_status) ||
      pickImagePath(dashboardData?.file_status?.banner_image) ||
      pickImagePath(dashboardData?.file_status?.image) ||
      pickImagePath(dashboardData?.file_status_image) ||
      pickImagePath(dashboardData?.banner_image) ||
      pickImagePath(dashboardData?.header?.banner_image) ||
      pickImagePath(dashboardData?.header?.file_status_image) ||
      extractImg(welcomeUserData?.file_status) ||
      extractImg(user?.file_status) ||
      ""
    );
  })();

  // ── Overview Guidance Image suppression condition ──────────
  // Hide image for: Registered Users, Basic Info Pending, Schedule Pending, Documents Pending, Interview Pending
  const shouldHideOverviewImage = (() => {
    const code = (currentStatusInfo?.code || fileStatusCode || "").toUpperCase().trim();
    if (["RGO", "BIP", "SP", "DP", "IP"].includes(code)) return true;
    const norm = (fileStatusName || currentStatusInfo?.label || displayStatus || "").toLowerCase().trim();
    if (norm.includes("registered")) return true;
    if (norm.includes("basic information") || norm.includes("information pending")) return true;
    if (norm.includes("schedul")) return true;
    if (norm.includes("documents pending") || norm.includes("document pending")) return true;
    if (norm.includes("interview")) return true;
    return false;
  })();

  const canShowOverviewImage = Boolean(overviewImage && !shouldHideOverviewImage);

  // ── Tax Year 2026 Journey Steps ──────────────────────────────────────
  // Every milestone is calculated independently by the shared status mapping:
  // Client info / Documents from their own submission data, the remaining four
  // purely from the current file status.
  const journeySteps = getJourneyStepStates({
    fileStatusCode,
    taxpayerCompleted: isTaxpayerCompleted,
    documentsCompleted: isDocumentsCompleted,
  }).map((step) => ({
    ...step,
    done: step.state === PROGRESS_STATE.COMPLETED,
    inProgress: step.state === PROGRESS_STATE.IN_PROGRESS,
  }));

  const emailVerified = isEmailVerified(user);

  const ActivityIcon = ({ type }) => {
    const base = { width: 36, height: 36, borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 };
    const t = (type || "").toLowerCase();
    if (t.includes("check") || t.includes("accept") || t.includes("complete")) {
      return <div style={{ ...base, background: "#EEF2FF", color: "#1D2347" }}><Check size={16} /></div>;
    }
    if (t.includes("calendar") || t.includes("schedule")) {
      return <div style={{ ...base, background: "#F0FDF4", color: "#2c2f7e" }}><Calendar size={16} /></div>;
    }
    if (t.includes("payment") || t.includes("fee")) {
      return <div style={{ ...base, background: "#FEF3C7", color: "#D97706" }}><FileText size={16} /></div>;
    }
    if (t.includes("upload") || t.includes("doc")) {
      return <div style={{ ...base, background: "#F1F5F9", color: "#64748B" }}><Upload size={16} /></div>;
    }
    if (t.includes("user") || t.includes("account") || t.includes("basic") || t.includes("register")) {
      return <div style={{ ...base, background: "#F1F5F9", color: "#1D2347" }}><User size={16} /></div>;
    }
    return <div style={{ ...base, background: "#F1F5F9", color: "#64748B" }}><FileText size={16} /></div>;
  };

  const StepIcon = ({ idx }) => {
    const icons = [
      <path key="r1" d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />,
      <rect key="c1" x="3" y="4" width="18" height="18" rx="2" />,
      <path key="p1" d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />,
      <line key="pay1" x1="12" y1="1" x2="12" y2="23" />,
      <path key="rev1" d="M9 11l3 3L22 4" />,
      <polyline key="ef1" points="22 12 18 12 15 21 9 3 6 12 2 12" />,
    ];
    const extras = [
      <circle key="r2" cx="12" cy="7" r="4" />,
      <><line key="c2" x1="16" y1="2" x2="16" y2="6" /><line key="c3" x1="8" y1="2" x2="8" y2="6" /><line key="c4" x1="3" y1="10" x2="21" y2="10" /></>,
      <polyline key="p2" points="14 2 14 8 20 8" />,
      <path key="pay2" d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />,
      null,
      null,
    ];
    return (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
        {icons[idx]}
        {extras[idx]}
      </svg>
    );
  };

  return (
    <div className="dashboard-container">
      <Sidebar sidebarOpen={sidebarOpen} setSidebarOpen={setSidebarOpen} />
      {sidebarOpen && <div className="sidebar-overlay" onClick={() => setSidebarOpen(false)} />}

      <main className="main-content">
        <Header sidebarOpen={sidebarOpen} setSidebarOpen={setSidebarOpen} />

        <div className="dashboard-content">
          {/* {!emailVerified && (
            <div className="dt-verify-banner">
              <div className="dt-verify-banner-left">
                <AlertCircle size={18} />
                <span>Your email is not verified yet. Please verify to secure your account.</span>
              </div>
              <button type="button" className="dt-verify-banner-btn" onClick={() => navigate("/verify-email")}>
                Verify Email
              </button>
            </div>
          )} */}

          <div className="cd-wrapper">
            {/* Welcome Row */}
            <div className="cd-welcome-row">
              <div className="cd-welcome-left">
                <p className="cd-portal-label">CLIENT PORTAL</p>
                <h1 className="cd-welcome-title">Welcome back, {displayName}</h1>
                <p className="cd-welcome-sub">Your tax journey, organized in one place.</p>
              </div>
              <div className="cd-welcome-right">
                <div className="cd-date-block">
                  <span className="cd-date-label">Current Date</span>
                  <span className="cd-date-value">{dateDisplay}</span>
                </div>
                <button className="cd-contact-expert-btn"
                  onClick={() => setIsQueryModalOpen(true)}
                // onClick={() => setShowPocModal(true)}
                >
                  <HelpCircle size={15} />
                  Send Query
                </button>
              </div>
            </div>

            {/* IRS Banner */}
            <div className="cd-irs-banner">
              <div className="cd-irs-banner-left">
                <div className="cd-irs-check"><Check size={16} /></div>
                <span>{irsAccepted ? "Your tax return has been accepted by the IRS." : `Your filing status: ${displayStatus}`}</span>
              </div>
              <button className="cd-irs-link" onClick={() => navigate("/dashboard/tax-summary")}>
                View Tax Summary <ChevronRight size={14} />
              </button>
            </div>

            {/* Metrics */}
            <div className="cd-metrics">
              <div className="cd-metric-card">
                <div className="cd-metric-header">
                  <span className="cd-metric-label">Account Information</span>
                  <div className="cd-metric-icon cd-icon-blue"><FileText size={16} /></div>
                </div>
                <p className="cd-metric-value cd-mono">#{displayFileNo || "—"}</p>
                <span className="cd-metric-badge cd-badge-green">{displayStatus}</span>
              </div>

              <div className="cd-metric-card">
                <div className="cd-metric-header">
                  <span className="cd-metric-label">Tax Deadline</span>
                  <div className="cd-metric-icon cd-icon-orange"><Calendar size={16} /></div>
                </div>
                <p className="cd-metric-value">
                  {deadlineDays ?? "—"}
                  {deadlineDays !== null && <span className="cd-metric-unit"> days</span>}
                </p>
                <span className="cd-metric-sub">{deadlineCaption}</span>
              </div>

              <div className="cd-metric-card">
                <div className="cd-metric-header">
                  <span className="cd-metric-label">Referral Rewards</span>
                  <div className="cd-metric-icon cd-icon-purple">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" />
                      <path d="M23 21v-2a4 4 0 0 0-3-3.87" /><path d="M16 3.13a4 4 0 0 1 0 7.75" />
                    </svg>
                  </div>
                </div>
                <div className="cd-refer-values">
                  <div className="cd-refer-stat">
                    <span className="cd-refer-stat-head">
                      <span className="cd-bonus">Bonus</span>
                    </span>
                    <p className="cd-metric-value">${formatAmount(referralBonusAmount)}</p>
                  </div>
                  <div className="cd-refer-stat cd-refer-stat-right">
                    {/* <span className="cd-bonus-chip">Credit</span> */}
                    <span className="cd-refer-stat-head">
                      <span className="cd-bonus">Credit</span>
                    </span>
                    <p className="cd-metric-value">${formatAmount(referralCreditAvailable)}</p>
                  </div>
                </div>
                <button className="cd-refer-link" onClick={() => navigate("/dashboard/referrals")}>
                  Refer a Friend <ChevronRight size={13} />
                </button>
              </div>

              <div className="cd-metric-card cd-expert-card">
                <div className="cd-metric-header">
                  <span className="cd-metric-label">Your Tax Expert</span>
                  <div className="cd-expert-avatar">{pocInitials}</div>
                </div>
                <p className="cd-expert-name">{pocName || "Support Specialist"}</p>
                <p className="cd-expert-phone">{pocPhoneDisplay}</p>
                <button className="cd-send-message-btn" onClick={() => setShowPocModal(true)}>
                  <MessageSquare size={14} />
                  Send Message
                </button>
              </div>
            </div>



            {/* ── Overview & Guidelines (image + dashboard content in one card) ── */}
            {(canShowOverviewImage || overviewBody) && (
              <div className="cd-overview-panel">
                <div className="cd-overview-head">
                  <div className="cd-overview-icon-title">
                    <div className="cd-overview-header-icon">
                      <Info size={19} />
                    </div>
                    <div>
                      <h2 className="cd-overview-title">Overview &amp; Guidelines</h2>
                      <p className="cd-overview-sub">Tax filing updates and official procedural notes for your account</p>
                    </div>
                  </div>
                </div>


                {(
                  <>
                    <div className="cd-overview-unified">
                      {canShowOverviewImage && (
                        <OverviewBannerImg imagePath={overviewImage} />
                      )}
                      {overviewBodyHtml && (
                        <div
                          className="cd-overview-body ck-content-view"
                          dangerouslySetInnerHTML={{ __html: overviewBodyHtml }}
                        />
                      )}
                    </div>
                  </>
                )}
              </div>
            )}

            {/* ── Complete Your Intake Steps Card ── */}
            {showIntakeSteps && (
              <div className="cd-intake-card">
                <div className="cd-intake-card-header">
                  <div className="cd-intake-title-group">
                    <div className="cd-intake-header-icon">
                      <CheckCircle size={20} />
                    </div>
                    <div>
                      <div className="d-flex align-items-center gap-2">
                        <h2 className="cd-intake-title">Complete Your Intake</h2>
                        <span className="cd-intake-status-chip">
                          {completedIntakeCount === totalIntakeSteps ? "All Complete" : "Action Required"}
                        </span>
                      </div>
                      <p className="cd-intake-sub">Finish these required milestones so our tax specialists can prepare your return.</p>
                    </div>
                  </div>

                  <div className="cd-intake-progress-box">
                    <div className="cd-intake-progress-info">
                      <span className="cd-intake-progress-text">{completedIntakeCount} of {totalIntakeSteps} Steps Done</span>
                      <span className="cd-intake-progress-pct">{intakeProgressPercent}%</span>
                    </div>
                    <div className="cd-intake-progress-track">
                      <div
                        className="cd-intake-progress-bar"
                        style={{ width: `${intakeProgressPercent}%` }}
                      />
                    </div>
                  </div>
                </div>

                {/* 3 Modern Intake Step Cards in a Neat Grid */}
                <div className="cd-intake-grid">
                  {/* Step 1 – Basic Information */}
                  <div className={`cd-intake-tile ${isStepComplete(basicInfoStatus) ? "cd-tile-complete" : ""}`}>
                    <div className="cd-intake-tile-top">
                      <span className="cd-intake-step-tag">Step 1</span>
                      <span className={getStatusPillClass(basicInfoStatus)}>
                        {basicInfoStatus || "Pending"}
                      </span>
                    </div>
                    <div className="cd-intake-tile-main">
                      <div className={`cd-intake-tile-icon ${isStepComplete(basicInfoStatus) ? "icon-done" : "icon-user"}`}>
                        {isStepComplete(basicInfoStatus) ? (
                          <Check size={18} strokeWidth={3} />
                        ) : (
                          <User size={18} />
                        )}
                      </div>
                      <div className="cd-intake-tile-text">
                        <h4>{basicInfoCopy.title}</h4>
                        <p>{basicInfoCopy.description}</p>
                      </div>
                    </div>
                    <div className="cd-intake-tile-footer">
                      <button
                        type="button"
                        className="cd-intake-btn"
                        onClick={() => navigate("/dashboard/basic-info/taxpayer")}
                      >
                        Review details <ArrowRight size={14} />
                      </button>
                    </div>
                  </div>

                  {/* Step 2 – Upload Documents */}
                  <div className={`cd-intake-tile ${isStepComplete(documentsStatus) ? "cd-tile-complete" : ""}`}>
                    <div className="cd-intake-tile-top">
                      <span className="cd-intake-step-tag">Step 2</span>
                      <span className={getStatusPillClass(documentsStatus)}>
                        {documentsStatus || "Pending"}
                      </span>
                    </div>
                    <div className="cd-intake-tile-main">
                      <div className={`cd-intake-tile-icon ${isStepComplete(documentsStatus) ? "icon-done" : "icon-upload"}`}>
                        {isStepComplete(documentsStatus) ? (
                          <Check size={18} strokeWidth={3} />
                        ) : (
                          <Upload size={18} />
                        )}
                      </div>
                      <div className="cd-intake-tile-text">
                        <h4>{documentsCopy.title}</h4>
                        <p>{documentsCopy.description}</p>
                      </div>
                    </div>
                    <div className="cd-intake-tile-footer">
                      <button
                        type="button"
                        className="cd-intake-btn"
                        onClick={() => navigate("/dashboard/upload")}
                      >
                        Upload files <ArrowRight size={14} />
                      </button>
                    </div>
                  </div>

                  {/* Step 3 – Schedule Consultation */}
                  <div className={`cd-intake-tile ${isStepComplete(consultationStatus) ? "cd-tile-complete" : ""}`}>
                    <div className="cd-intake-tile-top">
                      <span className="cd-intake-step-tag">Step 3</span>
                      <span className={getStatusPillClass(consultationStatus)}>
                        {consultationStatus || "Not started"}
                      </span>
                    </div>
                    <div className="cd-intake-tile-main">
                      <div className={`cd-intake-tile-icon ${isStepComplete(consultationStatus) ? "icon-done" : "icon-calendar"}`}>
                        {isStepComplete(consultationStatus) ? (
                          <Check size={18} strokeWidth={3} />
                        ) : (
                          <Calendar size={18} />
                        )}
                      </div>
                      <div className="cd-intake-tile-text">
                        <h4>{consultationCopy.title}</h4>
                        <p>{consultationCopy.description}</p>
                      </div>
                    </div>
                    <div className="cd-intake-tile-footer">
                      <button
                        type="button"
                        className="cd-intake-btn"
                        onClick={() => navigate("/dashboard/schedule")}
                      >
                        Schedule now <ArrowRight size={14} />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* ── Tax Return Journey ────────────────────────── */}
            <div className="cd-journey-panel">
              <div className="cd-journey-header">
                <div>
                  <h2 className="cd-journey-title">{displayTaxYear ? `Tax Year ${displayTaxYear}` : "Tax Year"}</h2>
                  <p className="cd-journey-sub">Filing Progress &amp; Workflow</p>
                </div>
                <div className="cd-journey-status-badge">Status: {displayStatus}</div>
              </div>

              <div className="cd-stepper">
                {journeySteps.map((step, idx) => {
                  const isLast = idx === journeySteps.length - 1;
                  const sublabelClass = step.done
                    ? "cd-sublabel-completed"
                    : step.inProgress
                      ? "cd-sublabel-progress"
                      : "cd-sublabel-pending";
                  return (
                    <React.Fragment key={step.key}>
                      <div className="cd-step">
                        <div
                          className={`cd-step-circle ${step.done ? "cd-step-done" : step.inProgress ? "cd-step-active" : ""
                            }`}
                        >
                          {step.done ? <Check size={18} strokeWidth={3} /> : <StepIcon idx={idx} />}
                        </div>
                        <span
                          className={`cd-step-label ${step.inProgress
                              ? "cd-step-label-active"
                              : step.done
                                ? "cd-step-label-done"
                                : ""
                            }`}
                        >
                          {step.label}
                        </span>
                        <span className={`cd-step-sublabel ${sublabelClass}`}>
                          {step.statusLabel}
                        </span>
                      </div>
                      {!isLast && (
                        <div
                          className={`cd-step-line ${step.done ? "cd-step-line-done" : ""}`}
                        />
                      )}
                    </React.Fragment>
                  );
                })}
              </div>
            </div>

            {/* Bottom Grid */}
            <div className="cd-bottom-grid">
              {/* Recent Activity */}
              {/* <div className="cd-activity-panel">
                <div className="cd-activity-header">
                  <h3>Recent Activity</h3>
                  <button className="cd-view-all" onClick={() => navigate("#")}>View All Activity</button>
                </div>
                <div className="cd-activity-list">
                  {recentActivity.length === 0 ? (
                    <div className="cd-activity-empty">
                      <FileText size={28} strokeWidth={1.5} />
                      <p>No recent activity yet.</p>
                    </div>
                  ) : (
                    recentActivity.slice(0, 6).map((item, idx) => {
                      const rawDate = item.date || item.created_at || "";
                      const parsed = rawDate ? new Date(rawDate) : null;
                      const dateStr = parsed && !isNaN(parsed) ? parsed.toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" }) : rawDate;
                      const desc = item.description || item.document_name || (item.uploaded_by ? `Uploaded by ${item.uploaded_by}` : "");
                      return (
                        <div className="cd-activity-item" key={idx}>
                          <ActivityIcon type={item.icon || item.type || "file"} />
                          <div className="cd-activity-body">
                            <p className="cd-activity-title">{item.title}</p>
                            {desc && <p className="cd-activity-desc">{desc}</p>}
                            {dateStr && <p className="cd-activity-date">{dateStr}</p>}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div> */}

              {/* Right Column */}
              <div className="cd-right-col">
                <div className="cd-quick-panel">
                  <h3 className="cd-quick-title">Quick Actions</h3>
                  <div className="cd-quick-grid">
                    <button className="cd-quick-action" onClick={() => navigate("/dashboard/upload")}>
                      <div className="cd-qa-icon cd-qa-blue"><Upload size={22} /></div>
                      <span>Upload Documents</span>
                    </button>
                    <button className="cd-quick-action" onClick={() => navigate("/dashboard/tax-summary")}>
                      <div className="cd-qa-icon cd-qa-teal"><FileText size={22} /></div>
                      <span>View Tax Summary</span>
                    </button>
                    <button className="cd-quick-action" onClick={() => navigate("/dashboard/schedule")}>
                      <div className="cd-qa-icon cd-qa-orange"><Calendar size={22} /></div>
                      <span>Schedule Consultation</span>
                    </button>
                    <button className="cd-quick-action" onClick={() => navigate("/dashboard/download")}>
                      <div className="cd-qa-icon cd-qa-purple"><Download size={22} /></div>
                      <span>Download Tax Return</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <Footer />
      </main>

      <WelcomeModal
        isOpen={showWelcomeModal}
        onClose={() => {
          setShowWelcomeModal(false);
          localStorage.removeItem("showWelcomeModal");
          sessionStorage.setItem("welcome_dismissed", "true");
        }}
        userData={welcomeUserData}
      />


      <ExpertMessageModal
        isOpen={showPocModal}
        onClose={() => setShowPocModal(false)}
        expertName={pocName}
        expertInitials={pocInitials}
        expertContact={pocPhoneDisplay}
        user={user}
      />

      <SendQueryModal
        isOpen={isQueryModalOpen}
        onClose={() => setIsQueryModalOpen(false)}
      />
    </div>
  );
};

export default ClientDashboard;
