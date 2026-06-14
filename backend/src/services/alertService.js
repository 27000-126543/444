const { v4: uuidv4 } = require('uuid');
const { db } = require('../database/init');

function checkAndTriggerAlerts() {
  console.log('Checking for alert conditions...');
  
  const customers = db.prepare('SELECT id, name, unified_id, rfm_score, loyalty_level, churn_risk, customer_value FROM customers').all();
  
  const triggeredAlerts = [];

  for (const customer of customers) {
    const valueDowngradeAlert = checkValueDowngrade(customer);
    if (valueDowngradeAlert) triggeredAlerts.push(valueDowngradeAlert);

    const complaintAlert = checkComplaintFrequency(customer);
    if (complaintAlert) triggeredAlerts.push(complaintAlert);

    const churnAlert = checkChurnRisk(customer);
    if (churnAlert) triggeredAlerts.push(churnAlert);

    const inactivityAlert = checkInactivity(customer);
    if (inactivityAlert) triggeredAlerts.push(inactivityAlert);
  }

  console.log(`Triggered ${triggeredAlerts.length} alerts`);
  return triggeredAlerts;
}

function checkValueDowngrade(customer) {
  const recentScores = db.prepare(`
    SELECT rfm_score, calculated_at 
    FROM rfm_scores 
    WHERE customer_id = ? 
    ORDER BY calculated_at DESC 
    LIMIT 2
  `).all(customer.id);

  if (recentScores.length < 2) return null;

  const currentScore = recentScores[0].rfm_score;
  const previousScore = recentScores[1].rfm_score;
  const scoreDrop = previousScore - currentScore;

  if (scoreDrop >= 20) {
    const existingAlert = db.prepare(`
      SELECT * FROM alerts 
      WHERE customer_id = ? AND alert_type = 'value_downgrade' 
      AND status IN ('pending', 'processing')
      AND DATE(created_at) >= DATE('now', '-7 days')
    `).get(customer.id);

    if (!existingAlert) {
      return createAlert({
        customerId: customer.id,
        customerName: customer.name,
        alertType: 'value_downgrade',
        severity: scoreDrop >= 40 ? 'high' : 'medium',
        title: `客户价值评分下降 ${scoreDrop} 分`,
        description: `客户【${customer.name}】的RFM评分从 ${previousScore} 降至 ${currentScore}，下降幅度 ${scoreDrop} 分，需要关注。`,
        triggerTags: ['价值降级', 'rfm下降']
      });
    }
  }

  return null;
}

function checkComplaintFrequency(customer) {
  const recentComplaints = db.prepare(`
    SELECT COUNT(*) as count 
    FROM interactions 
    WHERE customer_id = ? AND is_complaint = 1 
    AND created_at >= datetime('now', '-30 days')
  `).get(customer.id);

  if (recentComplaints.count >= 3) {
    const existingAlert = db.prepare(`
      SELECT * FROM alerts 
      WHERE customer_id = ? AND alert_type = 'frequent_complaints' 
      AND status IN ('pending', 'processing')
      AND DATE(created_at) >= DATE('now', '-7 days')
    `).get(customer.id);

    if (!existingAlert) {
      return createAlert({
        customerId: customer.id,
        customerName: customer.name,
        alertType: 'frequent_complaints',
        severity: recentComplaints.count >= 5 ? 'high' : 'medium',
        title: `客户近30天投诉 ${recentComplaints.count} 次`,
        description: `客户【${customer.name}】近30天内累计投诉 ${recentComplaints.count} 次，建议客服部门主动跟进处理。`,
        triggerTags: ['投诉频发', '客户不满']
      });
    }
  }

  return null;
}

function checkChurnRisk(customer) {
  if (customer.churn_risk >= 80 && customer.customer_value >= 5000) {
    const existingAlert = db.prepare(`
      SELECT * FROM alerts 
      WHERE customer_id = ? AND alert_type = 'high_churn_risk' 
      AND status IN ('pending', 'processing')
      AND DATE(created_at) >= DATE('now', '-7 days')
    `).get(customer.id);

    if (!existingAlert) {
      return createAlert({
        customerId: customer.id,
        customerName: customer.name,
        alertType: 'high_churn_risk',
        severity: 'high',
        title: `高价值客户流失风险达 ${customer.churn_risk}%`,
        description: `客户【${customer.name}】当前流失风险为 ${customer.churn_risk}%，客户价值 ¥${customer.customer_value}，属于高价值高流失风险客户，建议销售立即介入。`,
        triggerTags: ['高流失风险', '高价值客户']
      });
    }
  }

  return null;
}

