const { v4: uuidv4 } = require('uuid');
const PDFDocument = require('pdfkit');
const ExcelJS = require('exceljs');
const moment = require('moment');
const fs = require('fs');
const path = require('path');
const { db } = require('../database/init');

const reportDir = path.join(__dirname, '../data/reports');

if (!fs.existsSync(reportDir)) {
  fs.mkdirSync(reportDir, { recursive: true });
}

function generateDailyInsightReport() {
  console.log('Generating daily insight report...');

  const reportDate = moment().format('YYYY-MM-DD');
  const reportId = uuidv4();

  const customerStats = getCustomerStats();
  const regionDistribution = getRegionDistribution();
  const valueDistribution = getValueDistribution();
  const highValueCustomers = getHighValueCustomersList();
  const loyaltyDistribution = getLoyaltyDistribution();
  const churnStats = getChurnStats();
  const interactionStats = getInteractionStats();

  const reportData = {
    reportDate,
    customerStats,
    regionDistribution,
    valueDistribution,
    loyaltyDistribution,
    churnStats,
    interactionStats,
    highValueCustomers
  };

  const pdfPath = path.join(reportDir, `insight_report_${reportDate}_${reportId.substring(0, 8)}.pdf`);
  const excelPath = path.join(reportDir, `insight_report_${reportDate}_${reportId.substring(0, 8)}.xlsx`);

  generatePDFReport(reportData, pdfPath);
  generateExcelReport(reportData, excelPath);

  db.prepare(`
    INSERT INTO reports (id, report_type, title, period, data, file_path, generated_by)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(
    reportId,
    'daily_insight',
    `客户洞察日报 - ${reportDate}`,
    reportDate,
    JSON.stringify(reportData),
    JSON.stringify({ pdf: pdfPath, excel: excelPath }),
    'system'
  );

  console.log(`Report generated: ${reportId}`);
  return {
    id: reportId,
    title: `客户洞察日报 - ${reportDate}`,
    pdfPath,
    excelPath,
    data: reportData
  };
}

function getCustomerStats() {
  const total = db.prepare('SELECT COUNT(*) as count FROM customers').get().count;
  const newToday = db.prepare(
    "SELECT COUNT(*) as count FROM customers WHERE DATE(created_at) = DATE('now')"
  ).get().count;
  const active = db.prepare(
    "SELECT COUNT(DISTINCT c.id) as count FROM customers c JOIN transactions t ON c.id = t.customer_id WHERE DATE(t.purchase_date) >= DATE('now', '-30 days')"
  ).get().count;
  const avgValue = db.prepare('SELECT AVG(customer_value) as avg FROM customers').get().avg;

  return {
    totalCustomers: total,
    newToday,
    activeCustomers: active,
    avgCustomerValue: Math.round(avgValue * 100) / 100
  };
}

function getRegionDistribution() {
  return db.prepare(`
    SELECT region, COUNT(*) as count, AVG(customer_value) as avg_value
    FROM customers
    WHERE region IS NOT NULL
    GROUP BY region
    ORDER BY count DESC
  `).all();
}

function getValueDistribution() {
  return db.prepare(`
    SELECT 
      CASE 
        WHEN customer_value >= 20000 THEN '高价值 (≥2万)'
        WHEN customer_value >= 5000 THEN '中高价值 (5千-2万)'
        WHEN customer_value >= 1000 THEN '中价值 (1千-5千)'
        ELSE '低价值 (<1千)'
      END as value_range,
      COUNT(*) as count,
      SUM(customer_value) as total_value
    FROM customers
    GROUP BY value_range
    ORDER BY count DESC
  `).all();
}

function getLoyaltyDistribution() {
  return db.prepare(`
    SELECT loyalty_level, COUNT(*) as count, AVG(customer_value) as avg_value
    FROM customers
    GROUP BY loyalty_level
    ORDER BY count DESC
  `).all();
}

function getChurnStats() {
  const highRisk = db.prepare('SELECT COUNT(*) as count FROM customers WHERE churn_risk >= 70').get().count;
  const mediumRisk = db.prepare('SELECT COUNT(*) as count FROM customers WHERE churn_risk >= 40 AND churn_risk < 70').get().count;
  const lowRisk = db.prepare('SELECT COUNT(*) as count FROM customers WHERE churn_risk < 40').get().count;
  const churned = db.prepare("SELECT COUNT(*) as count FROM customers WHERE lifecycle_stage = 'churned'").get().count;

  return { highRisk, mediumRisk, lowRisk, churned };
}

function getInteractionStats() {
  const total = db.prepare('SELECT COUNT(*) as count FROM interactions').get().count;
  const byChannel = db.prepare(`
    SELECT channel, COUNT(*) as count 
    FROM interactions 
    GROUP BY channel 
    ORDER BY count DESC
  `).all();
  const bySentiment = db.prepare(`
    SELECT sentiment, COUNT(*) as count 
    FROM interactions 
    GROUP BY sentiment 
    ORDER BY count DESC
  `).all();
  const complaints = db.prepare('SELECT COUNT(*) as count FROM interactions WHERE is_complaint = 1').get().count;

  return { total, byChannel, bySentiment, complaints };
}

function getHighValueCustomersList(limit = 20) {
  return db.prepare(`
    SELECT 
      unified_id, name, email, phone, region, industry, company,
      total_spent, order_count, customer_value, loyalty_level,
      churn_risk, lifecycle_stage, last_purchase_date
    FROM customers
    ORDER BY customer_value DESC
    LIMIT ?
  `).all(limit);
}

function generatePDFReport(reportData, filePath) {
  const doc = new PDFDocument({ margin: 50 });
  const stream = fs.createWriteStream(filePath);
  doc.pipe(stream);

  doc.fontSize(20).text('客户洞察日报', { align: 'center' });
  doc.moveDown();
  doc.fontSize(12).text(`报告日期：${reportData.reportDate}`, { align: 'center' });
  doc.moveDown(2);

  doc.fontSize(16).text('一、客户概览', { underline: true });
  doc.moveDown();
  const stats = reportData.customerStats;
  doc.fontSize(11);
  doc.text(`• 总客户数：${stats.totalCustomers}`);
  doc.text(`• 今日新增：${stats.newToday}`);
  doc.text(`• 活跃客户（近30天）：${stats.activeCustomers}`);
  doc.text(`• 平均客户价值：¥${stats.avgCustomerValue}`);
  doc.moveDown(2);

  doc.fontSize(16).text('二、区域分布', { underline: true });
  doc.moveDown();
  doc.fontSize(11);
  for (const region of reportData.regionDistribution) {
    doc.text(`• ${region.region || '未知'}：${region.count}人 (平均价值 ¥${Math.round(region.avg_value)})`);
  }
  doc.moveDown(2);

  doc.fontSize(16).text('三、价值等级分布', { underline: true });
  doc.moveDown();
  doc.fontSize(11);
  for (const vd of reportData.valueDistribution) {
    doc.text(`• ${vd.value_range}：${vd.count}人`);
  }
  doc.moveDown(2);

  doc.fontSize(16).text('四、忠诚度分布', { underline: true });
  doc.moveDown();
  doc.fontSize(11);
  const loyaltyNames = {
    platinum: '铂金',
    gold: '黄金',
    silver: '白银',
    bronze: '青铜',
    new: '新客户'
  };
  for (const ld of reportData.loyaltyDistribution) {
    doc.text(`• ${loyaltyNames[ld.loyalty_level] || ld.loyalty_level}：${ld.count}人`);
  }
  doc.moveDown(2);

  doc.addPage();
  doc.fontSize(16).text('五、流失风险分析', { underline: true });
  doc.moveDown();
  const churn = reportData.churnStats;
  doc.fontSize(11);
  doc.text(`• 高风险客户：${churn.highRisk}人`);
  doc.text(`• 中风险客户：${churn.mediumRisk}人`);
  doc.text(`• 低风险客户：${churn.lowRisk}人`);
  doc.text(`• 已流失客户：${churn.churned}人`);
  doc.moveDown(2);

  doc.fontSize(16).text('六、互动数据统计', { underline: true });
  doc.moveDown();
  const interaction = reportData.interactionStats;
  doc.text(`• 总互动数：${interaction.total}`);
  doc.text(`• 投诉数：${interaction.complaints}`);
  doc.moveDown();
  doc.text('按渠道分布：');
  for (const ch of interaction.byChannel) {
    doc.text(`  - ${ch.channel}：${ch.count}`);
  }
  doc.moveDown(2);

  doc.addPage();
  doc.fontSize(16).text('七、高价值客户名单 TOP 10', { underline: true });
  doc.moveDown();
  doc.fontSize(10);
  const highValue = reportData.highValueCustomers.slice(0, 10);
  
  const tableHeaders = ['客户ID', '姓名', '区域', '行业', '总消费', '价值评分', '忠诚度', '流失风险'];
  let yPos = doc.y;
  
  doc.text(tableHeaders.join('  |  '), 50, yPos);
  yPos += 20;
  
  for (const cust of highValue) {
    const row = [
      cust.unified_id,
      cust.name,
      cust.region || '-',
      cust.industry || '-',
      `¥${cust.total_spent}`,
      `¥${cust.customer_value}`,
      loyaltyNames[cust.loyalty_level] || cust.loyalty_level,
      `${cust.churn_risk}%`
    ];
    doc.text(row.join('  |  '), 50, yPos);
    yPos += 18;
    
    if (yPos > 700) {
      doc.addPage();
      yPos = 50;
    }
  }

  doc.end();
  return new Promise((resolve, reject) => {
    stream.on('finish', resolve);
    stream.on('error', reject);
  });
}

function generateExcelReport(reportData, filePath) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'CDP System';
  workbook.created = new Date();

  const summarySheet = workbook.addWorksheet('概览');
  summarySheet.columns = [
    { header: '指标', key: 'metric', width: 30 },
    { header: '数值', key: 'value', width: 20 }
  ];

  const stats = reportData.customerStats;
  summarySheet.addRows([
    { metric: '总客户数', value: stats.totalCustomers },
    { metric: '今日新增', value: stats.newToday },
    { metric: '活跃客户（近30天）', value: stats.activeCustomers },
    { metric: '平均客户价值（元）', value: stats.avgCustomerValue }
  ]);

  const regionSheet = workbook.addWorksheet('区域分布');
  regionSheet.columns = [
    { header: '区域', key: 'region', width: 15 },
    { header: '客户数', key: 'count', width: 10 },
    { header: '平均价值', key: 'avg_value', width: 15 }
  ];
  for (const r of reportData.regionDistribution) {
    regionSheet.addRow({
      region: r.region || '未知',
      count: r.count,
      avg_value: Math.round(r.avg_value)
    });
  }

  const valueSheet = workbook.addWorksheet('价值分布');
  valueSheet.columns = [
    { header: '价值区间', key: 'value_range', width: 25 },
    { header: '客户数', key: 'count', width: 10 },
    { header: '总价值', key: 'total_value', width: 15 }
  ];
  for (const v of reportData.valueDistribution) {
    valueSheet.addRow(v);
  }

  const loyaltySheet = workbook.addWorksheet('忠诚度分布');
  loyaltySheet.columns = [
    { header: '忠诚度等级', key: 'loyalty_level', width: 15 },
    { header: '客户数', key: 'count', width: 10 },
    { header: '平均价值', key: 'avg_value', width: 15 }
  ];
  const loyaltyNames = { platinum: '铂金', gold: '黄金', silver: '白银', bronze: '青铜', new: '新客户' };
  for (const l of reportData.loyaltyDistribution) {
    loyaltySheet.addRow({
      loyalty_level: loyaltyNames[l.loyalty_level] || l.loyalty_level,
      count: l.count,
      avg_value: Math.round(l.avg_value)
    });
  }

  const highValueSheet = workbook.addWorksheet('高价值客户');
  highValueSheet.columns = [
    { header: '客户ID', key: 'unified_id', width: 18 },
    { header: '姓名', key: 'name', width: 12 },
    { header: '邮箱', key: 'email', width: 25 },
    { header: '手机', key: 'phone', width: 15 },
    { header: '区域', key: 'region', width: 10 },
    { header: '行业', key: 'industry', width: 12 },
    { header: '公司', key: 'company', width: 20 },
    { header: '总消费', key: 'total_spent', width: 12 },
    { header: '客户价值', key: 'customer_value', width: 12 },
    { header: '忠诚度', key: 'loyalty_level', width: 10 },
    { header: '流失风险', key: 'churn_risk', width: 10 },
    { header: '最近购买', key: 'last_purchase_date', width: 20 }
  ];
  for (const c of reportData.highValueCustomers) {
    highValueSheet.addRow({
      ...c,
      loyalty_level: loyaltyNames[c.loyalty_level] || c.loyalty_level,
      churn_risk: `${c.churn_risk}%`
    });
  }

  return workbook.xlsx.writeFile(filePath);
}

function getReports(filters = {}) {
  let sql = 'SELECT * FROM reports WHERE 1=1';
  const params = [];

  if (filters.reportType) {
    sql += ' AND report_type = ?';
    params.push(filters.reportType);
  }

  sql += ' ORDER BY generated_at DESC';

  if (filters.limit) {
    sql += ' LIMIT ?';
    params.push(filters.limit);
  }

  return db.prepare(sql).all(...params);
}

function getReportById(reportId) {
  return db.prepare('SELECT * FROM reports WHERE id = ?').get(reportId);
}

function getReportData(reportId) {
  const report = getReportById(reportId);
  if (!report) return null;
  
  return {
    ...report,
    data: JSON.parse(report.data),
    filePaths: JSON.parse(report.file_path)
  };
}

module.exports = {
  generateDailyInsightReport,
  getReports,
  getReportById,
  getReportData
};
