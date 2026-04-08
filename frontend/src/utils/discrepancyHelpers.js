// Helper function to calculate discrepancy value
export const getDiscrepancyValue = (settlement, discrepancyType) => {
  const details = settlement.discrepancyDetails || {};

  switch(discrepancyType) {
    case 'COD_SHORT_REMITTANCE':
      if (details.codShortRemittance) {
        return details.codShortRemittance.variance || 0;
      }
      return 0;

    case 'WEIGHT_DISPUTE':
      // Estimate cost: ₹50 per extra kg
      if (details.weightDispute) {
        return (details.weightDispute.variance || 0) * 50;
      }
      return 0;

    case 'PHANTOM_RTO_CHARGE':
      if (details.phantomRtoCharge) {
        return details.phantomRtoCharge.rtoCharge || 0;
      }
      return 0;

    case 'OVERDUE_REMITTANCE':
      // Estimate loss: 1% per day
      if (details.overdueRemittance) {
        const daysOverdue = details.overdueRemittance.daysOverdue || 0;
        return daysOverdue * 100; // ₹100 per day estimated loss
      }
      return 0;

    default:
      return 0;
  }
};

// Calculate total discrepancy value
export const getTotalDiscrepancyValue = (settlements) => {
  return settlements.reduce((total, settlement) => {
    if (settlement.status === 'DISCREPANCY' && settlement.discrepancies) {
      const settlementTotal = settlement.discrepancies.reduce((sum, disc) => {
        return sum + getDiscrepancyValue(settlement, disc);
      }, 0);
      return total + settlementTotal;
    }
    return total;
  }, 0);
};

// Get courier statistics
export const getCourierStats = (settlements) => {
  const stats = {};

  settlements.forEach(settlement => {
    // We need to fetch order data to get courier info
    // This will be handled in the component via API call
  });

  return stats;
};
