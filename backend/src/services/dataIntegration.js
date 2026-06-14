const { v4: uuidv4 } = require('uuid');
const crypto = require('crypto');
const _ = require('lodash');
const { db } = require('../database/init');

function generateUnifiedId(customerData) {
  const identifiers = [];
  if (customerData.email) identifiers.push(customerData.email.toLowerCase());
  if (customerData.phone) identifiers.push(customerData.phone.replace(/\D/g, ''));
  if (customerData.name) identifiers.push(customerData.name.trim());
  if (customerData.company) identifiers.push(customerData.company.trim());
  
  const hashBase = identifiers.join('|').toLowerCase();
  const hash = crypto.createHash('md5').update(hashBase).digest('hex');
  return `CID_${hash.substring(0, 12).toUpperCase()}`;
}

function calculateSimilarity(cust1, cust2) {
  let score = 0;
  
  if (cust1.email && cust2.email && cust1.email.toLowerCase() === cust2.email.toLowerCase()) {
    score += 40;
  }
  
  if (cust1.phone && cust2.phone) {
    const p1 = cust1.phone.replace(/\D/g, '');
    const p2 = cust2.phone.replace(/\D/g, '');
    if (p1 === p2) score += 35;
  }
  
  if (cust1.name && cust2.name && cust1.name === cust2.name) {
    score += 15;
  }
  
  if (cust1.company && cust2.company && cust1.company === cust2.company) {
    score += 10;
  }
  
  return score;
}

function findMatchingCustomer(sourceData) {
  const allCustomers = db.prepare('SELECT * FROM customers').all();
  
  for (const cust of allCustomers) {
    const similarity = calculateSimilarity(sourceData, cust);
    if (similarity >= 50) {
      return cust;
    }
    
    if (sourceData.email && cust.email && sourceData.email.toLowerCase() === cust.email.toLowerCase()) {
      return cust;
    }
    
    if (sourceData.phone && cust.phone) {
      const p1 = sourceData.phone.replace(/\D/g, '');
      const p2 = cust.phone.replace(/\D/g, '');
      if (p1 === p2 && p1.length >= 7) return cust;
    }
  }
  
  return null;
}

function mergeCustomerData(existing, newData) {
  const merged = { ...existing };
  
  const priority = ['name', 'email', 'phone', 'gender', 'age', 'industry', 'region', 'company', 'position'];
  
  for (const field of priority) {
    if (newData[field] && !existing[field]) {
      merged[field] = newData[field];
    }
  }
  
  merged.updated_at = new Date().toISOString();
  
  return merged;
}

