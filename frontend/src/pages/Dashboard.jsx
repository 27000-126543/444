import React, { useState, useEffect } from 'react';
import { Row, Col, Card, Statistic, Table, Tag, Button, Space, Progress } from 'antd';
import {
  UserOutlined,
  ShoppingCartOutlined,
  DollarOutlined,
  BellOutlined,
  ArrowUpOutlined,
  ArrowDownOutlined
} from '@ant-design/icons';
import ReactECharts from 'echarts-for-react';
import { dashboardApi, rfmApi, alertApi } from '../api';

function Dashboard() {
  const [stats, setStats] = useState({});
  const [recentCustomers, setRecentCustomers] = useState([]);
  const [recentAlerts, setRecentAlerts] = useState([]);
  const [rfmStats, setRfmStats] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    try {
      setLoading(true);
      const data = await dashboardApi.getStats();
      setStats(data.stats);
      setRecentCustomers(data.recentCustomers || []);
      setRecentAlerts(data.recentAlerts || []);
      setRfmStats(data.rfmStats);
    } catch (error) {
      console.error('Failed to load dashboard data:', error);
    } finally {
      setLoading(false);
    }
  };

  const loyaltyChartOption = rfmStats ? {
    tooltip: { trigger: 'item' },
    legend: { orient: 'vertical', left: 'left' },
    series: [{
      name: '忠诚度分布',
      type: 'pie',
      radius: ['40%', '70%'],
      avoidLabelOverlap: false,
      itemStyle: { borderRadius: 10, borderColor: '#fff', borderWidth: 2 },
      label: { show: false, position: 'center' },
      emphasis: {
        label: { show: true, fontSize: 16, fontWeight: 'bold' }
      },
      data: (rfmStats.loyaltyDistribution || []).map(item => ({
        value: item.count,
        name: getLoyaltyName(item.loyalty_level)
      }))
    }]
  } : {};

  const lifecycleChartOption = rfmStats ? {
    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
    grid: { left: '3%', right: '4%', bottom: '3%', containLabel: true },
    xAxis: { type: 'category', data: (rfmStats.lifecycleDistribution || []).map(item => getLifecycleName(item.lifecycle_stage)) },
    yAxis: { type: 'value' },
    series: [{
      name: '客户数',
      type: 'bar',
      data: (rfmStats.lifecycleDistribution || []).map(item => item.count),
      itemStyle: { color: '#1890ff', borderRadius: [4, 4, 0, 0] }
    }]
  } : {};

  const customerColumns = [
    {
      title: '客户ID',
      dataIndex: 'unified_id',
      key: 'unified_id',
      width: 120
    },
    {
      title: '姓名',
      dataIndex: 'name',
      key: 'name'
    },
    {
      title: '客户价值',
      dataIndex: 'customer_value',
      key: 'customer_value',
      render: (val) => `¥${val?.toFixed(2) || 0}`
    },
    {
      title: '忠诚度',
      dataIndex: 'loyalty_level',
      key: 'loyalty_level',
      render: (level) => getLoyaltyTag(level)
    }
  ];

  const alertColumns = [
    {
      title: '类型',
      dataIndex: 'alert_type',
      key: 'alert_type',
      width: 100,
      render: (type) => getAlertTypeTag(type)
    },
    {
      title: '标题',
      dataIndex: 'title',
      key: 'title'
    },
    {
      title: '严重程度',
      dataIndex: 'severity',
      key: 'severity',
      width: 80,
      render: (severity) => getSeverityTag(severity)
    },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      width: 80,
      render: (status) => getStatusTag(status)
    }
  ];

  return (
    <div>
      <Row gutter={[16, 16]} style={{ marginBottom: 24 }}>
        <Col span={6}>
          <Card>
            <Statistic
              title="总客户数"
              value={stats.totalCustomers || 0}
              prefix={<UserOutlined style={{ color: '#1890ff' }} />}
              valueStyle={{ color: '#1890ff' }}
            />
          </Card>
        </Col>
        <Col span={6}>
          <Card>
            <Statistic
              title="订单总数"
              value={stats.totalOrders || 0}
              prefix={<ShoppingCartOutlined style={{ color: '#52c41a' }} />}
              valueStyle={{ color: '#52c41a' }}
            />
          </Card>
        </Col>
        <Col span={6}>
          <Card>
            <Statistic
              title="总营收"
              value={stats.totalRevenue || 0}
              prefix={<DollarOutlined style={{ color: '#faad14' }} />}
              precision={2}
              valueStyle={{ color: '#faad14' }}
            />
          </Card>
        </Col>
        <Col span={6}>
          <Card>
            <Statistic
              title="待处理预警"
              value={stats.pendingAlerts || 0}
              prefix={<BellOutlined style={{ color: '#ff4d4f' }} />}
              valueStyle={{ color: '#ff4d4f' }}
            />
          </Card>
        </Col>
      </Row>

      <Row gutter={[16, 16]}>
        <Col span={12}>
          <Card title="客户忠诚度分布" extra={<Button type="link" size="small">查看详情</Button>}>
            <ReactECharts option={loyaltyChartOption} style={{ height: 300 }} />
          </Card>
        </Col>
        <Col span={12}>
          <Card title="客户生命周期分布" extra={<Button type="link" size="small">查看详情</Button>}>
            <ReactECharts option={lifecycleChartOption} style={{ height: 300 }} />
          </Card>
        </Col>
      </Row>

      <Row gutter={[16, 16]} style={{ marginTop: 16 }}>
        <Col span={12}>
          <Card 
            title="最近新增客户" 
            extra={<Button type="link" size="small" onClick={() => window.location.href = '/customers'}>全部客户</Button>}
          >
            <Table
              dataSource={recentCustomers}
              columns={customerColumns}
              rowKey="id"
              size="small"
              pagination={false}
              loading={loading}
            />
          </Card>
        </Col>
        <Col span={12}>
          <Card 
            title="最近预警" 
            extra={<Button type="link" size="small" onClick={() => window.location.href = '/alerts'}>全部预警</Button>}
          >
            <Table
              dataSource={recentAlerts}
              columns={alertColumns}
              rowKey="id"
              size="small"
              pagination={false}
              loading={loading}
            />
          </Card>
        </Col>
      </Row>

      <Row gutter={[16, 16]} style={{ marginTop: 16 }}>
        <Col span={24}>
          <Card title="RFM 价值概览">
            <Row gutter={[16, 16]}>
              <Col span={8}>
                <div style={{ textAlign: 'center', padding: '20px 0' }}>
                  <div style={{ fontSize: 13, color: '#8c8c8c', marginBottom: 8 }}>平均RFM评分</div>
                  <div style={{ fontSize: 32, fontWeight: 600, color: '#1890ff' }}>
                    {rfmStats?.summary?.avg_rfm_score?.toFixed(1) || 0}
                  </div>
                  <Progress 
                    percent={Math.round(rfmStats?.summary?.avg_rfm_score || 0)} 
                    strokeColor="#1890ff"
                    showInfo={false}
                  />
                </div>
              </Col>
              <Col span={8}>
                <div style={{ textAlign: 'center', padding: '20px 0' }}>
                  <div style={{ fontSize: 13, color: '#8c8c8c', marginBottom: 8 }}>平均客户价值</div>
                  <div style={{ fontSize: 32, fontWeight: 600, color: '#52c41a' }}>
                    ¥{rfmStats?.summary?.avg_customer_value?.toFixed(2) || 0}
                  </div>
                  <Progress percent={75} strokeColor="#52c41a" showInfo={false} />
                </div>
              </Col>
              <Col span={8}>
                <div style={{ textAlign: 'center', padding: '20px 0' }}>
                  <div style={{ fontSize: 13, color: '#8c8c8c', marginBottom: 8 }}>平均流失风险</div>
                  <div style={{ fontSize: 32, fontWeight: 600, color: '#ff4d4f' }}>
                    {rfmStats?.summary?.avg_churn_risk?.toFixed(1) || 0}%
                  </div>
                  <Progress 
                    percent={Math.round(rfmStats?.summary?.avg_churn_risk || 0)} 
                    strokeColor="#ff4d4f"
                    showInfo={false}
                  />
                </div>
              </Col>
            </Row>
          </Card>
        </Col>
      </Row>
    </div>
  );
}

