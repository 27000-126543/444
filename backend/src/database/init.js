const fs = require('fs');
const path = require('path');
const { v4: uuidv4 } = require('uuid');

const dataPath = path.join(__dirname, '../data/db.json');
const dataDir = path.dirname(dataPath);

let dbData = {
  customers: [],
  data_sources: [],
  transactions: [],
  interactions: [],
  customer_tags: [],
  rfm_scores: [],
  alerts: [],
  recommendations: [],
  reports: [],
  operation_logs: [],
  products: [],
  system_users: [],
  counters: {
    data_sources: 0,
    customer_tags: 0,
    rfm_scores: 0,
    recommendations: 0,
    operation_logs: 0,
    products: 0,
    system_users: 0
  }
};

function loadData() {
  if (fs.existsSync(dataPath)) {
    try {
      const content = fs.readFileSync(dataPath, 'utf-8');
      dbData = JSON.parse(content);
    } catch (e) {
      console.error('Failed to load database:', e.message);
    }
  }
}

function saveData() {
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }
  fs.writeFileSync(dataPath, JSON.stringify(dbData, null, 2));
}

class Statement {
  constructor(sql, params = []) {
    this.sql = sql;
    this.params = params;
  }

  run(...args) {
    const params = args.length === 1 && Array.isArray(args[0]) ? args[0] : args;
    return execute(this.sql, params);
  }

  get(...args) {
    const params = args.length === 1 && Array.isArray(args[0]) ? args[0] : args;
    const result = execute(this.sql, params);
    return result.rows && result.rows.length > 0 ? result.rows[0] : undefined;
  }

  all(...args) {
    const params = args.length === 1 && Array.isArray(args[0]) ? args[0] : args;
    const result = execute(this.sql, params);
    return result.rows || [];
  }
}

function prepare(sql) {
  return new Statement(sql);
}

function exec(sql) {
  const statements = sql.split(';').map(s => s.trim()).filter(s => s.length > 0);
  for (const stmt of statements) {
    execute(stmt, []);
  }
}

function execute(sql, params) {
  const trimmed = sql.trim().toUpperCase();
  const tableNameMatch = sql.match(/FROM\s+(\w+)|INTO\s+(\w+)|UPDATE\s+(\w+)/i);
  let tableName = '';
  if (tableNameMatch) {
    tableName = tableNameMatch[1] || tableNameMatch[2] || tableNameMatch[3] || '';
  }
  tableName = tableName.toLowerCase();

  if (trimmed.startsWith('SELECT')) {
    return executeSelect(sql, params, tableName);
  } else if (trimmed.startsWith('INSERT')) {
    return executeInsert(sql, params, tableName);
  } else if (trimmed.startsWith('UPDATE')) {
    return executeUpdate(sql, params, tableName);
  } else if (trimmed.startsWith('DELETE')) {
    return executeDelete(sql, params, tableName);
  } else if (trimmed.startsWith('CREATE') || trimmed.startsWith('DROP') || trimmed.startsWith('ALTER') || trimmed.startsWith('CREATE INDEX')) {
    return { changes: 0, rows: [] };
  } else if (trimmed.startsWith('PRAGMA')) {
    return { changes: 0, rows: [] };
  }

  return { changes: 0, rows: [] };
}

