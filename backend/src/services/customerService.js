const { db } = require('../database/init');
const ExcelJS = require('exceljs');
const path = require('path');
const fs = require('fs');

const exportDir = path.join(__dirname, '../data/exports');
if (!fs.existsSync(exportDir)) {
  fs.mkdirSync(exportDir, { recursive: true });
}

function searchCustomers(filters = {}) {
  let sql = `SELECT * FROM customers WHERE 1=1`;
  const params = [];

  if (filters.keyword) {
    sql += ` AND (name LIKE ? OR email LIKE ? OR phone LIKE ? OR unified_id LIKE ? OR company LIKE ?)`;
    const keyword = `%${filters.keyword}%`;
    params.push(keyword, keyword, keyword, keyword, keyword);
  }

  if (filters.loyaltyLevel) {
    sql += ' AND loyalty_level = ?';
    params.push(filters.loyaltyLevel);
  }

  if (filters.lifecycleStage) {
    sql += ' AND lifecycle_stage = ?';
    params.push(filters.lifecycleStage);
  }

  if (filters.region) {
    sql += ' AND region = ?';
    params.push(filters.region);
  }

  if (filters.industry) {
    sql += ' AND industry = ?';
    params.push(filters.industry);
  }

  if (filters.minValue) {
    sql += ' AND customer_value >= ?';
    params.push(filters.minValue);
  }

  if (filters.maxValue) {
    sql += ' AND customer_value <= ?';
    params.push(filters.maxValue);
  }

  if (filters.minChurnRisk) {
    sql += ' AND churn_risk >= ?';
    params.push(filters.minChurnRisk);
  }

  if (filters.startDate) {
    sql += ' AND created_at >= ?';
    params.push(filters.startDate);
  }

  if (filters.endDate) {
    sql += ' AND created_at <= ?';
    params.push(filters.endDate + ' 23:59:59');
  }

  if (filters.lastPurchaseStart) {
    sql += ' AND last_purchase_date >= ?';
    params.push(filters.lastPurchaseStart);
  }

  if (filters.lastPurchaseEnd) {
    sql += ' AND last_purchase_date <= ?';
    params.push(filters.lastPurchaseEnd + ' 23:59:59');
  }

  if (filters.tag) {
    const tagRows = db.prepare('SELECT DISTINCT customer_id FROM customer_tags WHERE tag_name LIKE ?').all(`%${filters.tag}%`);
    const taggedCustomerIds = tagRows.map(r => r.customer_id);
    if (taggedCustomerIds.length === 0) {
      return { customers: [], total: 0, page: filters.page || 1, pageSize: filters.pageSize || 20 };
    }
    const placeholders = taggedCustomerIds.map(() => '?').join(',');
    sql += ` AND id IN (${placeholders})`;
    params.push(...taggedCustomerIds);
  }

  const sortField = filters.sortBy || 'customer_value';
  const sortOrder = filters.sortOrder === 'asc' ? 'ASC' : 'DESC';
  sql += ` ORDER BY ${sortField} ${sortOrder}`;

  const countSql = `SELECT COUNT(*) as count FROM customers WHERE 1=1`;
  const countParams = [...params];
  
  let total = 0;
  const allRows = db.prepare(sql).all(...params);
  total = allRows.length;

  let customers = allRows;
  if (filters.page && filters.pageSize) {
    const offset = (filters.page - 1) * filters.pageSize;
    customers = allRows.slice(offset, offset + parseInt(filters.pageSize));
  } else if (filters.limit) {
    customers = allRows.slice(0, parseInt(filters.limit));
  }

  const customerIds = customers.map(c => c.id);
  let tagsMap = {};
  if (customerIds.length > 0) {
    const placeholders = customerIds.map(() => '?').join(',');
    const allTags = db.prepare(`SELECT * FROM customer_tags WHERE customer_id IN (${placeholders})`).all(...customerIds);
    for (const tag of allTags) {
      if (!tagsMap[tag.customer_id]) tagsMap[tag.customer_id] = [];
      tagsMap[tag.customer_id].push(tag.tag_name);
    }
  }

  const result = customers.map(c => ({
    ...c,
    tags: tagsMap[c.id] ? tagsMap[c.id].join(',') : ''
  }));

  return {
    customers: result,
    total,
    page: filters.page || 1,
    pageSize: filters.pageSize || total
  };
}

