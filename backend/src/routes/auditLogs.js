const express = require('express');
const router = express.Router();
const auditLogService = require('../services/auditLogService');

router.get('/', (req, res) => {
  const { operator, operation, targetType, targetId, startDate, endDate, limit, offset, page, pageSize } = req.query;
  
  const filters = {
    operator,
    operation,
    targetType,
    targetId,
    startDate,
    endDate,
    limit: limit ? parseInt(limit) : undefined,
    offset: offset ? parseInt(offset) : undefined
  };
  
  if (page && pageSize) {
    filters.limit = parseInt(pageSize);
    filters.offset = (parseInt(page) - 1) * parseInt(pageSize);
  }
  
  const result = auditLogService.getOperationLogs(filters);
  
  res.json({
    success: true,
    data: result.data,
    total: result.total
  });
});

router.get('/stats', (req, res) => {
  const { days = 7 } = req.query;
  const stats = auditLogService.getOperationLogStats(parseInt(days));
  
  res.json({
    success: true,
    data: stats
  });
});

module.exports = router;
