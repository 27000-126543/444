import React, { useState, useEffect } from 'react';
import {
  Card,
  Table,
  Tag,
  Button,
  Space,
  Row,
  Col,
  Statistic,
  Input,
  Progress,
  message,
  List,
  Avatar
} from 'antd';
import {
  BulbOutlined,
  ShoppingCartOutlined,
  ArrowUpOutlined,
  StarOutlined,
  ReloadOutlined
} from '@ant-design/icons';
import { recommendationApi, customerApi } from '../api';
import ReactECharts from 'echarts-for-react';

function Recommendations() {
  const [stats, setStats] = useState(null);
  const [customerId, setCustomerId] = useState('');
  const [recommendations, setRecommendations] = useState([]);
  const [loading, setLoading] = useState(false);
  const [customer, setCustomer] = useState(null);

  useEffect(() => {
    loadStats();
  }, []);

  const loadStats = async () => {
    try {
      const data = await recommendationApi.getStats();
      setStats(data);
    } catch (error) {
      console.error('Failed to load stats:', error);
    }
  };

  const handleSearch = async () => {
    if (!customerId.trim()) {
      message.warning('请输入客户ID');
      return;
    }
    try {
      setLoading(true);
      const data = await recommendationApi.getList({ customerId });
      setRecommendations(data || []);
      
      try {
        const result = await customerApi.getList({ keyword: customerId, pageSize: 1 });
        if (result.customers && result.customers.length > 0) {
          setCustomer(result.customers[0]);
        }
      } catch (e) {
        // ignore
      }
    } catch (error) {
      message.error('加载推荐失败');
      console.error(error);
    } finally {
      setLoading(false);
    }
  };

  const typeChartOption = stats ? {
    tooltip: { trigger: 'item' },
    series: [{
      name: '推荐类型',
      type: 'pie',
      radius: ['40%', '70%'],
      itemStyle: { borderRadius: 6, borderColor: '#fff', borderWidth: 2 },
      data: (stats.byType || []).map(item => ({
        value: item.count,
        name: getRecTypeName(item.type)
      }))
    }]
  } : {};

  const columns = [
    {
      title: '推荐类型',
      dataIndex: 'type',
      key: 'type',
      width: 120,
      render: (type) => getRecTypeTag(type)
    },
    { title: '产品名称', dataIndex: 'product_name', key: 'product_name' },
    { title: '分类', dataIndex: 'product_category', key: 'product_category', width: 150 },
    {
      title: '置信度',
      dataIndex: 'confidence_score',
      key: 'confidence_score',
      width: 200,
      render: (score) => (
        <Progress percent={Math.min(100, Math.max(0, Math.round(score)))} size="small" strokeColor={{
          '0%': '#108ee9',
          '100%': '#87d068',
        }} />
      )
    },
    { title: '推荐理由', dataIndex: 'reason', key: 'reason' }
  ];

  return (
    <div>
      <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
        <Col span={8}>
          <Card>
            <Statistic
              title="推荐总数"
              value={stats?.total || 0}
              prefix={<BulbOutlined style={{ color: '#722ed1' }} />}
              valueStyle={{ color: '#722ed1' }}
            />
          </Card>
        </Col>
        <Col span={8}>
          <Card>
            <Statistic
              title="平均置信度"
              value={stats?.avgConfidence || 0}
              suffix="%"
              prefix={<StarOutlined style={{ color: '#faad14' }} />}
              valueStyle={{ color: '#faad14' }}
            />
          </Card>
        </Col>
        <Col span={8}>
          <Card title="推荐类型分布" size="small">
            <ReactECharts option={typeChartOption} style={{ height: 120 }} />
          </Card>
        </Col>
      </Row>

      <Card style={{ marginBottom: 16 }} title="客户推荐查询">
        <Space.Compact style={{ width: '100%' }}>
          <Input
            placeholder="请输入客户ID查询推荐"
            value={customerId}
            onChange={(e) => setCustomerId(e.target.value)}
            onPressEnter={handleSearch}
            style={{ width: 300 }}
          />
          <Button type="primary" onClick={handleSearch}>查询推荐</Button>
        </Space.Compact>
      </Card>

      {customer && (
        <Card style={{ marginBottom: 16 }} size="small">
          <div style={{ display: 'flex', alignItems: 'center' }}>
            <Avatar style={{ backgroundColor: '#1890ff', marginRight: 12 }}>
              {customer.name?.charAt(0)}
            </Avatar>
            <div>
              <div style={{ fontWeight: 500 }}>{customer.name}</div>
              <div style={{ fontSize: 12, color: '#8c8c8c' }}>
                {customer.unified_id} · {customer.region} · {customer.industry}
              </div>
            </div>
            <div style={{ marginLeft: 'auto' }}>
              <Tag color="gold">价值 ¥{customer.customer_value?.toFixed(0)}</Tag>
              <Tag color="blue">{getLoyaltyName(customer.loyalty_level)}</Tag>
            </div>
          </div>
        </Card>
      )}

      <Card
        title="推荐列表"
        extra={
          <Button icon={<ReloadOutlined />} onClick={loadStats}>
            刷新
          </Button>
        }
      >
        {recommendations.length > 0 ? (
          <Table
            dataSource={recommendations}
            columns={columns}
            rowKey="id"
            loading={loading}
            pagination={false}
          />
        ) : (
          <div style={{ textAlign: 'center', padding: '48px 0', color: '#8c8c8c' }}>
            <BulbOutlined style={{ fontSize: 48, marginBottom: 16, color: '#d9d9d9' }} />
            <div>请输入客户ID查询推荐商品</div>
          </div>
        )}
      </Card>

      <Row gutter={[16, 16]} style={{ marginTop: 16 }}>
        <Col span={8}>
          <Card title="交叉销售" size="small">
            <List
              size="small"
              dataSource={recommendations.filter(r => r.type === 'cross_sell')}
              locale={{ emptyText: '暂无交叉销售推荐' }}
              renderItem={item => (
                <List.Item>
                  <List.Item.Meta
                    avatar={<ShoppingCartOutlined style={{ fontSize: 20, color: '#1890ff' }} />}
                    title={item.product_name}
                    description={item.reason}
                  />
                  <div style={{ textAlign: 'right' }}>
                    <div style={{ fontSize: 12, color: '#8c8c8c' }}>置信度</div>
                    <div style={{ color: '#52c41a', fontWeight: 500 }}>
                      {item.confidence_score?.toFixed(1)}%
                    </div>
                  </div>
                </List.Item>
              )}
            />
          </Card>
        </Col>
        <Col span={8}>
          <Card title="向上销售" size="small">
            <List
              size="small"
              dataSource={recommendations.filter(r => r.type === 'up_sell')}
              locale={{ emptyText: '暂无向上销售推荐' }}
              renderItem={item => (
                <List.Item>
                  <List.Item.Meta
                    avatar={<ArrowUpOutlined style={{ fontSize: 20, color: '#faad14' }} />}
                    title={item.product_name}
                    description={item.reason}
                  />
                  <div style={{ textAlign: 'right' }}>
                    <div style={{ fontSize: 12, color: '#8c8c8c' }}>置信度</div>
                    <div style={{ color: '#faad14', fontWeight: 500 }}>
                      {item.confidence_score?.toFixed(1)}%
                    </div>
                  </div>
                </List.Item>
              )}
            />
          </Card>
        </Col>
        <Col span={8}>
          <Card title="个性化推荐" size="small">
            <List
              size="small"
              dataSource={recommendations.filter(r => r.type === 'personalized')}
              locale={{ emptyText: '暂无个性化推荐' }}
              renderItem={item => (
                <List.Item>
                  <List.Item.Meta
                    avatar={<StarOutlined style={{ fontSize: 20, color: '#722ed1' }} />}
                    title={item.product_name}
                    description={item.reason}
                  />
                  <div style={{ textAlign: 'right' }}>
                    <div style={{ fontSize: 12, color: '#8c8c8c' }}>置信度</div>
                    <div style={{ color: '#722ed1', fontWeight: 500 }}>
                      {item.confidence_score?.toFixed(1)}%
                    </div>
                  </div>
                </List.Item>
              )}
            />
          </Card>
        </Col>
      </Row>
    </div>
  );
}

function getRecTypeName(type) {
  const names = {
    cross_sell: '交叉销售',
    up_sell: '向上销售',
    personalized: '个性化'
  };
  return names[type] || type;
}

function getRecTypeTag(type) {
  const colors = { cross_sell: 'blue', up_sell: 'orange', personalized: 'purple' };
  return <Tag color={colors[type]}>{getRecTypeName(type)}</Tag>;
}

function getLoyaltyName(level) {
  const names = {
    platinum: '铂金', gold: '黄金', silver: '白银', bronze: '青铜', new: '新客户'
  };
  return names[level] || level;
}

export default Recommendations;
