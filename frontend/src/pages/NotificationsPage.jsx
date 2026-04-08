import React, { useState, useEffect } from 'react';
import { notificationsAPI } from '../api/apiClient';
import { Mail } from 'lucide-react';

function NotificationsPage() {
  const [notifications, setNotifications] = useState([]);
  const [stats, setStats] = useState({});
  const [statusFilter, setStatusFilter] = useState(null);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(0);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    loadNotifications();
    const interval = setInterval(loadNotifications, 15000); // Refresh every 15s
    return () => clearInterval(interval);
  }, [statusFilter, page]);

  const loadNotifications = async () => {
    try {
      setLoading(true);
      const res = await notificationsAPI.getAll(statusFilter, page, 20);
      setNotifications(res.data.notifications);
      setStats(res.data.stats);
      setTotalPages(res.data.pagination.pages);
    } catch (error) {
      console.error('Load error:', error);
    } finally {
      setLoading(false);
    }
  };

  const getStatusBadge = (status) => {
    const badges = {
      'SENT': 'badge-success',
      'FAILED': 'badge-danger',
      'RETRYING': 'badge-warning',
      'PENDING': 'badge-info',
      'DEAD_LETTER': 'badge-danger'
    };
    return badges[status] || 'badge-info';
  };

  const getDiscrepancyLabel = (type) => {
    const labels = {
      'COD_SHORT_REMITTANCE': 'COD Short Remittance',
      'WEIGHT_DISPUTE': 'Weight Dispute',
      'PHANTOM_RTO_CHARGE': 'Phantom RTO Charge',
      'OVERDUE_REMITTANCE': 'Overdue Remittance',
      'DUPLICATE_SETTLEMENT': 'Duplicate Settlement'
    };
    return labels[type] || type;
  };

  const formatDate = (dateString) => {
    if (!dateString) return 'N/A';
    return new Date(dateString).toLocaleString();
  };

  return (
    <div>
      <h2>Notification Delivery Log</h2>

      <div className="card">
        <h3 className="card-title">Summary Statistics</h3>
        <div className="stats-grid">
          <div className="stat-card">
            <h3>Total</h3>
            <div className="value">{(stats.SENT || 0) + (stats.FAILED || 0) + (stats.RETRYING || 0) + (stats.PENDING || 0) + (stats.DEAD_LETTER || 0)}</div>
          </div>
          <div className="stat-card">
            <h3>Successfully Sent</h3>
            <div className="value" style={{ color: '#48bb78' }}>{stats.SENT || 0}</div>
          </div>
          <div className="stat-card">
            <h3>Failed</h3>
            <div className="value" style={{ color: '#f56565' }}>{stats.FAILED || 0}</div>
          </div>
          <div className="stat-card">
            <h3>Retrying</h3>
            <div className="value" style={{ color: '#ed8936' }}>{stats.RETRYING || 0}</div>
          </div>
          <div className="stat-card">
            <h3>Pending</h3>
            <div className="value" style={{ color: '#4299e1' }}>{stats.PENDING || 0}</div>
          </div>
          <div className="stat-card">
            <h3>Dead Letter</h3>
            <div className="value" style={{ color: '#f56565' }}>{stats.DEAD_LETTER || 0}</div>
          </div>
        </div>
      </div>

      <div style={{ marginBottom: '1rem', display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
        <button
          className={`btn ${!statusFilter ? 'btn-primary' : 'btn-secondary'}`}
          onClick={() => { setStatusFilter(null); setPage(1); }}
        >
          All
        </button>
        <button
          className={`btn ${statusFilter === 'SENT' ? 'btn-primary' : 'btn-secondary'}`}
          onClick={() => { setStatusFilter('SENT'); setPage(1); }}
        >
          Sent
        </button>
        <button
          className={`btn ${statusFilter === 'RETRYING' ? 'btn-primary' : 'btn-secondary'}`}
          onClick={() => { setStatusFilter('RETRYING'); setPage(1); }}
        >
          Retrying
        </button>
        <button
          className={`btn ${statusFilter === 'FAILED' ? 'btn-primary' : 'btn-secondary'}`}
          onClick={() => { setStatusFilter('FAILED'); setPage(1); }}
        >
          Failed
        </button>
        <button
          className={`btn ${statusFilter === 'DEAD_LETTER' ? 'btn-primary' : 'btn-secondary'}`}
          onClick={() => { setStatusFilter('DEAD_LETTER'); setPage(1); }}
        >
          Dead Letter
        </button>
      </div>

      {loading ? (
        <div className="loading">Loading...</div>
      ) : notifications.length === 0 ? (
        <div className="card">
          <p>No notifications found. Run reconciliation to generate discrepancy alerts.</p>
        </div>
      ) : (
        <>
          <div className="table-responsive">
            <table>
              <thead>
                <tr>
                  <th>AWB</th>
                  <th>Merchant</th>
                  <th>Discrepancy Type</th>
                  <th>Status</th>
                  <th>Attempts</th>
                  <th>Sent At</th>
                </tr>
              </thead>
              <tbody>
                {notifications.map((notification) => (
                  <tr key={notification._id} style={{ opacity: notification.status === 'DEAD_LETTER' ? 0.7 : 1 }}>
                    <td><code style={{ fontSize: '0.85rem' }}>{notification.awbNumber}</code></td>
                    <td><code style={{ fontSize: '0.85rem' }}>{notification.merchantId.slice(0, 12)}</code></td>
                    <td>{getDiscrepancyLabel(notification.discrepancyType)}</td>
                    <td><span className={`badge ${getStatusBadge(notification.status)}`}>{notification.status}</span></td>
                    <td>{notification.deliveryAttempts}</td>
                    <td style={{ fontSize: '0.9rem' }}>{formatDate(notification.sentAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div style={{ marginTop: '1rem', textAlign: 'center' }}>
            <button
              className="btn btn-secondary"
              onClick={() => setPage(Math.max(1, page - 1))}
              disabled={page === 1}
            >
              ← Prev
            </button>
            <span style={{ margin: '0 1rem' }}>Page {page} of {totalPages}</span>
            <button
              className="btn btn-secondary"
              onClick={() => setPage(Math.min(totalPages, page + 1))}
              disabled={page === totalPages}
            >
              Next →
            </button>
          </div>
        </>
      )}

      <div className="card" style={{ marginTop: '2rem' }}>
        <h3 className="card-title">Notification System</h3>
        <p><strong>Architecture:</strong></p>
        <ul style={{ paddingLeft: '1.5rem', lineHeight: '2' }}>
          <li>Reconciliation publishes discrepancy events to Bull queue</li>
          <li>Separate worker listens to queue and processes notifications</li>
          <li>Notifications sent to webhook.site (or custom API endpoint)</li>
          <li>Exponential backoff retry for failed deliveries</li>
          <li>Dead-letter queue for permanently failed notifications</li>
        </ul>
      </div>
    </div>
  );
}

export default NotificationsPage;
