const express = require('express');
const router = express.Router();
const customerService = require('../services/customerService');
const tagService = require('../services/tagService');
const rfmService = require('../services/rfmService');
const auditLogService = require('../services/auditLogService');

router.get('/', (req, res) => {
  const { page = 1, pageSize = 20, keyword, tag, loyaltyLevel, lifecycleStage, 
          region, industry, minValue, maxValue, minChurnRisk,
          startDate, endDate, sortBy, sortOrder } = req.query;

  const filters = {
    page: parseInt(page),
    pageSize: parseInt(pageSize),
    keyword,
    tag,
    loyaltyLevel,
    lifecycleStage,
    region,
    industry,
    minValue: minValue ? parseFloat(minValue) : undefined,
    maxValue: maxValue ? parseFloat(maxValue) : undefined,
    minChurnRisk: minChurnRisk ? parseFloat(minChurnRisk) : undefined,
    startDate,
    endDate,
    sortBy,
    sortOrder
  };

  const result = customerService.searchCustomers(filters);
  
  auditLogService.logOperation('system', '查询客户列表', 'customer', null, filters, req.ip);
  
  res.json({
    success: true,
    data: result
  });
});

router.get('/summary', (req, res) => {
  const summary = customerService.getCustomerListSummary();
  
  res.json({
    success: true,
    data: summary
  });
});

router.get('/:id', (req, res) => {
  const { id } = req.params;
  const profile = tagService.getCustomer360Profile(id);
  
  if (!profile) {
    return res.status(404).json({
      success: false,
      message: '客户不存在'
    });
  }
  
  auditLogService.logOperation('system', '查看客户详情', 'customer', id, null, req.ip);
  
  res.json({
    success: true,
    data: profile
  });
});

router.get('/:id/lifecycle', (req, res) => {
  const { id } = req.params;
  const lifecycle = customerService.getCustomerLifecycle(id);
  
  if (!lifecycle) {
    return res.status(404).json({
      success: false,
      message: '客户不存在'
    });
  }
  
  res.json({
    success: true,
    data: lifecycle
  });
});

router.get('/:id/tags', (req, res) => {
  const { id } = req.params;
  const tags = tagService.getCustomerTags(id);
  
  res.json({
    success: true,
    data: tags
  });
});

router.post('/export', (req, res) => {
  const { customerIds, options } = req.body;
  
  if (!customerIds || customerIds.length === 0) {
    return res.status(400).json({
      success: false,
      message: '请选择要导出的客户'
    });
  }
  
  customerService.exportCustomersToExcel(customerIds, options).then(result => {
    auditLogService.logOperation('system', '批量导出客户', 'customer', null, 
      { count: customerIds.length, file: result.fileName }, req.ip);
    
    res.json({
      success: true,
      data: result
    });
  }).catch(err => {
    console.error('Export error:', err);
    res.status(500).json({
      success: false,
      message: '导出失败'
    });
  });
});

router.post('/search/export', (req, res) => {
  const filters = req.body;
  
  const result = customerService.searchCustomers({ ...filters, limit: null });
  const customerIds = result.customers.map(c => c.id);
  
  if (customerIds.length === 0) {
    return res.status(400).json({
      success: false,
      message: '没有可导出的客户'
    });
  }
  
  customerService.exportCustomersToExcel(customerIds, filters).then(exportResult => {
    auditLogService.logOperation('system', '按条件导出客户', 'customer', null,
      { count: customerIds.length, filters, file: exportResult.fileName }, req.ip);
    
    res.json({
      success: true,
      data: exportResult
    });
  }).catch(err => {
    console.error('Export error:', err);
    res.status(500).json({
      success: false,
      message: '导出失败'
    });
  });
});

router.get('/download/:filename', (req, res) => {
  const path = require('path');
  const exportDir = path.join(__dirname, '../data/exports');
  const filePath = path.join(exportDir, req.params.filename);
  
  res.download(filePath, err => {
    if (err) {
      res.status(404).json({ success: false, message: '文件不存在' });
    }
  });
});

module.exports = router;
