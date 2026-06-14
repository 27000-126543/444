require('dotenv').config();
const express = require('express');
const cors = require('cors');
const cron = require('node-cron');
const path = require('path');

const { initDatabase } = require('./database/init');
const dataIntegration = require('./services/dataIntegration');
const rfmService = require('./services/rfmService');
const tagService = require('./services/tagService');
const alertService = require('./services/alertService');
const recommendationService = require('./services/recommendationService');
const reportService = require('./services/reportService');

const customersRouter = require('./routes/customers');
const alertsRouter = require('./routes/alerts');
const recommendationsRouter = require('./routes/recommendations');
const reportsRouter = require('./routes/reports');
const rfmRouter = require('./routes/rfm');
const integrationRouter = require('./routes/integration');
const auditLogsRouter = require('./routes/auditLogs');

const app = express();
const PORT = process.env.PORT || 3001;

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

initDatabase();

app.get('/api/health', (req, res) => {
  res.json({
    success: true,
    message: 'CDP API is running',
    timestamp: new Date().toISOString()
  });
});

app.get('/api/dashboard', (req, res) => {
  const { db } = require('./database/init');
  
  const totalCustomers = db.prepare('SELECT COUNT(*) as count FROM customers').get().count;
  const totalOrders = db.prepare('SELECT COUNT(*) as count FROM transactions').get().count;
  const completedTransactions = db.prepare("SELECT total_amount FROM transactions WHERE status = 'completed'").all();
  const totalRevenue = completedTransactions.reduce((sum, t) => sum + (Number(t.total_amount) || 0), 0);
  const totalAlerts = db.prepare("SELECT COUNT(*) as count FROM alerts WHERE status = 'pending'").get().count;
  
  const recentCustomers = db.prepare(`
    SELECT id, name, unified_id, customer_value, loyalty_level, created_at
    FROM customers
    ORDER BY created_at DESC
    LIMIT 10
  `).all();
  
  const recentAlertsRaw = db.prepare(`
    SELECT * FROM alerts
    ORDER BY created_at DESC
    LIMIT 10
  `).all();
  
  const recentAlerts = recentAlertsRaw.map(alert => {
    const customer = db.prepare('SELECT name FROM customers WHERE id = ?').get(alert.customer_id);
    return { ...alert, customer_name: customer ? customer.name : null };
  });
  
  const rfmStats = rfmService.getRFMStats();
  
  res.json({
    success: true,
    data: {
      stats: {
        totalCustomers,
        totalOrders,
        totalRevenue: Math.round(totalRevenue * 100) / 100,
        pendingAlerts: totalAlerts
      },
      recentCustomers,
      recentAlerts,
      rfmStats
    }
  });
});

app.use('/api/customers', customersRouter);
app.use('/api/alerts', alertsRouter);
app.use('/api/recommendations', recommendationsRouter);
app.use('/api/reports', reportsRouter);
app.use('/api/rfm', rfmRouter);
app.use('/api/integration', integrationRouter);
app.use('/api/audit-logs', auditLogsRouter);

const reportsDir = path.join(__dirname, 'data/reports');
const exportsDir = path.join(__dirname, 'data/exports');
app.use('/reports', express.static(reportsDir));
app.use('/exports', express.static(exportsDir));

app.use((err, req, res, next) => {
  console.error('Error:', err);
  res.status(500).json({
    success: false,
    message: '服务器内部错误',
    error: err.message
  });
});

cron.schedule('0 2 * * *', () => {
  console.log('Running daily scheduled job at 2 AM...');
  
  try {
    console.log('Step 1: Data integration...');
    dataIntegration.runDataIntegration();
    
    console.log('Step 2: Calculate RFM...');
    rfmService.calculateAllCustomersRFM();
    
    console.log('Step 3: Generate customer tags...');
    tagService.generateAllCustomerTags();
    
    console.log('Step 4: Check and trigger alerts...');
    alertService.checkAndTriggerAlerts();
    
    console.log('Step 5: Generate recommendations...');
    recommendationService.generateAllRecommendations();
    
    console.log('Step 6: Generate daily report...');
    reportService.generateDailyInsightReport();
    
    console.log('Daily scheduled job completed successfully!');
  } catch (error) {
    console.error('Daily scheduled job failed:', error);
  }
});

app.listen(PORT, () => {
  console.log(`CDP Backend Server is running on http://localhost:${PORT}`);
  console.log(`API Documentation: http://localhost:${PORT}/api/health`);
});

module.exports = app;
