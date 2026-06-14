const express = require('express');
const router = express.Router();
const rfmService = require('../services/rfmService');
const auditLogService = require('../services/auditLogService');

router.get('/stats', (req, res) => {
  const stats = rfmService.getRFMStats();
  
  res.json({
    success: true,
    data: stats
  });
});

router.get('/high-value', (req, res) => {
  const { limit = 20 } = req.query;
  const customers = rfmService.getHighValueCustomers(parseInt(limit));
  
  res.json({
    success: true,
    data: customers
  });
});

router.get('/churn-risk', (req, res) => {
  const { threshold = 60 } = req.query;
  const customers = rfmService.getChurnRiskCustomers(parseFloat(threshold));
  
  res.json({
    success: true,
    data: customers
  });
});

router.post('/calculate', (req, res) => {
  const { customerId } = req.body;
  
  if (customerId) {
    const rfm = rfmService.calculateRFM(customerId);
    
    auditLogService.logOperation('system', '计算客户RFM', 'customer', customerId, null, req.ip);
    
    res.json({
      success: true,
      data: rfm
    });
  } else {
    const results = rfmService.calculateAllCustomersRFM();
    
    res.json({
      success: true,
      data: results
    });
  }
});

router.post('/:customerId/calculate', (req, res) => {
  const { customerId } = req.params;
  const rfm = rfmService.calculateRFM(customerId);
  
  if (!rfm) {
    return res.status(404).json({
      success: false,
      message: '客户不存在'
    });
  }
  
  auditLogService.logOperation('system', '计算客户RFM', 'customer', customerId, null, req.ip);
  
  res.json({
    success: true,
    data: rfm
  });
});

module.exports = router;