function getCustomerLifecycle(customerId) {
  const customer = db.prepare('SELECT * FROM customers WHERE id = ?').get(customerId);
  if (!customer) return null;

  const transactions = db.prepare(`
    SELECT * FROM transactions 
    WHERE customer_id = ? 
    ORDER BY purchase_date ASC
  `).all(customerId);

  const interactions = db.prepare(`
    SELECT * FROM interactions 
    WHERE customer_id = ? 
    ORDER BY created_at ASC
  `).all(customerId);

  const tags = db.prepare(`
    SELECT * FROM customer_tags 
    WHERE customer_id = ? 
    ORDER BY updated_at DESC
  `).all(customerId);

  const alerts = db.prepare(`
    SELECT * FROM alerts 
    WHERE customer_id = ? 
    ORDER BY created_at DESC
  `).all(customerId);

  const rfmHistory = db.prepare(`
    SELECT * FROM rfm_scores 
    WHERE customer_id = ? 
    ORDER BY calculated_at ASC
  `).all(customerId);

  const timeline = [];

  for (const t of transactions) {
    timeline.push({
      type: 'transaction',
      date: t.purchase_date,
      title: `订单 ${t.order_no}`,
      description: `消费 ¥${t.total_amount}`,
      data: t
    });
  }

  for (const i of interactions) {
    timeline.push({
      type: 'interaction',
      date: i.created_at,
      title: `${i.channel} ${i.type}`,
      description: i.content ? i.content.substring(0, 50) + '...' : '',
      data: i
    });
  }

  for (const a of alerts) {
    timeline.push({
      type: 'alert',
      date: a.created_at,
      title: `预警：${a.title}`,
      description: a.description,
      data: a
    });
  }

  timeline.sort((a, b) => new Date(b.date) - new Date(a.date));

  return {
    customer,
    transactions,
    interactions,
    tags,
    alerts,
    rfmHistory,
    timeline
  };
}

