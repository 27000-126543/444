const express = require('express');
const router = express.Router();
const recommendationService = require('../services/recommendationService');
const auditLogService = require('../services/auditLogService');

router.get('/', (req, res) => {
  const { customerId, type } = req.query;
  
  if (!customerId) {
    return res.status(400).json({
      success: false,
      message: '请提供客户ID'
    });
  }
  
  const recommendations = recommendationService.getRecommendations(customerId, type);
  
  res.json({
    success: true,
    data: recommendations
  });
});

router.get('/stats', (req, res) => {
  const stats = recommendationService.getRecommendationStats();
  
  res.json({
    success: true,
    data: stats
  });
});

router.post('/generate', (req, res) => {
  const { customerId } = req.body;
  
  if (customerId) {
    const recs = recommendationService.generateRecommendations(customerId);
    
    auditLogService.logOperation('system', '生成客户推荐', 'recommendation', customerId, null, req.ip);
    
    res.json({
      success: true,
      data: recs
    });
  } else {
    const results = recommendationService.generateAllRecommendations();
    
    res.json({
      success: true,
      data: results
    });
  }
});

router.post('/:customerId/generate', (req, res) => {
  const { customerId } = req.params;
  const recs = recommendationService.generateRecommendations(customerId);
  
  auditLogService.logOperation('system', '生成客户推荐', 'recommendation', customerId, null, req.ip);
  
  res.json({
    success: true,
    data: recs
  });
});

module.exports = router;