function getLoyaltyName(level) {
  const names = {
    platinum: '铂金',
    gold: '黄金',
    silver: '白银',
    bronze: '青铜',
    new: '新客户'
  };
  return names[level] || level;
}

function getLoyaltyTag(level) {
  const colors = {
    platinum: 'purple',
    gold: 'gold',
    silver: 'blue',
    bronze: 'orange',
    new: 'default'
  };
  return <Tag color={colors[level]}>{getLoyaltyName(level)}</Tag>;
}

function getLifecycleName(stage) {
  const names = {
    acquisition: '获客期',
    new: '新客户',
    active: '活跃期',
    growth: '成长期',
    loyal: '忠诚期',
    at_risk: '风险期',
    churned: '流失期'
  };
  return names[stage] || stage;
}

function getAlertTypeTag(type) {
  const typeMap = {
    value_downgrade: { text: '价值降级', color: 'orange' },
    frequent_complaints: { text: '投诉频发', color: 'red' },
    high_churn_risk: { text: '高流失风险', color: 'red' },
    long_inactivity: { text: '沉睡客户', color: 'default' }
  };
  const t = typeMap[type] || { text: type, color: 'blue' };
  return <Tag color={t.color}>{t.text}</Tag>;
}

function getSeverityTag(severity) {
  const colors = {
    high: 'red',
    medium: 'orange',
    normal: 'blue',
    low: 'default'
  };
  const texts = {
    high: '高',
    medium: '中',
    normal: '一般',
    low: '低'
  };
  return <Tag color={colors[severity]}>{texts[severity] || severity}</Tag>;
}

function getStatusTag(status) {
  const colors = {
    pending: 'orange',
    processing: 'blue',
    resolved: 'green',
    closed: 'default'
  };
  const texts = {
    pending: '待处理',
    processing: '处理中',
    resolved: '已解决',
    closed: '已关闭'
  };
  return <Tag color={colors[status]}>{texts[status] || status}</Tag>;
}

export default Dashboard;
