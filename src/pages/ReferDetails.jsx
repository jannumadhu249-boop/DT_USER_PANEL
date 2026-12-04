import { useState, useEffect } from "react";
import Sidebar from "../Components/Sidebar";
import Header from "../Components/Header";
import Footer from "../Components/Footer";
import { Users, Gift, Wallet, CircleCheckBig, Loader2, ChevronLeft, ChevronRight } from "lucide-react";
import { useNavigate } from "react-router-dom";
import "../styles/Dashboard.css";
import "../styles/ReferDetails.css";
import { URLS } from "../url";

// Helper to get token
const getAuthToken = () => {
  const token = localStorage.getItem('token') || sessionStorage.getItem('token');
  if (!token) {
    throw new Error('Authentication token not found. Please log in.');
  }
  return token;
};


const EMPTY_SUMMARY = { total: 0, paid: 0, available_referral_bonus: 0, available_referral_credit: 0 };

const ReferDetails = () => {
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const navigate = useNavigate();

  const [referrals, setReferrals] = useState([]);
  const [summary, setSummary] = useState(EMPTY_SUMMARY);
  const [pagination, setPagination] = useState({ currentPage: 1, limit: 10, totalRecords: 0, totalPages: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const handleReferFriend = () => {
    navigate("/referrals/refer-friend");
  };

  const fetchReferrals = async (page = 1, limit = 10, search = null) => {
    setLoading(true);
    setError('');
    try {
      const token = getAuthToken();
      const url = `${URLS.GetReferrals}?page=${page}&limit=${limit}${search ? `&search=${encodeURIComponent(search)}` : ''}`;
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        }
      });

      if (response.status === 401) {
        setError('Session expired. Please log in again.');
        return;
      }

      const result = await response.json();
      if (result.success) {
        setReferrals(result.data || []);
        setSummary(result.summary || EMPTY_SUMMARY);
        setPagination(result.pagination || { currentPage: 1, limit: 10, totalRecords: 0, totalPages: 0 });
      } else {
        setError(result.message || 'Failed to fetch referrals.');
      }
    } catch (err) {
      if (err.message === 'Authentication token not found. Please log in.') {
        setError('Please log in to view referrals.');
      } else {
        setError(err.message || 'Network error occurred.');
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchReferrals();
  }, []);

  // Helper to safely get year name from object or string
  const getYearName = (year) => {
    if (!year) return '—';
    if (typeof year === 'string') return year;
    if (typeof year === 'object' && year.name) return year.name;
    return '—';
  };

  const getStatus = (status) => {
    if (!status) return '—';
    if (typeof status === 'string') return status;
    if (typeof status === 'object' && status.name) return status.name;
    return '—';
  };

  // Summary amounts can arrive as numbers or numeric strings
  const formatAmount = (value) => `$${Number(value ?? 0).toFixed(2)}`;

  // Calculate total using Referral Bonus + Referral Credit
  const totalReferralAmount =
    Number(summary.available_referral_bonus ?? 0) +
    Number(summary.available_referral_credit ?? 0)-
    Number(summary.paid ?? 0);

  // Pagination values come from the API response; keep safe fallbacks for missing fields
  const currentPage = pagination.currentPage || 1;
  const limit = pagination.limit || 10;
  const totalRecords = pagination.totalRecords || (currentPage - 1) * limit + referrals.length;
  const totalPages = pagination.totalPages || (totalRecords > 0 ? Math.ceil(totalRecords / limit) : 0);
  const startRecord = totalRecords === 0 ? 0 : (currentPage - 1) * limit + 1;
  const endRecord = Math.min(currentPage * limit, totalRecords);

  const handlePageChange = (page) => {
    if (loading) return;
    if (page < 1 || page > totalPages || page === currentPage) return;
    fetchReferrals(page, limit);
  };

  // Build the page button list, collapsing long ranges with ellipses
  const getPageNumbers = () => {
    if (totalPages <= 7) {
      return Array.from({ length: totalPages }, (_, i) => i + 1);
    }
    const pages = [1];
    if (currentPage > 3) pages.push('start-ellipsis');
    for (let p = Math.max(2, currentPage - 1); p <= Math.min(totalPages - 1, currentPage + 1); p++) {
      pages.push(p);
    }
    if (currentPage < totalPages - 2) pages.push('end-ellipsis');
    pages.push(totalPages);
    return pages;
  };

  // Sidebar responsiveness
  useEffect(() => {
    const handleResize = () => {
      setSidebarOpen(window.innerWidth > 768);
    };
    handleResize();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  return (
    <div className="dashboard-container">
      <Sidebar sidebarOpen={sidebarOpen} setSidebarOpen={setSidebarOpen} />
      {sidebarOpen && <div className="sidebar-overlay" onClick={() => setSidebarOpen(false)} />}

      <main className="main-content">
        <Header sidebarOpen={sidebarOpen} setSidebarOpen={setSidebarOpen} />

        <div className="breadcrumb">
          <a href="/dashboard">Home</a>
          <span className="breadcrumb-separator">›</span>
          <span className="breadcrumb-current">Referrals Details</span>
        </div>

        {/* Summary Cards */}
        <div className="rd-stats">
          <div className="rd-stat">
            <div className="rd-stat-top">
              <span className="rd-stat-label">Total</span>
              <span className="rd-stat-icon">
                <Users size={18} />
              </span>
            </div>
            {/* <div className="rd-stat-value">{formatAmount(summary.total)}</div> */}
            <div className="rd-stat-value">{formatAmount(totalReferralAmount)} </div>
          </div>
          <div className="rd-stat rd-stat--green">
            <div className="rd-stat-top">
              <span className="rd-stat-label">Paid</span>
              <span className="rd-stat-icon">
                <CircleCheckBig size={18} />
              </span>
            </div>
            <div className="rd-stat-value">{formatAmount(summary.paid)}</div>
          </div>
          <div className="rd-stat rd-stat--amber">
            <div className="rd-stat-top">
              <span className="rd-stat-label">Referral Bonus</span>
              <span className="rd-stat-icon">
                <Gift size={18} />
              </span>
            </div>
            <div className="rd-stat-value">{formatAmount(summary.available_referral_bonus)}</div>
          </div>
          <div className="rd-stat rd-stat--violet">
            <div className="rd-stat-top">
              <span className="rd-stat-label">Referral Credit</span>
              <span className="rd-stat-icon">
                <Wallet size={18} />
              </span>
            </div>
            <div className="rd-stat-value">{formatAmount(summary.available_referral_credit)}</div>
          </div>
        </div>

        {/* Content */}
        <div className="form-container">
          <div className="form-card">
            <div className="referral-header-section">
              <h3 className="form-title">Referrals Details</h3>
              <button className="btn-refer-friend-action" onClick={handleReferFriend}>
                <Users size={18} />
                Refer Your Friend
              </button>
            </div>

            {/* Table */}
            <div className="table-card" style={{ marginTop: '2rem' }}>
              <div className="table-container">
                {loading ? (
                  <div style={{ textAlign: 'center', padding: '2rem' }}>
                    <Loader2 size={24} className="animate-spin" style={{ animation: 'spin 1s linear infinite' }} />
                    <p>Loading referrals...</p>
                  </div>
                ) : error ? (
                  <div style={{ color: '#dc3545', padding: '1rem', textAlign: 'center' }}>{error}</div>
                ) : (
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>S.NO</th>
                        <th>NAME</th>
                        <th>E-MAIL</th>
                        <th>YEAR</th>
                        <th>STATUS</th>
                        <th>AMOUNT</th>
                        <th>DATE</th>
                      </tr>
                    </thead>
                    <tbody>
                      {referrals.length > 0 ? (
                        referrals.map((ref, index) => (
                          <tr key={ref.friend_id || ref._id || index}>
                            <td>{(currentPage - 1) * limit + index + 1}</td>
                            <td>{ref.friend_name || '—'}</td>
                            <td>{ref.friend_email || '—'}</td>
                            <td>{ref.year}</td>
                            <td>
                              <span style={{
                                color: getStatus(ref.status) === 'Registered' ? '#28a745' : '#856404',
                                fontWeight: getStatus(ref.status) === 'Registered' ? 'bold' : 'normal'
                              }}>
                                {getStatus(ref.status)}
                              </span>
                            </td>
                            <td>${(ref.amount || 0).toFixed(2)}</td>
                            <td>{ref.createdAt ? new Date(ref.createdAt).toLocaleDateString() : '—'}</td>
                          </tr>
                        ))
                      ) : (
                        <tr className="no-data">
                          <td colSpan="7" style={{ textAlign: 'left', padding: '2rem' }}>
                            No records found
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                )}
              </div>

              {/* Pagination Controls */}
              {!loading && !error && totalRecords > 0 && (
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
                        typeof page === 'number' ? (
                          <button
                            key={page}
                            type="button"
                            className={`referral-page-btn${page === currentPage ? ' active' : ''}`}
                            onClick={() => handlePageChange(page)}
                            aria-current={page === currentPage ? 'page' : undefined}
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

        <Footer />
      </main>
    </div>
  );
};

export default ReferDetails;