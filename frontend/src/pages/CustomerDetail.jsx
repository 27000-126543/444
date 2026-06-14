import React, { useState, useEffect } from 'react';
import {
  Card,
  Descriptions,
  Tag,
  Row,
  Col,
  Statistic,
  Progress,
  Tabs,
  Table,
  Timeline,
  Avatar,
  Button,
  Space,
  Divider,
  Empty,
  Badge,
  message,
  Modal,
  Input
} from 'antd';
import {
  UserOutlined,
  PhoneOutlined,
  MailOutlined,
  EnvironmentOutlined,
  BulbOutlined,
  BellOutlined,
  ShoppingCartOutlined,
  MessageOutlined,
  ArrowLeftOutlined,
  ReloadOutlined,
  EditOutlined
} from '@ant-design/icons';
import { useParams, useNavigate } from 'react-router-dom';
import ReactECharts from 'echarts-for-react';
import { customerApi, alertApi, recommendationApi } from '../api';
import dayjs from 'dayjs';

const { TextArea } = Input;

function CustomerDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [lifecycle, setLifecycle] = useState(null);
  const [assignModalVisible, setAssignModalVisible] = useState(false);
  const [resolveModalVisible, setResolveModalVisible] = useState(false);
  const [currentAlert, setCurrentAlert] = useState(null);
  const [assignee, setAssignee] = useState('');
  const [resolveNote, setResolveNote] = useState('');

  useEffect(() => {
    loadProfile();
    loadLifecycle();
  }, [id]);

  const loadProfile = async () => {
    try {
      setLoading(true);
      const data = await customerApi.getDetail(id);
      setProfile(data);
    } catch (error) {
      message.error('加载客户详情失败');
      console.error(error);
    } finally {
      setLoading(false);
    }
  };

  const loadLifecycle = async () => {
    try {
      const data = await customerApi.getLifecycle(id);
      setLifecycle(data);
    } catch (error) {
      console.error('Failed to load lifecycle:', error);
    }
  };

  const handleBack = () => {
    navigate('/customers');
  };

  const handleAssignAlert = async () => {
    if (!assignee) {
      message.warning('请输入处理人');
      return;
    }
    try {
      await alertApi.assign(currentAlert.id, assignee);
      message.success('分配成功');
      setAssignModalVisible(false);
      loadProfile();
    } catch (error) {
      message.error('分配失败');
      console.error(error);
    }
  };

  const handleResolveAlert = async () => {
    try {
      await alertApi.resolve(currentAlert.id, resolveNote);
      message.success('处理完成');
      setResolveModalVisible(false);
      loadProfile();
    } catch (error) {
      message.error('处理失败');
      console.error(error);
    }
  };

  const openAssignModal = (alert) => {
    setCurrentAlert(alert);
    setAssignee('');
    setAssignModalVisible(true);
  };

  const openResolveModal = (alert) => {
    setCurrentAlert(alert);
    setResolveNote('');
    setResolveModalVisible(true);
  };

  const customer = profile?.basicInfo || {};
  const tags = profile?.tags || {};
  const tagsByCategory = Object.entries(tags);

  const transactionColumns = [
    { title: '订单号', dataIndex: 'order_no', key: 'order_no' },
    {
      title: '金额',
      dataIndex: 'total_amount',
      key: 'total_amount',
      render: (val) => <span style={{ color: '#52c41a', fontWeight: 500 }}>¥{val?.toFixed(2)}</span>
    },
    { title: '状态', dataIndex: 'status', key: 'status', render: (s) => getStatusTag(s) },
    { title: '渠道', dataIndex: 'channel', key: 'channel' },
    {
      title: '购买时间',
      dataIndex: 'purchase_date',
      key: 'purchase_date',
      render: (d) => d ? dayjs(d).format('YYYY-MM-DD HH:mm') : '-'
    }
  ];

  const interactionColumns = [
    { title: '类型', dataIndex: 'type', key: 'type', width: 100 },
    { title: '渠道', dataIndex: 'channel', key: 'channel', width: 100 },
    {
      title: '内容',
      dataIndex: 'content',
      key: 'content',
      ellipsis: true
    },
    {
      title: '情感',
      dataIndex: 'sentiment',
      key: 'sentiment',
      width: 80,
      render: (s) => getSentimentTag(s)
    },
    {
      title: '时间',
      dataIndex: 'created_at',
      key: 'created_at',
      width: 160,
      render: (d) => d ? dayjs(d).format('YYYY-MM-DD HH:mm') : '-'
    }
  ];

  const recommendationColumns = [
    { title: '类型', dataIndex: 'type', key: 'type', render: (t) => getRecTypeTag(t) },
    { title: '产品名称', dataIndex: 'product_name', key: 'product_name' },
    { title: '分类', dataIndex: 'product_category', key: 'product_category' },
    {
      title: '置信度',
      dataIndex: 'confidence_score',
      key: 'confidence_score',
      render: (score) => (
        <Progress percent={Math.round(score)} size="small" strokeColor="#1890ff" />
      )
    },
    { title: '推荐理由', dataIndex: 'reason', key: 'reason' }
  ];

  const rfmChartOption = lifecycle?.rfmHistory?.length > 0 ? {
    tooltip: { trigger: 'axis' },
    legend: { data: ['RFM评分', '客户价值'] },
    xAxis: {
      type: 'category',
      data: lifecycle.rfmHistory.map(h => h.calculated_at ? dayjs(h.calculated_at).format('MM-DD') : '-')
    },
    yAxis: [
      { type: 'value', name: 'RFM评分', min: 0, max: 100 },
      { type: 'value', name: '客户价值' }
    ],
    series: [
      {
        name: 'RFM评分',
        type: 'line',
        smooth: true,
        data: lifecycle.rfmHistory.map(h => h.total_score),
        itemStyle: { color: '#1890ff' },
        areaStyle: { opacity: 0.1 }
      },
      {
        name: '客户价值',
        type: 'line',
        smooth: true,
        yAxisIndex: 1,
        data: lifecycle.rfmHistory.map(h => customer.customer_value),
        itemStyle: { color: '#52c41a' }
      }
    ]
  } : {};

  const tabItems = [
    {
      key: 'overview',
      label: '基本信息',
      children: (
        <Row gutter={[16, 16]}>
          <Col span={16}>
            <Card title="客户基础信息" size="small">
              <Descriptions column={2} size="small">
                <Descriptions.Item label="统一ID">{customer.unified_id}</Descriptions.Item>
                <Descriptions.Item label="姓名">{customer.name}</Descriptions.Item>
                <Descriptions.Item label="邮箱">{customer.email || '-'}</Descriptions.Item>
                <Descriptions.Item label="手机">{customer.phone || '-'}</Descriptions.Item>
                <Descriptions.Item label="性别">{customer.gender === 'male' ? '男' : customer.gender === 'female' ? '女' : '-'}</Descriptions.Item>
                <Descriptions.Item label="年龄">{customer.age || '-'}</Descriptions.Item>
                <Descriptions.Item label="区域">{customer.region || '-'}</Descriptions.Item>
                <Descriptions.Item label="行业">{customer.industry || '-'}</Descriptions.Item>
                <Descriptions.Item label="公司">{customer.company || '-'}</Descriptions.Item>
                <Descriptions.Item label="职位">{customer.position || '-'}</Descriptions.Item>
                <Descriptions.Item label="创建时间">{customer.created_at ? dayjs(customer.created_at).format('YYYY-MM-DD') : '-'}</Descriptions.Item>
                <Descriptions.Item label="更新时间">{customer.updated_at ? dayjs(customer.updated_at).format('YYYY-MM-DD') : '-'}</Descriptions.Item>
              </Descriptions>
            </Card>
          </Col>
          <Col span={8}>
            <Card title="数据来源" size="small">
              {profile?.dataSources?.length > 0 ? (
                profile.dataSources.map((ds, idx) => (
                  <div key={idx} style={{ marginBottom: 12, padding: 8, background: '#f5f5f5', borderRadius: 4 }}>
                    <div style={{ fontWeight: 500 }}>{getDataSourceName(ds.source_type)}</div>
                    <div style={{ fontSize: 12, color: '#8c8c8c' }}>
                      源ID: {ds.source_customer_id}
                    </div>
                    <div style={{ fontSize: 12, color: '#8c8c8c' }}>
                      同步: {ds.last_sync_at ? dayjs(ds.last_sync_at).format('MM-DD HH:mm') : '-'}
                    </div>
                  </div>
                ))
              ) : (
                <Empty description="暂无数据来源" image={Empty.PRESENTED_IMAGE_SIMPLE} />
              )}
            </Card>
          </Col>
        </Row>
      )
    },
    {
      key: 'tags',
      label: '客户标签',
      children: (
        <div>
          {tagsByCategory.length > 0 ? (
            tagsByCategory.map(([category, tagList]) => (
              <div key={category} style={{ marginBottom: 24 }}>
                <div style={{ fontSize: 14, fontWeight: 500, marginBottom: 12, color: '#595959' }}>
                  {category}
                </div>
                <div>
                  {tagList.map(tag => (
                    <Tag
                      key={tag.id}
                      color={getTagColor(category)}
                      style={{ margin: 4, padding: '4px 10px', fontSize: 13 }}
                    >
                      {tag.tag_name}
                      {tag.score != null && ` (${typeof tag.score === 'number' ? tag.score.toFixed(0) : tag.score})`}
                    </Tag>
                  ))}
                </div>
              </div>
            ))
          ) : (
            <Empty description="暂无标签" />
          )}
        </div>
      )
    },
    {
      key: 'transactions',
      label: '交易记录',
      children: (
        <Table
          dataSource={profile?.transactions || []}
          columns={transactionColumns}
          rowKey="id"
          size="small"
          pagination={false}
        />
      )
    },
    {
      key: 'interactions',
      label: '互动历史',
      children: (
        <Table
          dataSource={profile?.interactions || []}
          columns={interactionColumns}
          rowKey="id"
          size="small"
          pagination={false}
        />
      )
    },
    {
      key: 'recommendations',
      label: '推荐商品',
      children: (
        <Table
          dataSource={profile?.recommendations || []}
          columns={recommendationColumns}
          rowKey="id"
          size="small"
          pagination={false}
        />
      )
    },
    {
      key: 'alerts',
      label: '预警记录',
      children: (
        <div>
          {profile?.alerts?.length > 0 ? (
            profile.alerts.map(alert => (
              <Card
                key={alert.id}
                size="small"
                style={{ marginBottom: 12 }}
                className={`alert-${alert.severity}`}
                extra={
                  <Space>
                    {alert.status === 'pending' && (
                      <Button size="small" type="primary" onClick={() => openAssignModal(alert)}>
                        分配
                      </Button>
                    )}
                    {(alert.status === 'pending' || alert.status === 'processing') && (
                      <Button size="small" onClick={() => openResolveModal(alert)}>
                        处理
                      </Button>
                    )}
                  </Space>
                }
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
                  <Space>
                    <Badge status={getSeverityStatus(alert.severity)} />
                    <span style={{ fontWeight: 500 }}>{alert.title}</span>
                  </Space>
                  <span style={{ fontSize: 12, color: '#8c8c8c' }}>
                    {alert.created_at ? dayjs(alert.created_at).format('YYYY-MM-DD HH:mm') : '-'}
                  </span>
                </div>
                <div style={{ fontSize: 13, color: '#595959', marginBottom: 8 }}>
                  {alert.description}
                </div>
                <Space>
                  {getAlertTypeTag(alert.alert_type)}
                  {getStatusTag(alert.status, 'alert')}
                  {alert.assignee && <Tag color="blue">处理人: {alert.assignee}</Tag>}
                </Space>
              </Card>
            ))
          ) : (
            <Empty description="暂无预警记录" />
          )}
        </div>
      )
    },
    {
      key: 'timeline',
      label: '全生命周期轨迹',
      children: (
        <div style={{ padding: '20px 40px' }}>
          {lifecycle?.timeline?.length > 0 ? (
            <Timeline
              mode="left"
              items={lifecycle.timeline.slice(0, 20).map(item => ({
                color: getTimelineColor(item.type),
                label: item.date ? dayjs(item.date).format('YYYY-MM-DD HH:mm') : '-',
                children: (
                  <Card size="small" style={{ marginBottom: 8 }}>
                    <div style={{ fontWeight: 500 }}>{item.title}</div>
                    <div style={{ fontSize: 12, color: '#8c8c8c', marginTop: 4 }}>
                      {item.description}
                    </div>
                  </Card>
                )
              }))}
            />
          ) : (
            <Empty description="暂无轨迹数据" />
          )}
        </div>
      )
    },
    {
      key: 'rfm',
      label: 'RFM趋势',
      children: (
        <div>
          <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
            <Col span={8}>
              <Card size="small">
                <Statistic title="RFM评分" value={customer.rfm_score || 0} suffix="/ 100" />
                <Progress percent={customer.rfm_score || 0} strokeColor="#1890ff" />
              </Card>
            </Col>
            <Col span={8}>
              <Card size="small">
                <Statistic title="客户价值" value={customer.customer_value || 0} prefix="¥" />
                <Progress percent={Math.min(100, (customer.customer_value || 0) / 100)} strokeColor="#52c41a" />
              </Card>
            </Col>
            <Col span={8}>
              <Card size="small">
                <Statistic title="流失风险" value={customer.churn_risk || 0} suffix="%" />
                <Progress
                  percent={customer.churn_risk || 0}
                  strokeColor={customer.churn_risk >= 70 ? '#ff4d4f' : customer.churn_risk >= 40 ? '#faad14' : '#52c41a'}
                />
              </Card>
            </Col>
          </Row>
          <Card size="small" title="RFM评分趋势">
            {lifecycle?.rfmHistory?.length > 0 ? (
              <ReactECharts option={rfmChartOption} style={{ height: 300 }} />
            ) : (
              <Empty description="暂无历史数据" />
            )}
          </Card>
        </div>
      )
    }
  ];

  return (
    <div>
      <div style={{ marginBottom: 16 }}>
        <Button icon={<ArrowLeftOutlined />} onClick={handleBack}>
          返回客户列表
        </Button>
      </div>

      <Card
        style={{ marginBottom: 16 }}
        loading={loading}
        title={
          <div style={{ display: 'flex', alignItems: 'center' }}>
            <Avatar size={48} icon={<UserOutlined />} style={{ marginRight: 16, background: '#1890ff' }} />
            <div>
              <div style={{ fontSize: 18, fontWeight: 600 }}>{customer.name}</div>
              <div style={{ fontSize: 13, color: '#8c8c8c' }}>{customer.unified_id}</div>
            </div>
            <Space style={{ marginLeft: 24 }}>
              {getLoyaltyTag(customer.loyalty_level)}
              {getLifecycleTag(customer.lifecycle_stage)}
            </Space>
          </div>
        }
        extra={
          <Button icon={<ReloadOutlined />} onClick={loadProfile}>
            刷新
          </Button>
        }
      >
        <Row gutter={[16, 0]}>
          <Col span={6}>
            <div className="stat-card" style={{ padding: 0 }}>
              <div className="stat-value" style={{ fontSize: 22, color: '#52c41a' }}>
                ¥{(customer.customer_value || 0).toFixed(2)}
              </div>
              <div className="stat-label">客户价值</div>
            </div>
          </Col>
          <Col span={6}>
            <div className="stat-card" style={{ padding: 0 }}>
              <div className="stat-value" style={{ fontSize: 22, color: '#1890ff' }}>
                {customer.rfm_score || 0}
              </div>
              <div className="stat-label">RFM评分</div>
            </div>
          </Col>
          <Col span={6}>
            <div className="stat-card" style={{ padding: 0 }}>
              <div className="stat-value" style={{ fontSize: 22, color: '#faad14' }}>
                {customer.order_count || 0}
              </div>
              <div className="stat-label">订单数量</div>
            </div>
          </Col>
          <Col span={6}>
            <div className="stat-card" style={{ padding: 0 }}>
              <div className="stat-value" style={{ fontSize: 22, color: customer.churn_risk >= 70 ? '#ff4d4f' : '#52c41a' }}>
                {(customer.churn_risk || 0).toFixed(1)}%
              </div>
              <div className="stat-label">流失风险</div>
            </div>
          </Col>
        </Row>
      </Card>

      <Card loading={loading}>
        <Tabs items={tabItems} defaultActiveKey="overview" />
      </Card>

      <Modal
        title="分配预警工单"
        open={assignModalVisible}
        onOk={handleAssignAlert}
        onCancel={() => setAssignModalVisible(false)}
        okText="确认分配"
      >
        <div style={{ marginBottom: 12 }}>
          <strong>预警标题：</strong>{currentAlert?.title}
        </div>
        <Input
          placeholder="请输入处理人姓名"
          value={assignee}
          onChange={(e) => setAssignee(e.target.value)}
        />
      </Modal>

      <Modal
        title="处理预警工单"
        open={resolveModalVisible}
        onOk={handleResolveAlert}
        onCancel={() => setResolveModalVisible(false)}
        okText="标记已解决"
      >
        <div style={{ marginBottom: 12 }}>
          <strong>预警标题：</strong>{currentAlert?.title}
        </div>
        <TextArea
          rows={4}
          placeholder="请输入处理备注"
          value={resolveNote}
          onChange={(e) => setResolveNote(e.target.value)}
        />
      </Modal>
    </div>
  );
}