function ingestFromCRM(crmData) {
  const results = [];
  
  for (const sourceCust of crmData) {
    const sourceRecord = db.prepare(
      'SELECT * FROM data_sources WHERE source_type = ? AND source_customer_id = ?'
    ).get('crm', sourceCust.customer_id || sourceCust.id);
    
    let customer;
    let isNew = false;
    
    const normalizedData = {
      name: sourceCust.name,
      email: sourceCust.email,
      phone: sourceCust.phone,
      gender: sourceCust.gender,
      age: sourceCust.age,
      industry: sourceCust.industry,
      region: sourceCust.region,
      company: sourceCust.company,
      position: sourceCust.position
    };
    
    if (sourceRecord && sourceRecord.unified_customer_id) {
      customer = db.prepare('SELECT * FROM customers WHERE unified_id = ?').get(sourceRecord.unified_customer_id);
      if (customer) {
        const merged = mergeCustomerData(customer, normalizedData);
        db.prepare(`
          UPDATE customers SET 
            name = ?, email = ?, phone = ?, gender = ?, age = ?, 
            industry = ?, region = ?, company = ?, position = ?, updated_at = ?
          WHERE id = ?
        `).run(
          merged.name, merged.email, merged.phone, merged.gender, merged.age,
          merged.industry, merged.region, merged.company, merged.position,
          merged.updated_at, customer.id
        );
        customer = db.prepare('SELECT * FROM customers WHERE id = ?').get(customer.id);
      }
    } else {
      const existingCustomer = findMatchingCustomer(normalizedData);
      
      if (existingCustomer) {
        const merged = mergeCustomerData(existingCustomer, normalizedData);
        db.prepare(`
          UPDATE customers SET 
            name = ?, email = ?, phone = ?, gender = ?, age = ?, 
            industry = ?, region = ?, company = ?, position = ?, updated_at = ?
          WHERE id = ?
        `).run(
          merged.name, merged.email, merged.phone, merged.gender, merged.age,
          merged.industry, merged.region, merged.company, merged.position,
          merged.updated_at, existingCustomer.id
        );
        customer = db.prepare('SELECT * FROM customers WHERE id = ?').get(existingCustomer.id);
      } else {
        const unifiedId = generateUnifiedId(normalizedData);
        const customerId = uuidv4();
        
        db.prepare(`
          INSERT INTO customers (id, unified_id, name, email, phone, gender, age, industry, region, company, position)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          customerId, unifiedId, normalizedData.name, normalizedData.email,
          normalizedData.phone, normalizedData.gender, normalizedData.age,
          normalizedData.industry, normalizedData.region, normalizedData.company,
          normalizedData.position
        );
        
        customer = db.prepare('SELECT * FROM customers WHERE id = ?').get(customerId);
        isNew = true;
      }
      
      if (sourceRecord) {
        db.prepare('UPDATE data_sources SET unified_customer_id = ?, last_sync_at = datetime(?) WHERE id = ?')
          .run(customer.unified_id, new Date().toISOString(), sourceRecord.id);
      } else {
        db.prepare(`
          INSERT INTO data_sources (source_type, source_customer_id, unified_customer_id, raw_data, last_sync_at)
          VALUES (?, ?, ?, ?, datetime(?))
        `).run('crm', sourceCust.customer_id || sourceCust.id, customer.unified_id, JSON.stringify(sourceCust), new Date().toISOString());
      }
    }
    
    results.push({ customer, isNew, source: 'crm' });
  }
  
  return results;
}

function ingestFromOrders(ordersData) {
  const results = [];
  
  for (const order of ordersData) {
    let customer;
    
    const sourceRecord = db.prepare(
      'SELECT * FROM data_sources WHERE source_type = ? AND source_customer_id = ?'
    ).get('order', order.customer_id || order.buyer_id);
    
    const customerData = {
      name: order.customer_name || order.buyer_name,
      email: order.customer_email,
      phone: order.customer_phone,
      region: order.region
    };
    
    if (sourceRecord && sourceRecord.unified_customer_id) {
      customer = db.prepare('SELECT * FROM customers WHERE unified_id = ?').get(sourceRecord.unified_customer_id);
    }
    
    if (!customer) {
      customer = findMatchingCustomer(customerData);
    }
    
    if (!customer) {
      const unifiedId = generateUnifiedId(customerData);
      const customerId = uuidv4();
      
      db.prepare(`
        INSERT INTO customers (id, unified_id, name, email, phone, region)
        VALUES (?, ?, ?, ?, ?, ?)
      `).run(customerId, unifiedId, customerData.name, customerData.email, customerData.phone, customerData.region);
      
      customer = db.prepare('SELECT * FROM customers WHERE id = ?').get(customerId);
    }
    
    if (sourceRecord) {
      db.prepare('UPDATE data_sources SET unified_customer_id = ?, last_sync_at = datetime(?) WHERE id = ?')
        .run(customer.unified_id, new Date().toISOString(), sourceRecord.id);
    } else {
      db.prepare(`
        INSERT INTO data_sources (source_type, source_customer_id, unified_customer_id, raw_data, last_sync_at)
        VALUES (?, ?, ?, ?, datetime(?))
      `).run('order', order.customer_id || order.buyer_id, customer.unified_id, JSON.stringify(order), new Date().toISOString());
    }
    
    const existingOrder = db.prepare('SELECT * FROM transactions WHERE order_no = ?').get(order.order_no || order.id);
    
    if (!existingOrder) {
      const transactionId = uuidv4();
      const productList = order.items || order.products || [];
      
      db.prepare(`
        INSERT INTO transactions (id, customer_id, order_no, total_amount, status, product_list, purchase_date, channel, region)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        transactionId, customer.id, order.order_no || order.id,
        order.total_amount || order.amount, order.status || 'completed',
        JSON.stringify(productList), order.purchase_date || order.created_at,
        order.channel || 'online', order.region || customer.region
      );
      
      results.push({ customer, orderId: transactionId, isNew: true });
    } else {
      results.push({ customer, orderId: existingOrder.id, isNew: false });
    }
  }
  
  return results;
}

function ingestFromCustomerService(csData) {
  const results = [];
  
  for (const record of csData) {
    let customer;
    
    const customerData = {
      name: record.customer_name,
      email: record.customer_email,
      phone: record.customer_phone
    };
    
    customer = findMatchingCustomer(customerData);
    
    if (!customer) {
      const unifiedId = generateUnifiedId(customerData);
      const customerId = uuidv4();
      
      db.prepare(`
        INSERT INTO customers (id, unified_id, name, email, phone)
        VALUES (?, ?, ?, ?, ?)
      `).run(customerId, unifiedId, customerData.name, customerData.email, customerData.phone);
      
      customer = db.prepare('SELECT * FROM customers WHERE id = ?').get(customerId);
    }
    
    const interactionId = uuidv4();
    const sentiment = analyzeSentiment(record.content || record.message);
    
    db.prepare(`
      INSERT INTO interactions (id, customer_id, type, channel, content, sentiment, sentiment_score, is_complaint, source)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      interactionId, customer.id, record.type || record.interaction_type || 'support',
      record.channel || 'cs_system', record.content || record.message,
      sentiment.label, sentiment.score, record.is_complaint ? 1 : 0, 'customer_service'
    );
    
    results.push({ customer, interactionId, sentiment: sentiment.label });
  }
  
  return results;
}

function ingestFromSocialMedia(socialData) {
  const results = [];
  
  for (const post of socialData) {
    let customer;
    
    const customerData = {
      name: post.username || post.user_name,
      email: post.email
    };
    
    customer = findMatchingCustomer(customerData);
    
    if (!customer) {
      const unifiedId = generateUnifiedId(customerData);
      const customerId = uuidv4();
      
      db.prepare(`
        INSERT INTO customers (id, unified_id, name)
        VALUES (?, ?, ?)
      `).run(customerId, unifiedId, customerData.name);
      
      customer = db.prepare('SELECT * FROM customers WHERE id = ?').get(customerId);
    }
    
    const interactionId = uuidv4();
    const sentiment = analyzeSentiment(post.content || post.message || post.comment);
    
    db.prepare(`
      INSERT INTO interactions (id, customer_id, type, channel, content, sentiment, sentiment_score, is_complaint, source)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      interactionId, customer.id, post.type || 'social_mention',
      post.platform || post.channel, post.content || post.message || post.comment,
      sentiment.label, sentiment.score, post.is_complaint ? 1 : 0, 'social_media'
    );
    
    results.push({ customer, interactionId, sentiment: sentiment.label });
  }
  
  return results;
}

function analyzeSentiment(text) {
  if (!text) return { label: 'neutral', score: 0.5 };
  
  const positiveWords = ['好', '棒', '满意', '喜欢', '优秀', '感谢', '赞', '不错', '完美', '推荐', '好评', 'great', 'good', 'excellent', 'love', 'amazing', 'thank', 'best'];
  const negativeWords = ['差', '烂', '糟糕', '不满', '投诉', '问题', '故障', '坏', '失望', '退款', '差劲', 'bad', 'terrible', 'awful', 'hate', 'worst', 'problem', 'complaint'];
  
  let positiveCount = 0;
  let negativeCount = 0;
  const lowerText = text.toLowerCase();
  
  for (const word of positiveWords) {
    if (lowerText.includes(word)) positiveCount++;
  }
  
  for (const word of negativeWords) {
    if (lowerText.includes(word)) negativeCount++;
  }
  
  const total = positiveCount + negativeCount;
  if (total === 0) return { label: 'neutral', score: 0.5 };
  
  const score = positiveCount / total;
  
  let label;
  if (score >= 0.7) label = 'positive';
  else if (score <= 0.3) label = 'negative';
  else label = 'neutral';
  
  return { label, score };
}

function runDataIntegration() {
  console.log('Starting daily data integration...');
  
  const crmData = generateMockCRMData();
  const ordersData = generateMockOrdersData();
  const csData = generateMockCSData();
  const socialData = generateMockSocialData();
  
  const crmResults = ingestFromCRM(crmData);
  const orderResults = ingestFromOrders(ordersData);
  const csResults = ingestFromCustomerService(csData);
  const socialResults = ingestFromSocialMedia(socialData);
  
  console.log(`CRM: ${crmResults.length} customers processed`);
  console.log(`Orders: ${orderResults.length} orders processed`);
  console.log(`Customer Service: ${csResults.length} interactions processed`);
  console.log(`Social Media: ${socialResults.length} interactions processed`);
  
  return { crmResults, orderResults, csResults, socialResults };
}

function generateMockCRMData() {
  const industries = ['互联网', '金融', '教育', '医疗', '制造业', '零售', '咨询', '科技'];
  const regions = ['北京', '上海', '广州', '深圳', '杭州', '成都', '武汉', '南京', '西安', '重庆'];
  const positions = ['经理', '总监', '主管', '专员', 'CEO', 'CTO', '市场经理', '采购经理'];
  
  const customers = [];
  for (let i = 1; i <= 20; i++) {
    customers.push({
      customer_id: `CRM${1000 + i}`,
      name: `客户${i}`,
      email: `customer${i}@example.com`,
      phone: `138${String(10000000 + i).padStart(8, '0')}`,
      gender: i % 3 === 0 ? 'female' : 'male',
      age: 25 + (i % 30),
      industry: industries[i % industries.length],
      region: regions[i % regions.length],
      company: `${industries[i % industries.length]}公司${i}`,
      position: positions[i % positions.length]
    });
  }
  return customers;
}

function generateMockOrdersData() {
  const orders = [];
  for (let i = 1; i <= 50; i++) {
    const customerIdx = (i % 20) + 1;
    const daysAgo = Math.floor(Math.random() * 365);
    const date = new Date();
    date.setDate(date.getDate() - daysAgo);
    
    orders.push({
      order_no: `ORD${2024000 + i}`,
      customer_id: `CUST${customerIdx}`,
      customer_name: `客户${customerIdx}`,
      customer_email: `customer${customerIdx}@example.com`,
      total_amount: Math.floor(Math.random() * 10000) + 100,
      status: i % 10 === 0 ? 'refunded' : 'completed',
      purchase_date: date.toISOString(),
      channel: i % 3 === 0 ? 'offline' : 'online',
      region: ['北京', '上海', '广州', '深圳', '杭州'][customerIdx % 5],
      items: [
        { product_id: `P${100 + (i % 10)}`, product_name: `产品${i % 10}`, quantity: 1 + Math.floor(Math.random() * 3) }
      ]
    });
  }
  return orders;
}

function generateMockCSData() {
  const records = [];
  const contents = [
    '产品质量很好，非常满意',
    '物流太慢了，希望能改进',
    '客服态度不错，问题已经解决',
    '申请退款，对商品不满意',
    '咨询产品使用方法',
    '建议增加更多功能',
    '售后服务很棒',
    '遇到技术问题，需要帮助',
    '对这次购物体验很失望',
    '感谢客服的耐心解答'
  ];
  
  for (let i = 1; i <= 30; i++) {
    const customerIdx = (i % 20) + 1;
    const daysAgo = Math.floor(Math.random() * 180);
    const date = new Date();
    date.setDate(date.getDate() - daysAgo);
    
    records.push({
      ticket_id: `CS${3000 + i}`,
      customer_name: `客户${customerIdx}`,
      customer_email: `customer${customerIdx}@example.com`,
      type: i % 3 === 0 ? 'complaint' : 'inquiry',
      channel: i % 2 === 0 ? 'phone' : 'chat',
      content: contents[i % contents.length],
      is_complaint: i % 4 === 0,
      created_at: date.toISOString()
    });
  }
  return records;
}

function generateMockSocialData() {
  const posts = [];
  const contents = [
    '刚收到产品，感觉不错！',
    '用了一个月了，来评价一下',
    '强烈推荐这款产品',
    '有点小问题，但总体可以',
    '体验很差，不建议购买',
    '客服响应很快',
    '价格有点贵，但值这个价',
    '希望能出更多颜色选择',
    '已经是老顾客了，一直支持',
    '第一次买，试试看'
  ];
  const platforms = ['weibo', 'wechat', 'xiaohongshu', 'douyin', 'zhihu'];
  
  for (let i = 1; i <= 25; i++) {
    const customerIdx = (i % 20) + 1;
    const daysAgo = Math.floor(Math.random() * 90);
    const date = new Date();
    date.setDate(date.getDate() - daysAgo);
    
    posts.push({
      post_id: `SOC${5000 + i}`,
      user_name: `用户${customerIdx}`,
      platform: platforms[i % platforms.length],
      content: contents[i % contents.length],
      is_complaint: i % 5 === 0,
      created_at: date.toISOString()
    });
  }
  return posts;
}

module.exports = {
  generateUnifiedId,
  findMatchingCustomer,
  mergeCustomerData,
  ingestFromCRM,
  ingestFromOrders,
  ingestFromCustomerService,
  ingestFromSocialMedia,
  runDataIntegration,
  analyzeSentiment
};
