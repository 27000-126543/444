const { db } = require('../database/init');

function generateRecommendations(customerId) {
  const customer = db.prepare('SELECT * FROM customers WHERE id = ?').get(customerId);
  if (!customer) return [];

  const recommendations = [];

  const crossSellRecs = generateCrossSellRecommendations(customerId);
  recommendations.push(...crossSellRecs);

  const upSellRecs = generateUpSellRecommendations(customerId);
  recommendations.push(...upSellRecs);

  const personalizedRecs = generatePersonalizedRecommendations(customerId);
  recommendations.push(...personalizedRecs);

  db.prepare('DELETE FROM recommendations WHERE customer_id = ?').run(customerId);

  for (const rec of recommendations) {
    db.prepare(`
      INSERT INTO recommendations (customer_id, type, product_name, product_category, confidence_score, reason)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(
      customerId, rec.type, rec.productName, rec.category, 
      rec.confidence, rec.reason
    );
  }

  return recommendations;
}

function generateCrossSellRecommendations(customerId) {
  const transactions = db.prepare(`
    SELECT product_list FROM transactions 
    WHERE customer_id = ? AND status = 'completed'
  `).all(customerId);

  const purchasedProducts = new Set();
  for (const t of transactions) {
    let products = [];
    try {
      products = JSON.parse(t.product_list);
    } catch (e) {
      continue;
    }
    for (const p of products) {
      purchasedProducts.add(p.product_name || p.name);
    }
  }

  const associationRules = getAssociationRules();
  const recommendations = [];

  for (const rule of associationRules) {
    const antecedentPurchased = rule.antecedent.every(item => purchasedProducts.has(item));
    
    if (antecedentPurchased) {
      for (const consequent of rule.consequent) {
        if (!purchasedProducts.has(consequent)) {
          recommendations.push({
            type: 'cross_sell',
            productName: consequent,
            category: '关联商品',
            confidence: rule.confidence * 100,
            reason: `购买了${rule.antecedent.join('、')}的客户通常也会购买`
          });
        }
      }
    }
  }

  return recommendations.slice(0, 5);
}

function getAssociationRules() {
  const allTransactions = db.prepare(`
    SELECT product_list FROM transactions 
    WHERE status = 'completed'
  `).all();

  const productSets = [];
  for (const t of allTransactions) {
    let products = [];
    try {
      products = JSON.parse(t.product_list);
    } catch (e) {
      continue;
    }
    const productNames = products.map(p => p.product_name || p.name).filter(Boolean);
    if (productNames.length > 0) {
      productSets.push(new Set(productNames));
    }
  }

  const productPairs = {};
  const singleProducts = {};

  for (const set of productSets) {
    for (const product of set) {
      singleProducts[product] = (singleProducts[product] || 0) + 1;
      
      for (const other of set) {
        if (product !== other) {
          const key = [product, other].sort().join('|');
          productPairs[key] = (productPairs[key] || 0) + 1;
        }
      }
    }
  }

  const rules = [];
  for (const [key, count] of Object.entries(productPairs)) {
    const [a, b] = key.split('|');
    const confidenceA = count / singleProducts[a];
    const confidenceB = count / singleProducts[b];

    if (confidenceA >= 0.3 && singleProducts[a] >= 3) {
      rules.push({
        antecedent: [a],
        consequent: [b],
        confidence: confidenceA,
        support: count / productSets.length
      });
    }

    if (confidenceB >= 0.3 && singleProducts[b] >= 3) {
      rules.push({
        antecedent: [b],
        consequent: [a],
        confidence: confidenceB,
        support: count / productSets.length
      });
    }
  }

  rules.sort((a, b) => b.confidence - a.confidence);
  return rules.slice(0, 20);
}

function generateUpSellRecommendations(customerId) {
  const transactions = db.prepare(`
    SELECT total_amount, product_list FROM transactions 
    WHERE customer_id = ? AND status = 'completed'
    ORDER BY purchase_date DESC
  `).all(customerId);

  if (transactions.length === 0) return [];

  const avgOrderValue = transactions.reduce((sum, t) => sum + t.total_amount, 0) / transactions.length;
  const maxOrderValue = Math.max(...transactions.map(t => t.total_amount));

  const recommendations = [];
  const purchasedCategories = new Set();

  for (const t of transactions) {
    let products = [];
    try {
      products = JSON.parse(t.product_list);
    } catch (e) {
      continue;
    }
    for (const p of products) {
      if (p.product_category || p.category) {
        purchasedCategories.add(p.product_category || p.category);
      }
    }
  }

  const premiumProducts = [
    { name: '旗舰版套餐', category: '升级套餐', price: maxOrderValue * 1.5, reason: '基于您的购买历史推荐的高端版本' },
    { name: '专业服务包', category: '增值服务', price: avgOrderValue * 0.5, reason: '提升产品使用体验的专业服务' },
    { name: '延长保修服务', category: '售后保障', price: avgOrderValue * 0.3, reason: '为您的购买增添更多保障' }
  ];

  for (const product of premiumProducts) {
    const confidence = Math.min(95, 50 + (avgOrderValue / 1000) * 10);
    recommendations.push({
      type: 'up_sell',
      productName: product.name,
      category: product.category,
      confidence,
      reason: product.reason
    });
  }

  return recommendations;
}

function generatePersonalizedRecommendations(customerId) {
  const customer = db.prepare('SELECT * FROM customers WHERE id = ?').get(customerId);
  const tags = db.prepare('SELECT * FROM customer_tags WHERE customer_id = ?').all(customerId);

  const recommendations = [];

  const preferenceTags = tags.filter(t => t.tag_category === '需求偏好');
  const industry = customer.industry;

  const industryRecommendations = {
    '互联网': [
      { name: '云服务套餐', category: '云计算', confidence: 85, reason: '基于您的互联网行业属性推荐' },
      { name: '开发者工具套件', category: '开发工具', confidence: 75, reason: '适合互联网企业技术团队' }
    ],
    '金融': [
      { name: '安全审计服务', category: '安全服务', confidence: 90, reason: '金融行业高安全需求推荐' },
      { name: '数据分析平台', category: '数据分析', confidence: 80, reason: '助力金融数据分析与决策' }
    ],
    '教育': [
      { name: '在线学习平台', category: '教育软件', confidence: 88, reason: '专为教育行业打造的解决方案' },
      { name: '智慧教室系统', category: '智能设备', confidence: 78, reason: '提升教学效率的智能设备' }
    ],
    '制造': [
      { name: '智能制造系统', category: '工业软件', confidence: 82, reason: '助力制造业数字化转型' },
      { name: '物联网解决方案', category: 'IoT', confidence: 75, reason: '制造业物联网应用推荐' }
    ]
  };

  if (industry && industryRecommendations[industry]) {
    for (const rec of industryRecommendations[industry]) {
      recommendations.push({
        type: 'personalized',
        productName: rec.name,
        category: rec.category,
        confidence: rec.confidence,
        reason: rec.reason
      });
    }
  }

  const generalRecommendations = [
    { name: '客户专属优惠礼包', category: '优惠活动', confidence: 90, reason: '为尊贵客户准备的专属优惠' },
    { name: 'VIP会员服务', category: '会员服务', confidence: 85, reason: '享受更多专属权益' }
  ];

  for (const rec of generalRecommendations) {
    recommendations.push({
      type: 'personalized',
      productName: rec.name,
      category: rec.category,
      confidence: rec.confidence,
      reason: rec.reason
    });
  }

  return recommendations.slice(0, 4);
}

function generateAllRecommendations() {
  const customers = db.prepare('SELECT id FROM customers').all();
  const results = [];

  for (const cust of customers) {
    const recs = generateRecommendations(cust.id);
    results.push({ customerId: cust.id, recommendationCount: recs.length });
  }

  console.log(`Generated recommendations for ${results.length} customers`);
  return results;
}

function getRecommendations(customerId, type = null) {
  let sql = 'SELECT * FROM recommendations WHERE customer_id = ?';
  const params = [customerId];

  if (type) {
    sql += ' AND type = ?';
    params.push(type);
  }

  sql += ' ORDER BY confidence_score DESC';

  return db.prepare(sql).all(...params);
}

function getRecommendationStats() {
  const byType = db.prepare(`
    SELECT type, COUNT(*) as count 
    FROM recommendations 
    GROUP BY type 
    ORDER BY count DESC
  `).all();

  const total = db.prepare('SELECT COUNT(*) as count FROM recommendations').get().count;
  const avgConfidence = db.prepare('SELECT AVG(confidence_score) as avg FROM recommendations').get().avg;

  return {
    total,
    avgConfidence: Math.round(avgConfidence * 10) / 10,
    byType
  };
}

module.exports = {
  generateRecommendations,
  generateAllRecommendations,
  getRecommendations,
  getRecommendationStats
};