function getDataSourceName(type) {
  const names = {
    crm: 'CRM系统',
    order: '订单系统',
    cs: '客服系统',
    customer_service: '客服系统',
    social_media: '社交媒体'
  };
  return names[type] || type;
}

function getTagColor(category) {
  const colors = {
    '价值': 'gold',
    '风险': 'red',
    '行为': 'blue',
    '行业': 'purple',
    '地域': 'cyan',
    '人口属性': 'geekblue',
    '客户类型': 'green',
    '互动': 'orange',
    '情感': 'magenta',
    '需求偏好': 'volcano',
    '渠道偏好': 'lime'
  };
  return colors[category] || 'default';
}

function getLoyaltyTag(level) {
  const colors = { platinum: 'purple', gold: 'gold', silver: 'blue', bronze: 'orange', new: 'default' };
  const names = { platinum: '铂金会员', gold: '黄金会员', silver: '白银会员', bronze: '青铜会员', new: '新客户' };
  return <Tag color={colors[level]}>{names[level] || level}</Tag>;
}

function getLifecycleTag(stage) {
  const colors = {
    acquisition: 'default', new: 'cyan', active: 'green',
    growth: 'blue', loyal: 'purple', at_risk: 'orange', churned: 'red'
  };
  const names = {
    acquisition: '获客期', new: '新客户', active: '活跃期',
    growth: '成长期', loyal: '忠诚期', at_risk: '风险期', churned: '流失期'
  };
  return <Tag color={colors[stage]}>{names[stage] || stage}</Tag>;
}

