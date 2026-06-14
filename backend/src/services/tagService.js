const moment = require('moment');
const { db } = require('../database/init');

function generateCustomerTags(customerId) {
  const customer = db.prepare('SELECT * FROM customers WHERE id = ?').get(customerId);
  if (!customer) return [];

  const tags = [];

  tags.push(...getValueTags(customer));
  tags.push(...getBehaviorTags(customer, customerId));
  tags.push(...getDemographicTags(customer));
  tags.push(...getEngagementTags(customerId));
  tags.push(...getPreferenceTags(customer, customerId));

  for (const tag of tags) {
    addOrUpdateTag(customerId, tag.name, tag.category, tag.value, tag.score);
  }

  return tags;
}

function addOrUpdateTag(customerId, tagName, category, value, score = null) {
  const existing = db.prepare(
    'SELECT * FROM customer_tags WHERE customer_id = ? AND tag_name = ?'
  ).get(customerId, tagName);

  if (existing) {
    db.prepare(`
      UPDATE customer_tags SET tag_value = ?, tag_category = ?, score = ?, updated_at = datetime('now')
      WHERE customer_id = ? AND tag_name = ?
    `).run(value, category, score, customerId, tagName);
  } else {
    db.prepare(`
      INSERT INTO customer_tags (customer_id, tag_name, tag_category, tag_value, score)
      VALUES (?, ?, ?, ?, ?)
    `).run(customerId, tagName, category, value, score);
  }
}

function getValueTags(customer) {
  const tags = [];
  
  tags.push({
    name: '价值等级',
    category: '价值',
    value: customer.loyalty_level || 'new',
    score: customer.rfm_score
  });

  if (customer.customer_value >= 20000) {
    tags.push({ name: '高价值客户', category: '价值', value: '是', score: customer.customer_value });
  } else if (customer.customer_value >= 5000) {
    tags.push({ name: '中价值客户', category: '价值', value: '是', score: customer.customer_value });
  } else {
    tags.push({ name: '低价值客户', category: '价值', value: '是', score: customer.customer_value });
  }

  if (customer.churn_risk >= 70) {
    tags.push({ name: '高流失风险', category: '风险', value: '是', score: customer.churn_risk });
  } else if (customer.churn_risk >= 40) {
    tags.push({ name: '中流失风险', category: '风险', value: '是', score: customer.churn_risk });
  }

  return tags;
}

function getBehaviorTags(customer, customerId) {
  const tags = [];

  if (customer.order_count >= 10) {
    tags.push({ name: '高频购买', category: '行为', value: '是', score: customer.order_count });
  } else if (customer.order_count >= 3) {
    tags.push({ name: '中频购买', category: '行为', value: '是', score: customer.order_count });
  } else if (customer.order_count > 0) {
    tags.push({ name: '低频购买', category: '行为', value: '是', score: customer.order_count });
  }

  const transactions = db.prepare(
    "SELECT purchase_date FROM transactions WHERE customer_id = ? AND status = 'completed' ORDER BY purchase_date"
  ).all(customerId);

  if (transactions.length > 0) {
    const firstPurchase = moment(transactions[0].purchase_date);
    const now = moment();
    const customerAgeMonths = now.diff(firstPurchase, 'months');

    if (customerAgeMonths >= 12) {
      tags.push({ name: '长期客户', category: '行为', value: '是', score: customerAgeMonths });
    } else if (customerAgeMonths >= 6) {
      tags.push({ name: '中期客户', category: '行为', value: '是', score: customerAgeMonths });
    } else {
      tags.push({ name: '新客户', category: '行为', value: '是', score: customerAgeMonths });
    }

    const activeHours = getActiveHours(customerId);
    if (activeHours.morning) {
      tags.push({ name: '上午活跃', category: '行为', value: '是', score: activeHours.morning });
    }
    if (activeHours.afternoon) {
      tags.push({ name: '下午活跃', category: '行为', value: '是', score: activeHours.afternoon });
    }
    if (activeHours.evening) {
      tags.push({ name: '晚上活跃', category: '行为', value: '是', score: activeHours.evening });
    }
  }

  return tags;
}

