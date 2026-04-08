import React, { useState, useEffect } from 'react';
import { jobsAPI, settlementsAPI } from '../api/apiClient';
import { Play, RefreshCw, Eye } from 'lucide-react';

function JobsPage() {
  const [jobs, setJobs] = useState([]);
  const [loading, setLoading] = useState(false);
  const [executing, setExecuting] = useState(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);
  const [showPreview, setShowPreview] = useState(false);
  const [previewData, setPreviewData] = useState([]);
  const [previewLoading, setPreviewLoading] = useState(false);

  useEffect(() => {
    loadJobs();
    const interval = setInterval(loadJobs, 10000); // Refresh every 10s
    return () => clearInterval(interval);
  }, []);

  const loadJobs = async () => {
    try {
      setLoading(true);
      const res = await jobsAPI.getAll(1, 10);
      setJobs(res.data.jobs);
    } catch (error) {
      console.error('Load error:', error);
      setError('Failed to load jobs');
    } finally {
      setLoading(false);
    }
  };

  const triggerReconciliation = async () => {
    try {
      setExecuting(true);
      setError(null);
      setSuccess(null);

      const res = await jobsAPI.reconcile();
      setSuccess(`Reconciliation completed! Found ${res.data.results.discrepanciesFound} discrepancies.`);
      setShowPreview(false);
      loadJobs();
    } catch (err) {
      console.error('Reconciliation error:', err);
      setError(err.response?.data?.error || 'Reconciliation failed');
    } finally {
      setExecuting(false);
    }
  };

  const handlePreviewClick = async () => {
    try {
      setPreviewLoading(true);
      const res = await settlementsAPI.getAll('DISCREPANCY', 1, 100);
      setPreviewData(res.data.settlements);
      setShowPreview(true);
    } catch (err) {
      console.error('Preview error:', err);
      setError('Failed to load preview data');
    } finally {
      setPreviewLoading(false);
    }
  };

  const getStatusBadge = (status) => {
    const badges = {
      'COMPLETED': 'badge-success',
      'FAILED': 'badge-danger',
      'RUNNING': 'badge-info',
      'PENDING': 'badge-warning'
    };
    return badges[status] || 'badge-info';
  };

  const formatDate = (dateString) => {
    return new Date(dateString).toLocaleString();
  };

  const getDuration = (startTime, endTime) => {
    if (!startTime || !endTime) return 'N/A';
    const ms = new Date(endTime) - new Date(startTime);
    return `${(ms / 1000).toFixed(1)}s`;
  };

  return (
    <div>
      <h2>Reconciliation Jobs</h2>

      <div className="card">
        <h3 className="card-title">Manual Trigger</h3>
        <p style={{ marginBottom: '1rem' }}>Click the button below to run reconciliation immediately:</p>
        <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap' }}>
          <button
            className="btn btn-primary"
            onClick={triggerReconciliation}
            disabled={executing}
            style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}
          >
            {executing ? (
              <>
                <RefreshCw size={18} style={{ animation: 'spin 1s linear infinite' }} />
                Running...
              </>
            ) : (
              <>
                <Play size={18} />
                Run Reconciliation Job
              </>
            )}
          </button>

          <button
            className="btn btn-secondary"
            onClick={handlePreviewClick}
            disabled={previewLoading}
            style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}
          >
            <Eye size={18} />
            {previewLoading ? 'Loading...' : 'Preview Notifications'}
          </button>
        </div>

        {error && <div className="error" style={{ marginTop: '1rem' }}>{error}</div>}
        {success && <div className="success" style={{ marginTop: '1rem' }}>{success}</div>}
      </div>

      {/* Preview Modal */}
      {showPreview && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: 'rgba(0,0,0,0.7)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 1000
        }}>
          <div style={{
            backgroundColor: 'white',
            borderRadius: '8px',
            padding: '2rem',
            maxWidth: '600px',
            maxHeight: '80vh',
            overflow: 'auto',
            boxShadow: '0 10px 40px rgba(0,0,0,0.3)'
          }}>
            <h2 style={{ marginBottom: '1rem' }}>Notification Preview</h2>
            <p style={{ color: '#666', marginBottom: '1rem' }}>
              {previewData.length > 0
                ? `Ready to send ${previewData.length} notifications for discrepancies found:`
                : 'No discrepancies to notify about'}
            </p>

            {previewData.length > 0 && (
              <div style={{
                backgroundColor: '#f7fafc',
                border: '1px solid #e2e8f0',
                borderRadius: '4px',
                padding: '1rem',
                marginBottom: '1rem',
                maxHeight: '300px',
                overflow: 'auto'
              }}>
                <pre style={{ margin: 0, fontSize: '0.85rem', whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
                  {previewData.slice(0, 5).map((s, i) => (
                    <div key={i} style={{ marginBottom: '1rem', paddingBottom: '1rem', borderBottom: '1px solid #cbd5e0' }}>
                      <strong>Notification {i + 1}:</strong><br/>
                      AWB: {s.awbNumber}<br/>
                      Discrepancies: {(s.discrepancies || []).join(', ')}<br/>
                      Status: {s.status}
                    </div>
                  ))}
                  {previewData.length > 5 && (
                    <div style={{ color: '#999', fontStyle: 'italic' }}>
                      ...and {previewData.length - 5} more
                    </div>
                  )}
                </pre>
              </div>
            )}

            <div style={{ display: 'flex', gap: '1rem', justifyContent: 'flex-end' }}>
              <button
                className="btn btn-secondary"
                onClick={() => setShowPreview(false)}
              >
                Cancel
              </button>
              <button
                className="btn btn-primary"
                onClick={() => {
                  setShowPreview(false);
                  triggerReconciliation();
                }}
                disabled={executing}
              >
                Proceed with Reconciliation
              </button>
            </div>
          </div>
        </div>
      )}

      <h3 className="card-title">Recent Jobs</h3>
      {loading ? (
        <div className="loading">Loading...</div>
      ) : jobs.length === 0 ? (
        <div className="card">
          <p>No jobs executed yet.</p>
        </div>
      ) : (
        <div className="table-responsive">
          <table>
            <thead>
              <tr>
                <th>Job ID</th>
                <th>Status</th>
                <th>Records</th>
                <th>Discrepancies</th>
                <th>Matched</th>
                <th>Duration</th>
                <th>Start Time</th>
              </tr>
            </thead>
            <tbody>
              {jobs.map((job) => (
                <tr key={job._id}>
                  <td><code style={{ fontSize: '0.85rem' }}>{job.jobId.slice(0, 8)}</code></td>
                  <td><span className={`badge ${getStatusBadge(job.status)}`}>{job.status}</span></td>
                  <td>{job.recordsProcessed}</td>
                  <td><span style={{ color: '#f56565', fontWeight: 500 }}>{job.discrepanciesFound}</span></td>
                  <td><span style={{ color: '#48bb78', fontWeight: 500 }}>{job.matchedCount}</span></td>
                  <td>{getDuration(job.startTime, job.endTime)}</td>
                  <td style={{ fontSize: '0.9rem' }}>{formatDate(job.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="card" style={{ marginTop: '2rem' }}>
        <h3 className="card-title">How It Works</h3>
        <ol style={{ paddingLeft: '1.5rem', lineHeight: '2' }}>
          <li>Upload a settlement batch (CSV or JSON)</li>
          <li>Click "Run Reconciliation Job" to process</li>
          <li>System compares settlements with orders</li>
          <li>Discrepancies are detected and published to queue</li>
          <li>Notifications are sent to merchants</li>
          <li>Check "Notifications" for delivery status</li>
        </ol>
      </div>

      <style>{`
        @keyframes spin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
      `}</style>
    </div>
  );
}

export default JobsPage;