function getStatusTag(status, type) {
  if (type === 'alert') {
    const colors = { pending: 'orange', processing: 'blue', resolved: 'green', closed: 'default' };
    const texts = { pending: '待处理', processing: '处理中', resolved: '已解决', closed: '已关闭' };
    return <Tag color={colors[status]}>{texts[status] || status}</Tag>;
  }
  const colors = { completed: 'green', pending: 'orange', refunded: 'red', cancelled: 'default' };
  const texts = { completed: '已完成', pending: '待处理', refunded: '已退款', cancelled: '已取消' };
  return <Tag color={colors[status]}>{texts[status] || status}</Tag>;
}

function getSentimentTag(sentiment) {
  const colors = { positive: 'green', neutral: 'default', negative: 'red' };
  const texts = { positive: '正面', neutral: '中性', negative: '负面' };
  return <Tag color={colors[sentiment]}>{texts[sentiment] || sentiment}</Tag>;
}

function getRecTypeTag(type) {
  const colors = { cross_sell: 'blue', up_sell: 'orange', personalized: 'purple' };
  const texts = { cross_sell: '交叉销售', up_sell: '向上销售', personalized: '个性化' };
  return <Tag color={colors[type]}>{texts[type] || type}</Tag>;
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

function getSeverityStatus(severity) {
  const statuses = { high: 'error', medium: 'warning', normal: 'processing', low: 'default' };
  return statuses[severity] || 'default';
}

function getTimelineColor(type) {
  const colors = {
    transaction: 'green',
    interaction: 'blue',
    alert: 'red'
  };
  return colors[type] || 'gray';
}

export default CustomerDetail;