function getActiveHours(customerId) {
  const interactions = db.prepare(
    "SELECT created_at FROM interactions WHERE customer_id = ?"
  ).all(customerId);

  const transactions = db.prepare(
    "SELECT purchase_date FROM transactions WHERE customer_id = ?"
  ).all(customerId);

  const times = [];
  for (const i of interactions) {
    times.push(moment(i.created_at).hour());
  }
  for (const t of transactions) {
    times.push(moment(t.purchase_date).hour());
  }

  const result = { morning: 0, afternoon: 0, evening: 0 };
  for (const hour of times) {
    if (hour >= 6 && hour < 12) result.morning++;
    else if (hour >= 12 && hour < 18) result.afternoon++;
    else result.evening++;
  }

  return result;
}

function getDemographicTags(customer) {
  const tags = [];

  if (customer.industry) {
    tags.push({ name: customer.industry, category: '行业', value: '是', score: null });
  }

  if (customer.region) {
    tags.push({ name: customer.region, category: '地域', value: '是', score: null });
  }

  if (customer.gender) {
    tags.push({ name: customer.gender === 'male' ? '男性' : '女性', category: '人口属性', value: '是', score: null });
  }

  if (customer.age) {
    let ageGroup = '';
    if (customer.age < 25) ageGroup = '年轻群体';
    else if (customer.age < 35) ageGroup = '青年群体';
    else if (customer.age < 45) ageGroup = '中年群体';
    else ageGroup = '成熟群体';
    
    tags.push({ name: ageGroup, category: '人口属性', value: '是', score: customer.age });
  }

  if (customer.company) {
    tags.push({ name: '企业客户', category: '客户类型', value: '是', score: null });
  } else {
    tags.push({ name: '个人客户', category: '客户类型', value: '是', score: null });
  }

  return tags;
}

function getEngagementTags(customerId) {
  const tags = [];

  const interactions = db.prepare(
    "SELECT type, sentiment, is_complaint FROM interactions WHERE customer_id = ?"
  ).all(customerId);

  const totalInteractions = interactions.length;
  
  if (totalInteractions >= 10) {
    tags.push({ name: '高互动', category: '互动', value: '是', score: totalInteractions });
  } else if (totalInteractions >= 3) {
    tags.push({ name: '中互动', category: '互动', value: '是', score: totalInteractions });
  } else if (totalInteractions > 0) {
    tags.push({ name: '低互动', category: '互动', value: '是', score: totalInteractions });
  }

  const positiveCount = interactions.filter(i => i.sentiment === 'positive').length;
  const negativeCount = interactions.filter(i => i.sentiment === 'negative').length;
  const complaintCount = interactions.filter(i => i.is_complaint === 1).length;

  if (totalInteractions > 0) {
    const positiveRate = positiveCount / totalInteractions;
    if (positiveRate >= 0.7) {
      tags.push({ name: '正面情感', category: '情感', value: '是', score: positiveRate * 100 });
    } else if (positiveRate <= 0.3) {
      tags.push({ name: '负面情感', category: '情感', value: '是', score: negativeCount / totalInteractions * 100 });
    }
  }

  if (complaintCount >= 3) {
    tags.push({ name: '投诉频发', category: '风险', value: '是', score: complaintCount });
  } else if (complaintCount > 0) {
    tags.push({ name: '有投诉记录', category: '风险', value: '是', score: complaintCount });
  }

  return tags;
}

