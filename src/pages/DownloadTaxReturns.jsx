import React, { useState, useEffect } from "react";
import Sidebar from "../Components/Sidebar";
import Header from "../Components/Header";
import Footer from "../Components/Footer";
import { useNavigate } from "react-router-dom";
import { ChevronLeft, ChevronRight } from "lucide-react";
import "../styles/Dashboard.css";
import { URLS } from "../url";

const PAGE_SIZE = 10;

const EMPTY_PAGINATION = { currentPage: 1, limit: PAGE_SIZE, totalRecords: 0, totalPages: 0 };

const DownloadTaxReturns = () => {
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const navigate = useNavigate();
  const [downloadTaxReturns, setDownloadTaxReturns] = useState([]);
  const [pagination, setPagination] = useState(EMPTY_PAGINATION);
  const [fetching, setFetching] = useState(true);
  const [error, setError] = useState(null);

  // Fetch tax returns for one page. Page/limit are sent in both the query
  // string and the body so the endpoint finds them either way.
  const fetchDownloadTaxReturns = async (page = 1, limit = PAGE_SIZE) => {
    setFetching(true);
    setError(null);
    const token = localStorage.getItem("token");
    try {
      const response = await fetch(`${URLS.GetDownloadTaxReturn}?page=${page}&limit=${limit}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ page, limit }),
      });
      const data = await response.json();
      if (data.success) {
        setDownloadTaxReturns(Array.isArray(data.data) ? data.data : []);
        setPagination(data.pagination || { ...EMPTY_PAGINATION, currentPage: page, limit });
      } else {
        setError(data.message || "Failed to fetch tax returns.");
      }
    } catch (err) {
      setError("Network error. Please try again.");
    } finally {
      setFetching(false);
    }
  };

  useEffect(() => {
    fetchDownloadTaxReturns();
  }, []);

  // Sidebar responsiveness
  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth <= 768) {
        setSidebarOpen(false);
      } else {
        setSidebarOpen(true);
      }
    };
    handleResize();
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  // Pagination values come from the API response; keep safe fallbacks for
  // missing fields
  const currentPage = pagination.currentPage || 1;
  const limit = pagination.limit || PAGE_SIZE;
  const totalRecords = pagination.totalRecords ?? downloadTaxReturns.length;
  const totalPages = pagination.totalPages || (totalRecords > 0 ? Math.ceil(totalRecords / limit) : 0);
  const startRecord = totalRecords === 0 ? 0 : (currentPage - 1) * limit + 1;
  const endRecord = Math.min(currentPage * limit, totalRecords);

  const handlePageChange = (page) => {
    if (fetching) return;
    if (page < 1 || page > totalPages || page === currentPage) return;
    fetchDownloadTaxReturns(page, limit);
  };

  // Build the page button list, collapsing long ranges with ellipses
  const getPageNumbers = () => {
    if (totalPages <= 7) {
      return Array.from({ length: totalPages }, (_, i) => i + 1);
    }
    const pages = [1];
    if (currentPage > 3) pages.push("start-ellipsis");
    for (let p = Math.max(2, currentPage - 1); p <= Math.min(totalPages - 1, currentPage + 1); p++) {
      pages.push(p);
    }
    if (currentPage < totalPages - 2) pages.push("end-ellipsis");
    pages.push(totalPages);
    return pages;
  };

  // Format date
  const formatDate = (isoString) => {
    const date = new Date(isoString);
    return date.toLocaleString("en-US", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    });
  };

  // Download handler
  const handleDownload = async (filePath, originalName) => {
    try {
      const token = localStorage.getItem("token");
      // Construct full URL — strip trailing slash from base and leading slash from path
      const baseUrl = (URLS.Base_Url || "https://api.dollartaxfiler.com/").replace(/\/$/, "");
      const normalizedPath = filePath.replace(/\\/g, "/").replace(/^\//, "");
      const downloadUrl = `${baseUrl}/${normalizedPath}`;

      const response = await fetch(downloadUrl, {
        method: "GET",
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      if (!response.ok) throw new Error("Download failed");

      const blob = await response.blob();
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download = originalName || "download";
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(link.href);
    } catch (error) {
      console.error("Download error:", error);
      alert("Could not download the file. Please try again.");
    }
  };

  return (
    <div className="dashboard-container">
      <Sidebar sidebarOpen={sidebarOpen} setSidebarOpen={setSidebarOpen} />
      {sidebarOpen && (
        <div className="sidebar-overlay" onClick={() => setSidebarOpen(false)} />
      )}
      <main className="main-content">
        <Header sidebarOpen={sidebarOpen} setSidebarOpen={setSidebarOpen} />

        {/* Breadcrumb */}
        <div className="breadcrumb">
          <a href="/dashboard">Home</a>
          <span className="breadcrumb-separator">›</span>
          <span className="breadcrumb-current">Download Tax Summary</span>
        </div>

        {/* Content */}
        <div className="form-container">
          <div className="form-card">
            <h3 className="form-title">Download Tax Returns</h3>
            <p className="form-description">
              Download your E-filed copies and Review copies here
            </p>

            <div className="table-card" style={{ marginTop: "2rem" }}>
              <div className="table-container">
                {fetching ? (
                  <div className="loading-message">Loading tax returns...</div>
                ) : error ? (
                  <div className="error-message">{error}</div>
                ) : (
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>S.NO</th>
                        <th>FILES</th>
                        <th>DOWNLOAD DOCUMENT</th>
                        <th>TAX YEAR</th>
                        <th>DATE & TIME</th>
                      </tr>
                    </thead>
                    <tbody>
                      {downloadTaxReturns.length === 0 ? (
                        <tr className="no-data">
                          <td colSpan="5" style={{ textAlign: "left", padding: "2rem" }}>
                            No records found
                          </td>
                        </tr>
                      ) : (
                        downloadTaxReturns.map((item, index) => (
                          <tr key={item._id}>
                            <td>{(currentPage - 1) * limit + index + 1}</td>
                            <td>{item.original_name}</td>
                            <td>
                              <button
                                className="btn btn-md btn-primary"
                                onClick={() =>
                                  handleDownload(item.file_path, item.original_name)
                                }
                              >
                                Download
                              </button>
                            </td>
                            <td>{item.year?.name || "N/A"}</td>
                            <td>{formatDate(item.createdAt)}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                )}
              </div>

              {/* Pagination Controls */}
              {!fetching && !error && totalRecords > 0 && (
                <div className="referral-table-footer">
                  <div className="referral-record-count">
                    Showing {startRecord}–{endRecord} of {totalRecords} records
                  </div>
                  {totalPages > 1 && (
                    <div className="referral-pagination">
                      <button
                        type="button"
                        className="referral-page-btn"
                        onClick={() => handlePageChange(currentPage - 1)}
                        disabled={currentPage <= 1}
                      >
                        <ChevronLeft size={16} />
                        <span>Prev</span>
                      </button>
                      {getPageNumbers().map((page) =>
                        typeof page === "number" ? (
                          <button
                            key={page}
                            type="button"
                            className={`referral-page-btn${page === currentPage ? " active" : ""}`}
                            onClick={() => handlePageChange(page)}
                            aria-current={page === currentPage ? "page" : undefined}
                          >
                            {page}
                          </button>
                        ) : (
                          <span key={page} className="referral-page-ellipsis">…</span>
                        )
                      )}
                      <button
                        type="button"
                        className="referral-page-btn"
                        onClick={() => handlePageChange(currentPage + 1)}
                        disabled={currentPage >= totalPages}
                      >
                        <span>Next</span>
                        <ChevronRight size={16} />
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Footer */}
        <Footer />
      </main>
    </div>
  );
};

export default DownloadTaxReturns;