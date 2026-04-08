import React, { useState, useEffect } from 'react';
import { settlementsAPI, jobsAPI, notificationsAPI } from '../api/apiClient';
import { TrendingUp, AlertCircle, CheckCircle, Clock, BarChart3 } from 'lucide-react';
import { getTotalDiscrepancyValue } from '../utils/discrepancyHelpers';

function Dashboard() {
  const [stats, setStats] = useState({
    totalSettlements: 0,
    discrepancies: 0,
    matched: 0,
    pending: 0,
    totalDiscrepancyValue: 0,
    courierStats: {},
    notificationStats: { sent: 0, failed: 0, total: 0 },
    lastJob: null
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    loadDashboardData();
    const interval = setInterval(loadDashboardData, 30000);
    return () => clearInterval(interval);
  }, []);

  const loadDashboardData = async () => {
    try {
      setLoading(true);
      setError(null);

      const [settleResponse, jobResponse, notifResponse] = await Promise.all([
        settlementsAPI.getAll(null, 1, 1000),
        jobsAPI.getAll(1, 1),
        notificationsAPI.getSummary()
      ]);

      const settlements = settleResponse.data.settlements;
      const jobs = jobResponse.data;
      const notifs = notifResponse.data;

      // Calculate courier statistics
      const courierStats = {};
      settlements.forEach(settlement => {
        if (settlement.status === 'DISCREPANCY') {
          // Group by AWB pattern to estimate courier
          const courier = settlement.awbNumber?.split('-')[0] || 'unknown';
          courierStats[courier] = (courierStats[courier] || 0) + 1;
        }
      });

      // Calculate total discrepancy value
      const totalValue = getTotalDiscrepancyValue(settlements);

      setStats({
        totalSettlements: settleResponse.data.pagination.total,
        discrepancies: settlements.filter(s => s.status === 'DISCREPANCY').length,
        matched: settlements.filter(s => s.status === 'MATCHED').length,
        pending: settlements.filter(s => s.status === 'PENDING_REVIEW').length,
        totalDiscrepancyValue: totalValue,
        courierStats: courierStats,
        notificationStats: notifs,
        lastJob: jobs.jobs.length > 0 ? jobs.jobs[0] : null
      });
    } catch (err) {
      console.error('Dashboard load error:', err);
      setError('Failed to load dashboard data');
    } finally {
      setLoading(false);
    }
  };

  if (loading) return <div className="loading">Loading dashboard...</div>;

  const maxDisputes = Math.max(...Object.values(stats.courierStats), 1);

  return (
    <div>
      <h2>Dashboard</h2>

      {error && <div className="error">{error}</div>}

      <div className="stats-grid">
        <div className="stat-card">
          <h3>Total Settlements</h3>
          <div className="value">{stats.totalSettlements}</div>
        </div>

        <div className="stat-card">
          <h3>Discrepancies Found</h3>
          <div className="value" style={{ color: '#f56565' }}>
            {stats.discrepancies}
          </div>
        </div>

        <div className="stat-card">
          <h3>Matched Records</h3>
          <div className="value" style={{ color: '#48bb78' }}>
            {stats.matched}
          </div>
        </div>

        <div className="stat-card">
          <h3>Pending Review</h3>
          <div className="value" style={{ color: '#ed8936' }}>
            {stats.pending}
          </div>
        </div>

        <div className="stat-card" style={{ gridColumn: 'span 2', background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)', color: 'white' }}>
          <h3 style={{ color: 'rgba(255,255,255,0.9)' }}>💰 Total Discrepancy Value</h3>
          <div className="value" style={{ color: 'white', fontSize: '2.2rem' }}>
            ₹{stats.totalDiscrepancyValue.toLocaleString('en-IN')}
          </div>
          <p style={{ fontSize: '0.85rem', color: 'rgba(255,255,255,0.8)', marginTop: '0.5rem' }}>
            Estimated financial impact across all open records
          </p>
        </div>
      </div>

      {/* Courier Breakdown Chart */}
      {Object.keys(stats.courierStats).length > 0 && (
        <div className="card">
          <h3 className="card-title" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <BarChart3 size={20} />
            Courier-Level Dispute Breakdown
          </h3>
          <div style={{ marginTop: '1rem' }}>
            {Object.entries(stats.courierStats)
              .sort((a, b) => b[1] - a[1])
              .map(([courier, count]) => (
                <div key={courier} style={{ marginBottom: '1rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
                    <span style={{ fontWeight: '500' }}>{courier || 'Unknown'}</span>
                    <span style={{ fontWeight: 'bold', color: '#f56565' }}>{count} disputes</span>
                  </div>
                  <div style={{
                    width: '100%',
                    height: '24px',
                    backgroundColor: '#edf2f7',
                    borderRadius: '4px',
                    overflow: 'hidden'
                  }}>
                    <div style={{
                      width: `${(count / maxDisputes) * 100}%`,
                      height: '100%',
                      background: 'linear-gradient(90deg, #f56565, #ed8936)',
                      transition: 'width 0.3s ease'
                    }} />
                  </div>
                </div>
              ))}
          </div>
        </div>
      )}

      <div className="card">
        <h3 className="card-title">Last Reconciliation Job</h3>
        {stats.lastJob ? (
          <div>
            <p><strong>Job ID:</strong> {stats.lastJob.jobId}</p>
            <p><strong>Status:</strong> <span className={`badge badge-${stats.lastJob.status === 'COMPLETED' ? 'success' : stats.lastJob.status === 'FAILED' ? 'danger' : 'info'}`}>{stats.lastJob.status}</span></p>
            <p><strong>Processed:</strong> {stats.lastJob.recordsProcessed} records</p>
            <p><strong>Discrepancies:</strong> {stats.lastJob.discrepanciesFound}</p>
            <p><strong>Matched:</strong> {stats.lastJob.matchedCount}</p>
            <p><strong>Run Time:</strong> {new Date(stats.lastJob.createdAt).toLocaleString()}</p>
          </div>
        ) : (
          <p>No jobs executed yet. Upload settlements and trigger reconciliation.</p>
        )}
      </div>

      <div className="card">
        <h3 className="card-title">Quick Start</h3>
        <ol style={{ paddingLeft: '1.5rem', lineHeight: '2' }}>
          <li>Go to "Upload Settlements" to upload a CSV/JSON file</li>
          <li>Navigate to "Jobs" and click "Run Reconciliation"</li>
          <li>View detected discrepancies in "Settlements"</li>
          <li>Check "Notifications" to see delivery status</li>
        </ol>
      </div>
    </div>
  );
}

export default Dashboard;