function exportCustomersToExcel(customerIds, options = {}) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'CDP System';
  workbook.created = new Date();

  const basicSheet = workbook.addWorksheet('客户基础信息');
  basicSheet.columns = [
    { header: '统一ID', key: 'unified_id', width: 18 },
    { header: '姓名', key: 'name', width: 12 },
    { header: '邮箱', key: 'email', width: 25 },
    { header: '手机', key: 'phone', width: 15 },
    { header: '性别', key: 'gender', width: 8 },
    { header: '年龄', key: 'age', width: 8 },
    { header: '区域', key: 'region', width: 12 },
    { header: '行业', key: 'industry', width: 12 },
    { header: '公司', key: 'company', width: 20 },
    { header: '职位', key: 'position', width: 12 }
  ];

  const valueSheet = workbook.addWorksheet('客户价值');
  valueSheet.columns = [
    { header: '统一ID', key: 'unified_id', width: 18 },
    { header: '姓名', key: 'name', width: 12 },
    { header: '总消费', key: 'total_spent', width: 12 },
    { header: '订单数', key: 'order_count', width: 10 },
    { header: '客户价值', key: 'customer_value', width: 12 },
    { header: 'RFM评分', key: 'rfm_score', width: 10 },
    { header: '忠诚度', key: 'loyalty_level', width: 10 },
    { header: '流失风险', key: 'churn_risk', width: 10 },
    { header: '生命周期', key: 'lifecycle_stage', width: 12 },
    { header: '首次购买', key: 'first_purchase_date', width: 20 },
    { header: '最近购买', key: 'last_purchase_date', width: 20 }
  ];

  const tagSheet = workbook.addWorksheet('客户标签');
  tagSheet.columns = [
    { header: '统一ID', key: 'unified_id', width: 18 },
    { header: '姓名', key: 'name', width: 12 },
    { header: '标签名称', key: 'tag_name', width: 20 },
    { header: '标签类别', key: 'tag_category', width: 15 },
    { header: '标签值', key: 'tag_value', width: 15 },
    { header: '得分', key: 'score', width: 10 }
  ];

  const transactionSheet = workbook.addWorksheet('交易记录');
  transactionSheet.columns = [
    { header: '订单号', key: 'order_no', width: 20 },
    { header: '客户ID', key: 'unified_id', width: 18 },
    { header: '客户姓名', key: 'customer_name', width: 12 },
    { header: '金额', key: 'total_amount', width: 12 },
    { header: '状态', key: 'status', width: 10 },
    { header: '购买日期', key: 'purchase_date', width: 20 },
    { header: '渠道', key: 'channel', width: 10 },
    { header: '区域', key: 'region', width: 12 }
  ];

  const loyaltyNames = { platinum: '铂金', gold: '黄金', silver: '白银', bronze: '青铜', new: '新客户' };
  const lifecycleNames = {
    acquisition: '获客期',
    new: '新客户',
    active: '活跃期',
    growth: '成长期',
    loyal: '忠诚期',
    at_risk: '风险期',
    churned: '流失期'
  };

  const placeholders = customerIds.map(() => '?').join(',');
  const customers = db.prepare(`SELECT * FROM customers WHERE id IN (${placeholders})`).all(...customerIds);

  for (const cust of customers) {
    basicSheet.addRow({
      unified_id: cust.unified_id,
      name: cust.name,
      email: cust.email,
      phone: cust.phone,
      gender: cust.gender === 'male' ? '男' : cust.gender === 'female' ? '女' : '',
      age: cust.age,
      region: cust.region,
      industry: cust.industry,
      company: cust.company,
      position: cust.position
    });

    valueSheet.addRow({
      unified_id: cust.unified_id,
      name: cust.name,
      total_spent: cust.total_spent,
      order_count: cust.order_count,
      customer_value: cust.customer_value,
      rfm_score: cust.rfm_score,
      loyalty_level: loyaltyNames[cust.loyalty_level] || cust.loyalty_level,
      churn_risk: `${cust.churn_risk}%`,
      lifecycle_stage: lifecycleNames[cust.lifecycle_stage] || cust.lifecycle_stage,
      first_purchase_date: cust.first_purchase_date,
      last_purchase_date: cust.last_purchase_date
    });

    const tags = db.prepare('SELECT * FROM customer_tags WHERE customer_id = ?').all(cust.id);
    for (const tag of tags) {
      tagSheet.addRow({
        unified_id: cust.unified_id,
        name: cust.name,
        tag_name: tag.tag_name,
        tag_category: tag.tag_category,
        tag_value: tag.tag_value,
        score: tag.score
      });
    }

    const transactions = db.prepare('SELECT * FROM transactions WHERE customer_id = ?').all(cust.id);
    for (const trans of transactions) {
      transactionSheet.addRow({
        order_no: trans.order_no,
        unified_id: cust.unified_id,
        customer_name: cust.name,
        total_amount: trans.total_amount,
        status: trans.status,
        purchase_date: trans.purchase_date,
        channel: trans.channel,
        region: trans.region
      });
    }
  }

  const timestamp = Date.now();
  const filePath = path.join(exportDir, `customer_export_${timestamp}.xlsx`);
  
  return workbook.xlsx.writeFile(filePath).then(() => ({
    filePath,
    fileName: `客户数据导出_${new Date().toISOString().split('T')[0]}.xlsx`,
    customerCount: customers.length
  }));
}

function getCustomerListSummary() {
  const allCustomers = db.prepare('SELECT * FROM customers').all();
  const total = allCustomers.length;
  
  const countByField = (field) => {
    const counts = {};
    for (const c of allCustomers) {
      const val = c[field];
      if (val !== null && val !== undefined && val !== '') {
        counts[val] = (counts[val] || 0) + 1;
      }
    }
    return Object.entries(counts)
      .map(([value, count]) => ({ [field]: value, count }))
      .sort((a, b) => b.count - a.count);
  };

  const regions = countByField('region');
  const industries = countByField('industry');
  const loyaltyLevels = countByField('loyalty_level');
  const lifecycleStages = countByField('lifecycle_stage');

  return {
    total,
    regions,
    industries,
    loyaltyLevels,
    lifecycleStages
  };
}

module.exports = {
  searchCustomers,
  getCustomerLifecycle,
  exportCustomersToExcel,
  getCustomerListSummary
};