function executeSelect(sql, params, tableName) {
  const table = getTable(tableName);
  if (!table) return { rows: [] };

  let rows = [...table];

  const whereMatch = sql.match(/WHERE\s+(.*?)(ORDER\s+BY|LIMIT|OFFSET|GROUP\s+BY|HAVING|$)/is);
  if (whereMatch && whereMatch[1]) {
    const whereClause = whereMatch[1].trim();
    if (whereClause && whereClause.toUpperCase() !== 'WHERE') {
      rows = filterByWhere(rows, whereClause, params);
    }
  }

  const groupByMatch = sql.match(/GROUP\s+BY\s+(.*?)(ORDER\s+BY|LIMIT|OFFSET|HAVING|$)/is);
  const hasGroupBy = groupByMatch && groupByMatch[1];
  
  if (hasGroupBy) {
    const groupField = groupByMatch[1].trim().replace(/.*\./, '').toLowerCase();
    const groups = {};
    for (const row of rows) {
      const key = row[groupField];
      if (!groups[key]) groups[key] = [];
      groups[key].push(row);
    }
    
    const countMatch = sql.match(/COUNT\(\s*\*\s*\)/i);
    const avgMatch = sql.match(/AVG\(\s*([^)]+)\s*\)/i);
    const sumMatch = sql.match(/SUM\(\s*([^)]+)\s*\)/i);
    
    rows = Object.entries(groups).map(([key, groupRows]) => {
      const result = {};
      result[groupField] = key;
      
      if (countMatch) {
        result.count = groupRows.length;
      }
      if (avgMatch) {
        const field = avgMatch[1].replace(/.*\./, '').toLowerCase();
        const sum = groupRows.reduce((acc, r) => acc + (Number(r[field]) || 0), 0);
        result.avg_value = groupRows.length > 0 ? sum / groupRows.length : 0;
      }
      if (sumMatch) {
        const field = sumMatch[1].replace(/.*\./, '').toLowerCase();
        result.total_value = groupRows.reduce((acc, r) => acc + (Number(r[field]) || 0), 0);
      }
      
      return result;
    });
  } else if (sql.match(/SELECT\s+.*(COUNT|AVG|SUM|MIN|MAX)\s*\(/i)) {
    const countMatch = sql.match(/COUNT\(\s*\*\s*\)/i);
    const avgMatches = [...sql.matchAll(/AVG\(\s*([^)]+)\s*\)/gi)];
    const sumMatches = [...sql.matchAll(/SUM\(\s*([^)]+)\s*\)/gi)];
    
    const result = {};
    
    if (countMatch) {
      result.count = rows.length;
      result.total = rows.length;
    }
    
    for (const m of avgMatches) {
      const field = m[1].replace(/.*\./, '').toLowerCase();
      const sum = rows.reduce((acc, r) => acc + (Number(r[field]) || 0), 0);
      result.avg_value = rows.length > 0 ? sum / rows.length : 0;
      result[`avg_${field}`] = rows.length > 0 ? sum / rows.length : 0;
    }
    
    for (const m of sumMatches) {
      const field = m[1].replace(/.*\./, '').toLowerCase();
      const sum = rows.reduce((acc, r) => acc + (Number(r[field]) || 0), 0);
      result.total_value = sum;
      result[`sum_${field}`] = sum;
    }
    
    if (Object.keys(result).length > 0) {
      rows = [result];
    }
  }

  const orderByMatch = sql.match(/ORDER\s+BY\s+(.*?)(LIMIT|OFFSET|$)/is);
  if (orderByMatch && orderByMatch[1]) {
    const orderClause = orderByMatch[1].trim();
    const orderParts = orderClause.split(',').map(s => s.trim());
    rows.sort((a, b) => {
      for (const part of orderParts) {
        const [field, direction] = part.split(/\s+/);
        const dir = direction && direction.toUpperCase() === 'DESC' ? -1 : 1;
        const f = field.replace(/.*\./, '').toLowerCase();
        const valA = a[f];
        const valB = b[f];
        if (valA === undefined || valA === null) return 1;
        if (valB === undefined || valB === null) return -1;
        if (valA < valB) return -1 * dir;
        if (valA > valB) return 1 * dir;
      }
      return 0;
    });
  }

  const limitMatch = sql.match(/LIMIT\s+\?/i);
  let limit = null;
  let offset = 0;
  
  if (limitMatch) {
    const offsetMatch = sql.match(/OFFSET\s+\?/i);
    const paramIdxLimit = params.length - (offsetMatch ? 2 : 1);
    limit = Number(params[paramIdxLimit]) || 0;
    if (offsetMatch) {
      offset = Number(params[paramIdxLimit + 1]) || 0;
    }
  } else {
    const limitNumMatch = sql.match(/LIMIT\s+(\d+)/i);
    if (limitNumMatch) {
      limit = parseInt(limitNumMatch[1]);
      const offsetNumMatch = sql.match(/OFFSET\s+(\d+)/i);
      if (offsetNumMatch) {
        offset = parseInt(offsetNumMatch[1]);
      }
    }
  }
  
  if (limit !== null) {
    rows = rows.slice(offset, offset + limit);
  }

  return { rows };
}

