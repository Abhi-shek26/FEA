import React, { useState, useEffect } from 'react';
import { settlementsAPI } from '../api/apiClient';
import { ChevronDown, Download } from 'lucide-react';
import { exportSettlementsToCSV } from '../utils/csvExporter';

function SettlementsPage() {
  const [settlements, setSettlements] = useState([]);
  const [statusFilter, setStatusFilter] = useState(null);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(0);
  const [loading, setLoading] = useState(false);
  const [expandedId, setExpandedId] = useState(null);

  useEffect(() => {
    loadSettlements();
  }, [statusFilter, page]);

  const loadSettlements = async () => {
    try {
      setLoading(true);
      const res = await settlementsAPI.getAll(statusFilter, page, 20);
      setSettlements(res.data.settlements);
      setTotalPages(res.data.pagination.pages);
    } catch (error) {
      console.error('Load error:', error);
    } finally {
      setLoading(false);
    }
  };

  const getStatusBadge = (status) => {
    const badges = {
      'MATCHED': 'badge-success',
      'DISCREPANCY': 'badge-danger',
      'PENDING_REVIEW': 'badge-info'
    };
    return badges[status] || 'badge-info';
  };

  const getDiscrepancyLabel = (type) => {
    const labels = {
      'COD_SHORT_REMITTANCE': '₹ Short COD',
      'WEIGHT_DISPUTE': '⚖ Weight Issue',
      'PHANTOM_RTO_CHARGE': '📦 Phantom RTO',
      'OVERDUE_REMITTANCE': '⏱ Overdue',
      'DUPLICATE_SETTLEMENT': '📋 Duplicate'
    };
    return labels[type] || type;
  };

  const handleExportCSV = async () => {
    try {
      // Fetch all filtered settlements for export
      const res = await settlementsAPI.getAll(statusFilter, 1, 10000);
      const allSettlements = res.data.settlements;
      exportSettlementsToCSV(
        allSettlements,
        `settlements_${statusFilter || 'all'}_${new Date().toISOString().split('T')[0]}.csv`
      );
    } catch (error) {
      console.error('Export error:', error);
      alert('Failed to export settlements');
    }
  };

  return (
    <div>
      <h2>Settlements</h2>

      <div style={{ marginBottom: '1rem', display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
          <button
            className={`btn ${!statusFilter ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => { setStatusFilter(null); setPage(1); }}
          >
            All
          </button>
          <button
            className={`btn ${statusFilter === 'MATCHED' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => { setStatusFilter('MATCHED'); setPage(1); }}
          >
            Matched
          </button>
          <button
            className={`btn ${statusFilter === 'DISCREPANCY' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => { setStatusFilter('DISCREPANCY'); setPage(1); }}
          >
            Discrepancies
          </button>
          <button
            className={`btn ${statusFilter === 'PENDING_REVIEW' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => { setStatusFilter('PENDING_REVIEW'); setPage(1); }}
          >
            Pending
          </button>
        </div>
        <button
          className="btn btn-secondary"
          onClick={handleExportCSV}
          style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}
        >
          <Download size={16} />
          Export to CSV
        </button>
      </div>

      {loading ? (
        <div className="loading">Loading...</div>
      ) : settlements.length === 0 ? (
        <div className="card">
          <p>No settlements found. Upload a batch first.</p>
        </div>
      ) : (
        <>
          <div className="table-responsive">
            <table>
              <thead>
                <tr>
                  <th>AWB</th>
                  <th>Batch ID</th>
                  <th>COD Amount</th>
                  <th>Status</th>
                  <th>Details</th>
                </tr>
              </thead>
              <tbody>
                {settlements.map((settlement) => (
                  <React.Fragment key={settlement._id}>
                    <tr>
                      <td><code style={{ backgroundColor: '#f7fafc', padding: '0.25rem 0.5rem' }}>{settlement.awbNumber}</code></td>
                      <td><code style={{ backgroundColor: '#f7fafc', padding: '0.25rem 0.5rem' }}>{settlement.batchId.slice(0, 8)}</code></td>
                      <td>₹{settlement.settledCodAmount}</td>
                      <td>
                        <span className={`badge ${getStatusBadge(settlement.status)}`}>
                          {settlement.status}
                        </span>
                      </td>
                      <td>
                        <button
                          className="btn btn-secondary btn-small"
                          onClick={() => setExpandedId(expandedId === settlement._id ? null : settlement._id)}
                        >
                          <ChevronDown size={16} style={{ display: 'inline' }} />
                        </button>
                      </td>
                    </tr>
                    {expandedId === settlement._id && (
                      <tr style={{ backgroundColor: '#f7fafc' }}>
                        <td colSpan="5">
                          <details open>
                            <summary style={{ cursor: 'pointer', fontWeight: '500' }}>Discrepancies & Details</summary>
                            <div style={{ marginTop: '1rem', paddingLeft: '1rem' }}>
                              {settlement.discrepancies && settlement.discrepancies.length > 0 ? (
                                <>
                                  <p><strong>Issues Found:</strong></p>
                                  <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '1rem' }}>
                                    {settlement.discrepancies.map((disc, idx) => (
                                      <span key={idx} className="badge badge-danger">
                                        {getDiscrepancyLabel(disc)}
                                      </span>
                                    ))}
                                  </div>
                                </>
                              ) : (
                                <p style={{ color: '#666', marginBottom: '1rem' }}>No discrepancies</p>
                              )}

                              {settlement.discrepancyDetails && (
                                <div style={{ fontSize: '0.9rem', color: '#666' }}>
                                  <p><strong>Settlement Details:</strong></p>
                                  <p>Charged Weight: {settlement.chargedWeight} kg</p>
                                  <p>Forward Charge: ₹{settlement.forwardCharge}</p>
                                  <p>RTO Charge: ₹{settlement.rtoCharge}</p>
                                  <p>COD Handling Fee: ₹{settlement.codHandlingFee}</p>
                                </div>
                              )}
                            </div>
                          </details>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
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
    </div>
  );
}

export default SettlementsPage;
