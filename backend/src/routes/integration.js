const express = require('express');
const router = express.Router();
const dataIntegration = require('../services/dataIntegration');
const tagService = require('../services/tagService');
const rfmService = require('../services/rfmService');
const alertService = require('../services/alertService');
const recommendationService = require('../services/recommendationService');
const reportService = require('../services/reportService');
const auditLogService = require('../services/auditLogService');

router.post('/sync', (req, res) => {
  const results = dataIntegration.runDataIntegration();
  
  auditLogService.logOperation('system', '执行数据集成', 'data_integration', null, null, req.ip);
  
  res.json({
    success: true,
    message: '数据集成完成',
    data: results
  });
});

router.post('/sync/crm', (req, res) => {
  const { data } = req.body;
  
  if (!data || !Array.isArray(data)) {
    return res.status(400).json({
      success: false,
      message: '请提供CRM数据数组'
    });
  }
  
  const results = dataIntegration.ingestFromCRM(data);
  
  auditLogService.logOperation('system', 'CRM数据接入', 'data_integration', 'crm', 
    { count: results.length }, req.ip);
  
  res.json({
    success: true,
    data: results
  });
});

router.post('/sync/orders', (req, res) => {
  const { data } = req.body;
  
  if (!data || !Array.isArray(data)) {
    return res.status(400).json({
      success: false,
      message: '请提供订单数据数组'
    });
  }
  
  const results = dataIntegration.ingestFromOrders(data);
  
  auditLogService.logOperation('system', '订单数据接入', 'data_integration', 'orders',
    { count: results.length }, req.ip);
  
  res.json({
    success: true,
    data: results
  });
});

router.post('/sync/cs', (req, res) => {
  const { data } = req.body;
  
  if (!data || !Array.isArray(data)) {
    return res.status(400).json({
      success: false,
      message: '请提供客服数据数组'
    });
  }
  
  const results = dataIntegration.ingestFromCustomerService(data);
  
  auditLogService.logOperation('system', '客服数据接入', 'data_integration', 'cs',
    { count: results.length }, req.ip);
  
  res.json({
    success: true,
    data: results
  });
});

router.post('/sync/social', (req, res) => {
  const { data } = req.body;
  
  if (!data || !Array.isArray(data)) {
    return res.status(400).json({
      success: false,
      message: '请提供社交媒体数据数组'
    });
  }
  
  const results = dataIntegration.ingestFromSocialMedia(data);
  
  auditLogService.logOperation('system', '社交媒体数据接入', 'data_integration', 'social',
    { count: results.length }, req.ip);
  
  res.json({
    success: true,
    data: results
  });
});

router.post('/daily-job', (req, res) => {
  console.log('Running daily job...');
  
  const integrationResults = dataIntegration.runDataIntegration();
  
  const rfmResults = rfmService.calculateAllCustomersRFM();
  
  const tagResults = tagService.generateAllCustomerTags();
  
  const alertResults = alertService.checkAndTriggerAlerts();
  
  const recResults = recommendationService.generateAllRecommendations();
  
  const report = reportService.generateDailyInsightReport();
  
  auditLogService.logOperation('system', '每日定时任务执行', 'system_job', null, null, req.ip);
  
  res.json({
    success: true,
    message: '每日任务执行完成',
    data: {
      integration: integrationResults,
      rfm: rfmResults,
      tags: tagResults,
      alerts: alertResults,
      recommendations: recResults,
      report
    }
  });
});

module.exports = router;
