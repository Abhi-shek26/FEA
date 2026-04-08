// Helper function to export settlements to CSV
export const exportSettlementsToCSV = (settlements, filename = 'settlements_export.csv') => {
  if (settlements.length === 0) {
    alert('No settlements to export');
    return;
  }

  // Prepare headers
  const headers = [
    'AWB Number',
    'Batch ID',
    'Settled COD Amount',
    'Charged Weight',
    'Forward Charge',
    'RTO Charge',
    'COD Handling Fee',
    'Settlement Date',
    'Status',
    'Discrepancies',
    'Created Date'
  ];

  // Prepare rows
  const rows = settlements.map(settlement => [
    settlement.awbNumber,
    settlement.batchId,
    settlement.settledCodAmount,
    settlement.chargedWeight,
    settlement.forwardCharge,
    settlement.rtoCharge,
    settlement.codHandlingFee,
    new Date(settlement.settlementDate).toLocaleDateString(),
    settlement.status,
    (settlement.discrepancies || []).join('; '),
    new Date(settlement.createdAt).toLocaleDateString()
  ]);

  // Create CSV content
  let csvContent = headers.join(',') + '\n';
  rows.forEach(row => {
    const escapedRow = row.map(cell => {
      // Escape quotes and wrap in quotes if contains comma
      const str = String(cell || '');
      return str.includes(',') || str.includes('"') || str.includes('\n')
        ? `"${str.replace(/"/g, '""')}"`
        : str;
    });
    csvContent += escapedRow.join(',') + '\n';
  });

  // Create blob and download
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const link = document.createElement('a');
  const url = URL.createObjectURL(blob);

  link.setAttribute('href', url);
  link.setAttribute('download', filename);
  link.style.visibility = 'hidden';

  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
};