function checkInactivity(customer) {
  const lastInteraction = db.prepare(`
    SELECT created_at 
    FROM interactions 
    WHERE customer_id = ? 
    ORDER BY created_at DESC 
    LIMIT 1
  `).get(customer.id);

  const lastPurchase = db.prepare(`
    SELECT purchase_date 
    FROM transactions 
    WHERE customer_id = ? AND status = 'completed'
    ORDER BY purchase_date DESC 
    LIMIT 1
  `).get(customer.id);

  let lastActivity = null;
  if (lastInteraction && lastPurchase) {
    lastActivity = Math.max(
      new Date(lastInteraction.created_at).getTime(),
      new Date(lastPurchase.purchase_date).getTime()
    );
  } else if (lastInteraction) {
    lastActivity = new Date(lastInteraction.created_at).getTime();
  } else if (lastPurchase) {
    lastActivity = new Date(lastPurchase.purchase_date).getTime();
  }

  if (lastActivity) {
    const daysSinceActivity = Math.floor((Date.now() - lastActivity) / (1000 * 60 * 60 * 24));
    
    if (daysSinceActivity >= 180 && customer.customer_value >= 3000) {
      const existingAlert = db.prepare(`
        SELECT * FROM alerts 
        WHERE customer_id = ? AND alert_type = 'long_inactivity' 
        AND status IN ('pending', 'processing')
        AND DATE(created_at) >= DATE('now', '-30 days')
      `).get(customer.id);

      if (!existingAlert) {
        return createAlert({
          customerId: customer.id,
          customerName: customer.name,
          alertType: 'long_inactivity',
          severity: 'medium',
          title: `客户已沉睡 ${daysSinceActivity} 天`,
          description: `客户【${customer.name}】已 ${daysSinceActivity} 天没有任何活动记录，客户价值 ¥${customer.customer_value}，建议开展唤醒营销。`,
          triggerTags: ['沉睡客户', '长时间不活跃']
        });
      }
    }
  }

  return null;
}

function createAlert(options) {
  const alertId = uuidv4();
  
  db.prepare(`
    INSERT INTO alerts (id, customer_id, alert_type, severity, title, description, trigger_tags, status)
    VALUES (?, ?, ?, ?, ?, ?, ?, 'pending')
  `).run(
    alertId,
    options.customerId,
    options.alertType,
    options.severity,
    options.title,
    options.description,
    JSON.stringify(options.triggerTags || [])
  );

  return db.prepare('SELECT * FROM alerts WHERE id = ?').get(alertId);
}

function getAlerts(filters = {}) {
  let sql = 'SELECT a.*, c.name as customer_name, c.unified_id as customer_unified_id FROM alerts a LEFT JOIN customers c ON a.customer_id = c.id WHERE 1=1';
  const params = [];

  if (filters.status) {
    sql += ' AND a.status = ?';
    params.push(filters.status);
  }

  if (filters.severity) {
    sql += ' AND a.severity = ?';
    params.push(filters.severity);
  }

  if (filters.alertType) {
    sql += ' AND a.alert_type = ?';
    params.push(filters.alertType);
  }

  if (filters.assignee) {
    sql += ' AND a.assignee = ?';
    params.push(filters.assignee);
  }

  sql += ' ORDER BY a.created_at DESC';

  if (filters.limit) {
    sql += ' LIMIT ?';
    params.push(filters.limit);
  }

  return db.prepare(sql).all(...params);
}

function getAlertStats() {
  const total = db.prepare("SELECT COUNT(*) as count FROM alerts").get().count;
  const pending = db.prepare("SELECT COUNT(*) as count FROM alerts WHERE status = 'pending'").get().count;
  const processing = db.prepare("SELECT COUNT(*) as count FROM alerts WHERE status = 'processing'").get().count;
  const resolved = db.prepare("SELECT COUNT(*) as count FROM alerts WHERE status = 'resolved'").get().count;
  const highSeverity = db.prepare("SELECT COUNT(*) as count FROM alerts WHERE severity = 'high'").get().count;

  const byType = db.prepare(`
    SELECT alert_type, COUNT(*) as count 
    FROM alerts 
    GROUP BY alert_type 
    ORDER BY count DESC
  `).all();

  return {
    total,
    pending,
    processing,
    resolved,
    highSeverity,
    byType
  };
}

function assignAlert(alertId, assignee) {
  const result = db.prepare(`
    UPDATE alerts SET assignee = ?, status = 'processing'
    WHERE id = ?
  `).run(assignee, alertId);

  return result.changes > 0;
}

function resolveAlert(alertId, handlerNote) {
  const result = db.prepare(`
    UPDATE alerts SET status = 'resolved', handled_at = datetime('now'), handler_note = ?
    WHERE id = ?
  `).run(handlerNote, alertId);

  return result.changes > 0;
}

function getAlertById(alertId) {
  return db.prepare(`
    SELECT a.*, c.name as customer_name, c.unified_id as customer_unified_id
    FROM alerts a
    LEFT JOIN customers c ON a.customer_id = c.id
    WHERE a.id = ?
  `).get(alertId);
}

module.exports = {
  checkAndTriggerAlerts,
  createAlert,
  getAlerts,
  getAlertStats,
  assignAlert,
  resolveAlert,
  getAlertById
};
