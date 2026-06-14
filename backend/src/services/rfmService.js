const moment = require('moment');
const { db } = require('../database/init');

function calculateRFM(customerId) {
  const customer = db.prepare('SELECT * FROM customers WHERE id = ?').get(customerId);
  if (!customer) return null;

  const transactions = db.prepare(
    "SELECT * FROM transactions WHERE customer_id = ? AND status = 'completed' ORDER BY purchase_date DESC"
  ).all(customerId);

  const now = moment();
  
  let recency = 365;
  let frequency = 0;
  let monetary = 0;

  if (transactions.length > 0) {
    const lastPurchase = moment(transactions[0].purchase_date);
    recency = now.diff(lastPurchase, 'days');
    
    frequency = transactions.length;
    
    monetary = transactions.reduce((sum, t) => sum + t.total_amount, 0);
  }

  const rScore = calculateRecencyScore(recency);
  const fScore = calculateFrequencyScore(frequency);
  const mScore = calculateMonetaryScore(monetary);
  
  const totalScore = rScore * 0.3 + fScore * 0.3 + mScore * 0.4;

  const rfmId = db.prepare(`
    INSERT INTO rfm_scores (customer_id, recency, frequency, monetary, r_score, f_score, m_score, total_score)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(customerId, recency, frequency, monetary, rScore, fScore, mScore, Math.round(totalScore));

  const loyaltyLevel = calculateLoyaltyLevel(totalScore);
  const churnRisk = calculateChurnRisk(recency, frequency, totalScore);
  const lifecycleStage = calculateLifecycleStage(customer, transactions);
  const customerValue = Math.round(monetary * (1 + totalScore / 100) * 100) / 100;

  db.prepare(`
    UPDATE customers SET 
      total_spent = ?, order_count = ?, last_purchase_date = ?, first_purchase_date = ?,
      rfm_score = ?, customer_value = ?, loyalty_level = ?, churn_risk = ?, lifecycle_stage = ?,
      updated_at = datetime('now')
    WHERE id = ?
  `).run(
    monetary, frequency, 
    transactions.length > 0 ? transactions[transactions.length - 1].purchase_date : null,
    transactions.length > 0 ? transactions[0].purchase_date : null,
    Math.round(totalScore), customerValue, loyaltyLevel, churnRisk, lifecycleStage, customerId
  );

  return {
    recency,
    frequency,
    monetary,
    rScore,
    fScore,
    mScore,
    totalScore: Math.round(totalScore),
    loyaltyLevel,
    churnRisk,
    lifecycleStage,
    customerValue
  };
}

function calculateRecencyScore(recencyDays) {
  if (recencyDays <= 7) return 100;
  if (recencyDays <= 30) return 80;
  if (recencyDays <= 90) return 60;
  if (recencyDays <= 180) return 40;
  if (recencyDays <= 365) return 20;
  return 10;
}

function calculateFrequencyScore(frequency) {
  if (frequency >= 20) return 100;
  if (frequency >= 10) return 80;
  if (frequency >= 5) return 60;
  if (frequency >= 3) return 40;
  if (frequency >= 1) return 20;
  return 10;
}

function calculateMonetaryScore(monetary) {
  if (monetary >= 50000) return 100;
  if (monetary >= 20000) return 80;
  if (monetary >= 10000) return 60;
  if (monetary >= 5000) return 40;
  if (monetary >= 1000) return 20;
  return 10;
}

function calculateLoyaltyLevel(totalScore) {
  if (totalScore >= 85) return 'platinum';
  if (totalScore >= 70) return 'gold';
  if (totalScore >= 55) return 'silver';
  if (totalScore >= 40) return 'bronze';
  return 'new';
}

function calculateChurnRisk(recencyDays, frequency, totalScore) {
  let risk = 0;
  
  if (recencyDays > 180) risk += 40;
  else if (recencyDays > 90) risk += 25;
  else if (recencyDays > 60) risk += 15;
  else if (recencyDays > 30) risk += 10;
  else risk += 5;
  
  if (frequency === 0) risk += 30;
  else if (frequency === 1) risk += 20;
  else if (frequency < 3) risk += 10;
  else if (frequency < 5) risk += 5;
  
  if (totalScore < 30) risk += 20;
  else if (totalScore < 50) risk += 10;
  else if (totalScore < 70) risk += 5;
  
  return Math.min(risk, 100);
}

function calculateLifecycleStage(customer, transactions) {
  const now = moment();
  const firstPurchase = transactions.length > 0 ? moment(transactions[transactions.length - 1].purchase_date) : null;
  
  if (transactions.length === 0) {
    return 'acquisition';
  }
  
  if (transactions.length === 1) {
    const daysSinceFirst = now.diff(firstPurchase, 'days');
    if (daysSinceFirst <= 30) return 'new';
    return 'acquisition';
  }
  
  const avgOrderValue = transactions.reduce((sum, t) => sum + t.total_amount, 0) / transactions.length;
  const lastPurchase = moment(transactions[0].purchase_date);
  const daysSinceLast = now.diff(lastPurchase, 'days');
  
  if (daysSinceLast > 365) {
    return 'churned';
  }
  
  if (daysSinceLast > 180) {
    return 'at_risk';
  }
  
  if (transactions.length >= 5 && avgOrderValue > 5000) {
    return 'loyal';
  }
  
  if (transactions.length >= 3) {
    return 'growth';
  }
  
  return 'active';
}

function calculateAllCustomersRFM() {
  const customers = db.prepare('SELECT id FROM customers').all();
  
  const results = [];
  for (const cust of customers) {
    const rfm = calculateRFM(cust.id);
    if (rfm) {
      results.push({ customerId: cust.id, ...rfm });
    }
  }
  
  console.log(`Calculated RFM for ${results.length} customers`);
  return results;
}

function getRFMStats() {
  const stats = db.prepare(`
    SELECT 
      COUNT(*) as total_customers,
      AVG(rfm_score) as avg_rfm_score,
      AVG(customer_value) as avg_customer_value,
      AVG(churn_risk) as avg_churn_risk
    FROM customers
  `).get();

  const loyaltyDistribution = db.prepare(`
    SELECT loyalty_level, COUNT(*) as count
    FROM customers
    GROUP BY loyalty_level
    ORDER BY count DESC
  `).all();

  const lifecycleDistribution = db.prepare(`
    SELECT lifecycle_stage, COUNT(*) as count
    FROM customers
    GROUP BY lifecycle_stage
    ORDER BY count DESC
  `).all();

  return {
    summary: stats,
    loyaltyDistribution,
    lifecycleDistribution
  };
}

function getHighValueCustomers(limit = 20) {
  return db.prepare(`
    SELECT id, unified_id, name, email, phone, region, industry, company,
           total_spent, order_count, rfm_score, customer_value, loyalty_level,
           churn_risk, lifecycle_stage, last_purchase_date
    FROM customers
    ORDER BY customer_value DESC
    LIMIT ?
  `).all(limit);
}

function getChurnRiskCustomers(threshold = 60) {
  return db.prepare(`
    SELECT id, unified_id, name, email, phone, region, industry,
           total_spent, order_count, rfm_score, customer_value, churn_risk,
           lifecycle_stage, last_purchase_date
    FROM customers
    WHERE churn_risk >= ?
    ORDER BY churn_risk DESC
  `).all(threshold);
}

module.exports = {
  calculateRFM,
  calculateAllCustomersRFM,
  getRFMStats,
  getHighValueCustomers,
  getChurnRiskCustomers,
  calculateRecencyScore,
  calculateFrequencyScore,
  calculateMonetaryScore,
  calculateLoyaltyLevel,
  calculateChurnRisk,
  calculateLifecycleStage
};