function filterByWhere(rows, whereClause, params) {
  const conditions = whereClause.split(/\s+AND\s+/i).map(c => c.trim());
  
  return rows.filter(row => {
    let paramIndex = 0;
    for (const condition of conditions) {
      if (!evaluateCondition(row, condition, params, () => {
        const idx = paramIndex;
        paramIndex++;
        return idx;
      })) {
        return false;
      }
    }
    return true;
  });
}

function evaluateCondition(row, condition, params, getParamIndex) {
  condition = condition.trim();
  
  if (condition.includes('LIKE')) {
    const match = condition.match(/(\w+)\s+LIKE\s+\?/i);
    if (match) {
      const field = match[1].replace(/.*\./, '').toLowerCase();
      const paramIdx = getParamIndex();
      const pattern = params[paramIdx];
      const value = row[field] || '';
      const regex = new RegExp('^' + pattern.replace(/%/g, '.*').replace(/_/g, '.') + '$', 'i');
      return regex.test(String(value));
    }
  }

  if (condition.includes('IS NOT NULL')) {
    const match = condition.match(/(\w+)\s+IS\s+NOT\s+NULL/i);
    if (match) {
      const field = match[1].replace(/.*\./, '').toLowerCase();
      return row[field] != null && row[field] !== '';
    }
  }

  if (condition.includes('IS NULL')) {
    const match = condition.match(/(\w+)\s+IS\s+NULL/i);
    if (match) {
      const field = match[1].replace(/.*\./, '').toLowerCase();
      return row[field] == null || row[field] === '';
    }
  }

  const eqMatch = condition.match(/(\w+)\s*=\s*\?/i);
  if (eqMatch) {
    const field = eqMatch[1].replace(/.*\./, '').toLowerCase();
    const paramIdx = getParamIndex();
    return String(row[field]) === String(params[paramIdx]);
  }

  const gteMatch = condition.match(/(\w+)\s*>=\s*\?/i);
  if (gteMatch) {
    const field = gteMatch[1].replace(/.*\./, '').toLowerCase();
    const paramIdx = getParamIndex();
    return Number(row[field]) >= Number(params[paramIdx]);
  }

  const lteMatch = condition.match(/(\w+)\s*<=\s*\?/i);
  if (lteMatch) {
    const field = lteMatch[1].replace(/.*\./, '').toLowerCase();
    const paramIdx = getParamIndex();
    return Number(row[field]) <= Number(params[paramIdx]);
  }

  const gtMatch = condition.match(/(\w+)\s*>\s*\?/i);
  if (gtMatch) {
    const field = gtMatch[1].replace(/.*\./, '').toLowerCase();
    const paramIdx = getParamIndex();
    return Number(row[field]) > Number(params[paramIdx]);
  }

  const ltMatch = condition.match(/(\w+)\s*<\s*\?/i);
  if (ltMatch) {
    const field = ltMatch[1].replace(/.*\./, '').toLowerCase();
    const paramIdx = getParamIndex();
    return Number(row[field]) < Number(params[paramIdx]);
  }

  return true;
}

