const { db } = require('../database/init');

function logOperation(operator, operation, targetType = null, targetId = null, details = null, ipAddress = null) {
  const stmt = db.prepare(`
    INSERT INTO operation_logs (operator, operation, target_type, target_id, details, ip_address)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  const result = stmt.run(
    operator,
    operation,
    targetType,
    targetId,
    details ? JSON.stringify(details) : null,
    ipAddress
  );

  return result.lastInsertRowid;
}

function getOperationLogs(filters = {}) {
  let countSql = 'SELECT COUNT(*) as total FROM operation_logs WHERE 1=1';
  let dataSql = 'SELECT * FROM operation_logs WHERE 1=1';
  const params = [];

  if (filters.operator) {
    countSql += ' AND operator = ?';
    dataSql += ' AND operator = ?';
    params.push(filters.operator);
  }

  if (filters.operation) {
    countSql += ' AND operation LIKE ?';
    dataSql += ' AND operation LIKE ?';
    params.push(`%${filters.operation}%`);
  }

  if (filters.targetType) {
    countSql += ' AND target_type = ?';
    dataSql += ' AND target_type = ?';
    params.push(filters.targetType);
  }

  if (filters.targetId) {
    countSql += ' AND target_id = ?';
    dataSql += ' AND target_id = ?';
    params.push(filters.targetId);
  }

  if (filters.startDate) {
    countSql += ' AND DATE(created_at) >= DATE(?)';
    dataSql += ' AND DATE(created_at) >= DATE(?)';
    params.push(filters.startDate);
  }

  if (filters.endDate) {
    countSql += ' AND DATE(created_at) <= DATE(?)';
    dataSql += ' AND DATE(created_at) <= DATE(?)';
    params.push(filters.endDate);
  }

  const totalCount = db.prepare(countSql).get(...params).total;

  dataSql += ' ORDER BY created_at DESC';

  const dataParams = [...params];
  if (filters.limit) {
    dataSql += ' LIMIT ?';
    dataParams.push(filters.limit);
  }

  if (filters.offset) {
    dataSql += ' OFFSET ?';
    dataParams.push(filters.offset);
  }

  const logs = db.prepare(dataSql).all(...dataParams);
  
  const data = logs.map(log => ({
    ...log,
    details: log.details ? JSON.parse(log.details) : null
  }));

  return { data, total: totalCount };
}

function getOperationLogStats(days = 7) {
  const total = db.prepare(`
    SELECT COUNT(*) as count 
    FROM operation_logs 
    WHERE created_at >= datetime('now', ?)
  `).get(`-${days} days`).count;

  const byOperation = db.prepare(`
    SELECT operation, COUNT(*) as count 
    FROM operation_logs 
    WHERE created_at >= datetime('now', ?)
    GROUP BY operation
    ORDER BY count DESC
    LIMIT 10
  `).all(`-${days} days`);

  const byOperator = db.prepare(`
    SELECT operator, COUNT(*) as count 
    FROM operation_logs 
    WHERE created_at >= datetime('now', ?)
    GROUP BY operator
    ORDER BY count DESC
    LIMIT 10
  `).all(`-${days} days`);

  return {
    total,
    byOperation,
    byOperator,
    days
  };
}

module.exports = {
  logOperation,
  getOperationLogs,
  getOperationLogStats
};
