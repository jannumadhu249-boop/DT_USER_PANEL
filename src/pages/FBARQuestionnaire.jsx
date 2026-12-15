import { useEffect, useState } from "react";
import Sidebar from "../Components/Sidebar";
import Header from "../Components/Header";
import Footer from "../Components/Footer";
import { Download, Loader2, AlertCircle } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { URLS } from "../url";
import { getStoredUser } from "../utils/user";
import {
  getLatestSharedDocument,
  downloadFromFilePath,
} from "../utils/documentDownload";
import "../styles/Dashboard.css";

const FBAR_PARAGRAPHS = [
  "A United States person that has a financial interest in or signature authority over foreign financial accounts must file an FBAR if the aggregate value of the foreign financial accounts exceeds $10,000 at any time during the calendar year. Filing FBAR is a mandatory filing requirement for many 'United States Persons', including expats, who have 'Foreign Financial Accounts'.",
  "Keep in mind that those filing FBAR aren't taxed on the balance of the accounts or anything of the sort–it's truly just a reporting requirement so that the IRS knows what money lies overseas",
  "Please click the button below to download FBAR questionnaire and fill the document and upload it along with other tax documents",
];

const FBARQuestionnaire = () => {
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [downloading, setDownloading] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [fbarData, setFbarData] = useState(null);
  const navigate = useNavigate();

  useEffect(() => {
    const user = getStoredUser();
    if (!user) {
      navigate("/login");
      return;
    }

    // Fetch document info once on component mount
    const fetchDocumentInfo = async () => {
      const token = localStorage.getItem("token");
      if (!token) {
        navigate("/login");
        return;
      }

      try {
        setLoading(true);
        setError(null);
        const { filePath, fileName } = await getLatestSharedDocument(
          URLS.GetFbarDocuments,
          token
        );
        setFbarData({ filePath, fileName });
      } catch (err) {
        console.error("Error fetching document info:", err);
        setError(err.message || "Failed to load FBAR Questionnaire. Please try again later.");
      } finally {
        setLoading(false);
      }
    };

    fetchDocumentInfo();

    // Responsive sidebar
    const handleResize = () => setSidebarOpen(window.innerWidth > 768);
    handleResize();
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, [navigate]);

  const handleDownload = async () => {
    if (!fbarData) {
      setError("Document not available. Please refresh and try again.");
      return;
    }

    const token = localStorage.getItem("token");
    if (!token) {
      navigate("/login");
      return;
    }

    setDownloading(true);
    setError(null);

    try {
      const fileNo = getStoredUser()?.file_no || "document";

      // Direct download using file_path from GET API response - NO separate Download API call
      await downloadFromFilePath({
        filePath: fbarData.filePath,
        fileName: fbarData.fileName || `FBAR_Questionnaire_${fileNo}`,
        token,
        baseUrl: URLS.Base_Url.replace(/\/$/, ""), // Remove trailing slash for proper URL joining
      });
    } catch (err) {
      console.error("Download error:", err);
      setError(err.message || "Failed to download FBAR questionnaire. Please try again.");
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="dashboard-container">
      <Sidebar sidebarOpen={sidebarOpen} setSidebarOpen={setSidebarOpen} />
      {sidebarOpen && <div className="sidebar-overlay" onClick={() => setSidebarOpen(false)} />}
      <main className="main-content">
        <Header sidebarOpen={sidebarOpen} setSidebarOpen={setSidebarOpen} />

        {/* Breadcrumb */}
        <div className="breadcrumb">
          <a href="/dashboard">Home</a>
          <span className="breadcrumb-separator">›</span>
          <span className="breadcrumb-current">Fbar Questionnaire</span>
        </div>

        {/* Content */}
        <div className="form-container">
          <div className="form-card">
            <h3 className="form-title">Fbar Questionaire</h3>

            <div className="fbar-content">
              {FBAR_PARAGRAPHS.map((text) => (
                <p className="fbar-text" key={text}>
                  {text}
                </p>
              ))}

              {error && (
                <div className="alert alert-danger d-flex align-items-center gap-2 mb-3" style={{ fontSize: "0.9rem", borderRadius: "8px" }}>
                  <AlertCircle size={18} />
                  <span>{error}</span>
                </div>
              )}

              <div className="fbar-download-section">
                <button
                  className="btn-download-fbar"
                  onClick={handleDownload}
                  disabled={downloading || loading || !fbarData}
                >
                  {loading ? (
                    <>
                      <Loader2 size={20} style={{ animation: "spin 1s linear infinite" }} />
                      Loading...
                    </>
                  ) : downloading ? (
                    <>
                      <Loader2 size={20} style={{ animation: "spin 1s linear infinite" }} />
                      Downloading...
                    </>
                  ) : (
                    <>
                      <Download size={20} />
                      Download
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <Footer />
      </main>
    </div>
  );
};

export default FBARQuestionnaire;