function executeInsert(sql, params, tableName) {
  const table = getTable(tableName);
  if (!table) return { changes: 0, lastInsertRowid: 0 };

  const valuesMatch = sql.match(/VALUES\s*\((.*?)\)/i);
  const columnsMatch = sql.match(/\(([^)]+)\)\s+VALUES/i);
  
  let columns = [];
  if (columnsMatch) {
    columns = columnsMatch[1].split(',').map(c => c.trim().toLowerCase());
  }

  const newRow = {};
  
  const hasIdColumn = columns.includes('id');
  const isAutoIncrement = ['data_sources', 'customer_tags', 'rfm_scores', 'recommendations', 'operation_logs', 'products', 'system_users'].includes(tableName);

  if (isAutoIncrement && !hasIdColumn) {
    dbData.counters[tableName] = (dbData.counters[tableName] || 0) + 1;
    newRow.id = dbData.counters[tableName];
  }

  let paramIndex = 0;
  for (let i = 0; i < columns.length; i++) {
    const col = columns[i];
    if (col === 'id' && isAutoIncrement) continue;
    
    let value;
    if (sql.includes('DATETIME') || sql.includes('datetime')) {
      value = new Date().toISOString();
    } else {
      value = params[paramIndex];
      paramIndex++;
    }
    newRow[col] = value;
  }

  if (!newRow.created_at && sql.toLowerCase().includes('default')) {
    newRow.created_at = new Date().toISOString();
  }
  if (!newRow.updated_at && tableName !== 'operation_logs' && tableName !== 'rfm_scores') {
    newRow.updated_at = new Date().toISOString();
  }

  table.push(newRow);
  saveData();

  return {
    changes: 1,
    lastInsertRowid: newRow.id,
    rows: [newRow]
  };
}

function executeUpdate(sql, params, tableName) {
  const table = getTable(tableName);
  if (!table) return { changes: 0 };

  const setMatch = sql.match(/SET\s+(.*?)\s+WHERE/is);
  const whereMatch = sql.match(/WHERE\s+(.*)$/is);
  
  if (!setMatch) return { changes: 0 };

  const setClause = setMatch[1].trim();
  const setParts = setClause.split(',').map(s => s.trim());

  const updates = {};
  let paramIndex = 0;

  for (const part of setParts) {
    const eqMatch = part.match(/(\w+)\s*=\s*(.+)/i);
    if (eqMatch) {
      const field = eqMatch[1].toLowerCase();
      const value = eqMatch[2].trim();
      
      if (value === '?') {
        updates[field] = params[paramIndex];
        paramIndex++;
      } else if (value.toUpperCase().includes('DATETIME')) {
        updates[field] = new Date().toISOString();
      } else {
        updates[field] = value.replace(/['"]/g, '');
      }
    }
  }

  let updatedCount = 0;
  
  if (whereMatch) {
    const whereClause = whereMatch[1].trim();
    const whereRows = filterByWhere(table, whereClause, params.slice(paramIndex));
    
    for (const row of whereRows) {
      Object.assign(row, updates);
      updatedCount++;
    }
  } else {
    for (const row of table) {
      Object.assign(row, updates);
      updatedCount++;
    }
  }

  saveData();
  return { changes: updatedCount };
}

function executeDelete(sql, params, tableName) {
  const table = getTable(tableName);
  if (!table) return { changes: 0 };

  const whereMatch = sql.match(/WHERE\s+(.*)$/is);
  let deletedCount = 0;

  if (whereMatch) {
    const whereClause = whereMatch[1].trim();
    const idsToDelete = filterByWhere(table, whereClause, params).map(r => r.id);
    const originalLength = table.length;
    
    for (let i = table.length - 1; i >= 0; i--) {
      if (idsToDelete.includes(table[i].id)) {
        table.splice(i, 1);
        deletedCount++;
      }
    }
  } else {
    deletedCount = table.length;
    table.length = 0;
  }

  saveData();
  return { changes: deletedCount };
}

function getTable(tableName) {
  const nameMap = {
    'customers': 'customers',
    'data_sources': 'data_sources',
    'transactions': 'transactions',
    'interactions': 'interactions',
    'customer_tags': 'customer_tags',
    'rfm_scores': 'rfm_scores',
    'alerts': 'alerts',
    'recommendations': 'recommendations',
    'reports': 'reports',
    'operation_logs': 'operation_logs',
    'products': 'products',
    'system_users': 'system_users'
  };
  
  const name = nameMap[tableName] || tableName;
  return dbData[name];
}

function initDatabase() {
  loadData();
  console.log('Database initialized successfully (JSON file storage)');
  return { prepare, exec };
}

const db = { prepare, exec };

module.exports = { db, initDatabase };
