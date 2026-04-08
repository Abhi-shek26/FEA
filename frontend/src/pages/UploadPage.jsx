import React, { useState } from 'react';
import { settlementsAPI } from '../api/apiClient';
import { Upload, CheckCircle, AlertCircle } from 'lucide-react';

function UploadPage() {
  const [file, setFile] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [response, setResponse] = useState(null);
  const [error, setError] = useState(null);

  const handleFileSelect = (e) => {
    const selectedFile = e.target.files?.[0];
    if (selectedFile) {
      setFile(selectedFile);
      setError(null);
    }
  };

  const handleUpload = async (e) => {
    e.preventDefault();
    if (!file) {
      setError('Please select a file');
      return;
    }

    try {
      setUploading(true);
      setError(null);
      const res = await settlementsAPI.upload(file);
      setResponse(res.data);
      setFile(null);
    } catch (err) {
      setError(err.response?.data?.error || 'Upload failed');
      console.error('Upload error:', err);
    } finally {
      setUploading(false);
    }
  };

  return (
    <div>
      <h2>Upload Settlement Batch</h2>

      <div className="card">
        <h3 className="card-title">Upload CSV or JSON File</h3>

        <form onSubmit={handleUpload}>
          <div style={{ marginBottom: '1rem' }}>
            <label style={{ display: 'block', marginBottom: '0.5rem', fontWeight: '500' }}>
              Select File (CSV or JSON, max 1000 rows)
            </label>
            <input
              type="file"
              accept=".csv,.json"
              onChange={handleFileSelect}
              disabled={uploading}
              style={{
                display: 'block',
                width: '100%',
                padding: '0.5rem',
                border: '1px solid #cbd5e0',
                borderRadius: '4px'
              }}
            />
            {file && <span style={{ fontSize: '0.85rem', color: '#666' }}>{file.name}</span>}
          </div>

          <button
            type="submit"
            disabled={!file || uploading}
            className="btn btn-primary"
            style={{ width: '100%', padding: '0.75rem' }}
          >
            {uploading ? 'Uploading...' : 'Upload File'}
          </button>
        </form>

        {error && <div className="error" style={{ marginTop: '1rem' }}>{error}</div>}

        {response && (
          <div className="success" style={{ marginTop: '1rem' }}>
            <h4 style={{ marginBottom: '0.5rem' }}>✓ Upload Successful!</h4>
            <p>Batch ID: <code>{response.batchId}</code></p>
            <p>Records Inserted: {response.recordsInserted}</p>
            <p>Next step: Run reconciliation to detect discrepancies</p>
          </div>
        )}
      </div>

      <div className="card">
        <h3 className="card-title">Settlement CSV Format</h3>
        <p>Your CSV should include these columns:</p>
        <pre style={{
          background: '#f7fafc',
          padding: '1rem',
          borderRadius: '4px',
          overflow: 'auto'
        }}>
{`awbNumber,settledCodAmount,chargedWeight,forwardCharge,rtoCharge,codHandlingFee,settlementDate
AWB123,5000,1.5,50,0,100,2024-04-08
AWB124,4500,2.0,50,0,90,2024-04-08`}
        </pre>
      </div>

      <div className="card">
        <h3 className="card-title">Settlement JSON Format</h3>
        <p>Your JSON should be an array of settlement records:</p>
        <pre style={{
          background: '#f7fafc',
          padding: '1rem',
          borderRadius: '4px',
          overflow: 'auto'
        }}>
{`[
  {
    "awbNumber": "AWB123",
    "settledCodAmount": 5000,
    "chargedWeight": 1.5,
    "forwardCharge": 50,
    "rtoCharge": 0,
    "codHandlingFee": 100,
    "settlementDate": "2024-04-08"
  },
  ...
]`}
        </pre>
      </div>
    </div>
  );
}

export default UploadPage;