function getPreferenceTags(customer, customerId) {
  const tags = [];

  const transactions = db.prepare(
    "SELECT product_list FROM transactions WHERE customer_id = ? AND status = 'completed'"
  ).all(customerId);

  const productCategories = {};
  for (const t of transactions) {
    let products = [];
    try {
      products = JSON.parse(t.product_list);
    } catch (e) {
      continue;
    }
    for (const p of products) {
      const cat = p.product_category || p.category || '其他';
      productCategories[cat] = (productCategories[cat] || 0) + (p.quantity || 1);
    }
  }

  const sortedCats = Object.entries(productCategories).sort((a, b) => b[1] - a[1]);
  for (let i = 0; i < Math.min(3, sortedCats.length); i++) {
    tags.push({ 
      name: `${sortedCats[i][0]}偏好`, 
      category: '需求偏好', 
      value: '是', 
      score: sortedCats[i][1] 
    });
  }

  const channels = db.prepare(`
    SELECT channel, COUNT(*) as count 
    FROM transactions 
    WHERE customer_id = ? AND status = 'completed'
    GROUP BY channel
  `).all(customerId);

  for (const ch of channels) {
    if (ch.channel !== undefined && ch.channel !== null && ch.channel !== '') {
      tags.push({ 
        name: `${ch.channel}渠道`, 
        category: '渠道偏好', 
        value: '是', 
        score: ch.count 
      });
    }
  }

  return tags;
}

function getCustomerTags(customerId) {
  return db.prepare(`
    SELECT id, tag_name, tag_category, tag_value, score, created_at, updated_at
    FROM customer_tags
    WHERE customer_id = ?
    ORDER BY tag_category, score DESC
  `).all(customerId);
}

function getTagsByCategory(customerId, category) {
  return db.prepare(`
    SELECT id, tag_name, tag_category, tag_value, score
    FROM customer_tags
    WHERE customer_id = ? AND tag_category = ?
    ORDER BY score DESC
  `).all(customerId, category);
}

function getTagCategories() {
  const categories = db.prepare(`
    SELECT DISTINCT tag_category 
    FROM customer_tags 
    WHERE tag_category IS NOT NULL
    ORDER BY tag_category
  `).all();
  
  return categories.map(c => c.tag_category);
}

function generateAllCustomerTags() {
  const customers = db.prepare('SELECT id FROM customers').all();
  const results = [];

  for (const cust of customers) {
    const tags = generateCustomerTags(cust.id);
    results.push({ customerId: cust.id, tagCount: tags.length });
  }

  console.log(`Generated tags for ${results.length} customers`);
  return results;
}

function getCustomer360Profile(customerId) {
  const customer = db.prepare('SELECT * FROM customers WHERE id = ?').get(customerId);
  if (!customer) return null;

  const tags = getCustomerTags(customerId);
  
  const transactions = db.prepare(`
    SELECT * FROM transactions 
    WHERE customer_id = ? 
    ORDER BY purchase_date DESC
    LIMIT 20
  `).all(customerId);

  const interactions = db.prepare(`
    SELECT * FROM interactions 
    WHERE customer_id = ? 
    ORDER BY created_at DESC
    LIMIT 20
  `).all(customerId);

  const recommendations = db.prepare(`
    SELECT * FROM recommendations 
    WHERE customer_id = ? 
    ORDER BY confidence_score DESC
    LIMIT 10
  `).all(customerId);

  const alerts = db.prepare(`
    SELECT * FROM alerts 
    WHERE customer_id = ? 
    ORDER BY created_at DESC
    LIMIT 10
  `).all(customerId);

  const dataSources = db.prepare(`
    SELECT source_type, source_customer_id, last_sync_at
    FROM data_sources
    WHERE unified_customer_id = ?
  `).all(customer.unified_id);

  const rfmHistory = db.prepare(`
    SELECT * FROM rfm_scores 
    WHERE customer_id = ? 
    ORDER BY calculated_at DESC
    LIMIT 12
  `).all(customerId);

  const tagsByCategory = {};
  for (const tag of tags) {
    const cat = tag.tag_category || '其他';
    if (!tagsByCategory[cat]) tagsByCategory[cat] = [];
    tagsByCategory[cat].push(tag);
  }

  return {
    basicInfo: customer,
    tags: tagsByCategory,
    transactions,
    interactions,
    recommendations,
    alerts,
    dataSources,
    rfmHistory
  };
}

module.exports = {
  generateCustomerTags,
  generateAllCustomerTags,
  getCustomerTags,
  getTagsByCategory,
  getTagCategories,
  getCustomer360Profile,
  addOrUpdateTag
};
