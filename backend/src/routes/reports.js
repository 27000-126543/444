const express = require('express');
const router = express.Router();
const reportService = require('../services/reportService');
const auditLogService = require('../services/auditLogService');
const path = require('path');

router.get('/', (req, res) => {
  const { reportType, limit } = req.query;
  
  const filters = {
    reportType,
    limit: limit ? parseInt(limit) : undefined
  };
  
  const reports = reportService.getReports(filters);
  
  res.json({
    success: true,
    data: reports
  });
});

router.get('/:id', (req, res) => {
  const report = reportService.getReportData(req.params.id);
  
  if (!report) {
    return res.status(404).json({
      success: false,
      message: '报告不存在'
    });
  }
  
  res.json({
    success: true,
    data: report
  });
});

router.post('/generate', (req, res) => {
  const report = reportService.generateDailyInsightReport();
  
  auditLogService.logOperation('system', '生成洞察报告', 'report', report.id, null, req.ip);
  
  res.json({
    success: true,
    data: report
  });
});

router.get('/:id/download/:format', (req, res) => {
  const { id, format } = req.params;
  
  const report = reportService.getReportById(id);
  if (!report) {
    return res.status(404).json({
      success: false,
      message: '报告不存在'
    });
  }
  
  const filePaths = JSON.parse(report.file_path);
  let filePath;
  
  if (format === 'pdf') {
    filePath = filePaths.pdf;
  } else if (format === 'excel' || format === 'xlsx') {
    filePath = filePaths.excel;
  } else {
    return res.status(400).json({
      success: false,
      message: '不支持的格式'
    });
  }
  
  const fileName = `${report.title}.${format === 'excel' ? 'xlsx' : format}`;
  
  res.download(filePath, fileName, err => {
    if (err) {
      console.error('Download error:', err);
      res.status(404).json({ success: false, message: '文件不存在' });
    }
  });
});

module.exports = router;
