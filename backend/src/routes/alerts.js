const express = require('express');
const router = express.Router();
const alertService = require('../services/alertService');
const auditLogService = require('../services/auditLogService');

router.get('/', (req, res) => {
  const { status, severity, alertType, assignee, limit } = req.query;
  
  const filters = {
    status,
    severity,
    alertType,
    assignee,
    limit: limit ? parseInt(limit) : undefined
  };
  
  const alerts = alertService.getAlerts(filters);
  
  res.json({
    success: true,
    data: alerts
  });
});

router.get('/stats', (req, res) => {
  const stats = alertService.getAlertStats();
  
  res.json({
    success: true,
    data: stats
  });
});

router.get('/:id', (req, res) => {
  const alert = alertService.getAlertById(req.params.id);
  
  if (!alert) {
    return res.status(404).json({
      success: false,
      message: '预警不存在'
    });
  }
  
  res.json({
    success: true,
    data: alert
  });
});

router.post('/:id/assign', (req, res) => {
  const { id } = req.params;
  const { assignee } = req.body;
  
  if (!assignee) {
    return res.status(400).json({
      success: false,
      message: '请指定处理人'
    });
  }
  
  const result = alertService.assignAlert(id, assignee);
  
  if (result) {
    auditLogService.logOperation('system', '分配预警工单', 'alert', id, { assignee }, req.ip);
    
    res.json({
      success: true,
      message: '分配成功'
    });
  } else {
    res.status(500).json({
      success: false,
      message: '分配失败'
    });
  }
});

router.post('/:id/resolve', (req, res) => {
  const { id } = req.params;
  const { note } = req.body;
  
  const result = alertService.resolveAlert(id, note || '');
  
  if (result) {
    auditLogService.logOperation('system', '处理预警工单', 'alert', id, { note }, req.ip);
    
    res.json({
      success: true,
      message: '处理完成'
    });
  } else {
    res.status(500).json({
      success: false,
      message: '处理失败'
    });
  }
});

router.post('/check', (req, res) => {
  const alerts = alertService.checkAndTriggerAlerts();
  
  res.json({
    success: true,
    data: alerts
  });
});

module.exports = router;
