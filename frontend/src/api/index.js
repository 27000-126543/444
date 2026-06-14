import axios from 'axios';

const api = axios.create({
  baseURL: '/api',
  timeout: 10000
});

api.interceptors.response.use(
  response => {
    if (response.data && response.data.success) {
      if (response.data.total !== undefined) {
        return { data: response.data.data, total: response.data.total };
      }
      return response.data.data;
    }
    return Promise.reject(response.data?.message || '请求失败');
  },
  error => {
    return Promise.reject(error.message || '网络错误');
  }
);

export const dashboardApi = {
  getStats: () => api.get('/dashboard')
};

export const customerApi = {
  getList: (params) => api.get('/customers', { params }),
  getSummary: () => api.get('/customers/summary'),
  getDetail: (id) => api.get(`/customers/${id}`),
  getLifecycle: (id) => api.get(`/customers/${id}/lifecycle`),
  getTags: (id) => api.get(`/customers/${id}/tags`),
  exportSelected: (customerIds, options) => api.post('/customers/export', { customerIds, options }),
  exportByFilter: (filters) => api.post('/customers/search/export', filters)
};

export const alertApi = {
  getList: (params) => api.get('/alerts', { params }),
  getStats: () => api.get('/alerts/stats'),
  getDetail: (id) => api.get(`/alerts/${id}`),
  assign: (id, assignee) => api.post(`/alerts/${id}/assign`, { assignee }),
  resolve: (id, note) => api.post(`/alerts/${id}/resolve`, { note }),
  check: () => api.post('/alerts/check')
};

export const recommendationApi = {
  getList: (params) => api.get('/recommendations', { params }),
  getStats: () => api.get('/recommendations/stats'),
  generate: (customerId) => api.post('/recommendations/generate', { customerId })
};

export const reportApi = {
  getList: (params) => api.get('/reports', { params }),
  getDetail: (id) => api.get(`/reports/${id}`),
  generate: () => api.post('/reports/generate'),
  download: (id, format) => {
    window.open(`/api/reports/${id}/download/${format}`, '_blank');
  }
};

export const rfmApi = {
  getStats: () => api.get('/rfm/stats'),
  getHighValue: (limit) => api.get('/rfm/high-value', { params: { limit } }),
  getChurnRisk: (threshold) => api.get('/rfm/churn-risk', { params: { threshold } }),
  calculate: (customerId) => api.post('/rfm/calculate', { customerId })
};

export const integrationApi = {
  sync: () => api.post('/integration/sync'),
  runDailyJob: () => api.post('/integration/daily-job')
};

export const auditLogApi = {
  getList: (params) => api.get('/audit-logs', { params }),
  getStats: (days) => api.get('/audit-logs/stats', { params: { days } })
};

export default api;
