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
  Modal,
  Input,
  Select,
  Form,
  message,
  Badge
} from 'antd';
import {
  BellOutlined,
  ExclamationCircleOutlined,
  CheckCircleOutlined,
  ClockCircleOutlined,
  ReloadOutlined,
  FilterOutlined
} from '@ant-design/icons';
import { alertApi } from '../api';
import dayjs from 'dayjs';
import ReactECharts from 'echarts-for-react';

const { Option } = Select;
const { TextArea } = Input;

function Alerts() {
  const [data, setData] = useState([]);
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(false);
  const [selectedStatus, setSelectedStatus] = useState('');
  const [selectedSeverity, setSelectedSeverity] = useState('');
  const [selectedType, setSelectedType] = useState('');
  const [assignModalVisible, setAssignModalVisible] = useState(false);
  const [resolveModalVisible, setResolveModalVisible] = useState(false);
  const [currentAlert, setCurrentAlert] = useState(null);
  const [assignee, setAssignee] = useState('');
  const [resolveNote, setResolveNote] = useState('');

  useEffect(() => {
    loadStats();
    loadAlerts();
  }, [selectedStatus, selectedSeverity, selectedType]);

  const loadStats = async () => {
    try {
      const data = await alertApi.getStats();
      setStats(data);
    } catch (error) {
      console.error('Failed to load alert stats:', error);
    }
  };

  const loadAlerts = async () => {
    try {
      setLoading(true);
      const filters = {};
      if (selectedStatus) filters.status = selectedStatus;
      if (selectedSeverity) filters.severity = selectedSeverity;
      if (selectedType) filters.alertType = selectedType;
      
      const data = await alertApi.getList(filters);
      setData(data || []);
    } catch (error) {
      message.error('加载预警列表失败');
      console.error(error);
    } finally {
      setLoading(false);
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

  const handleAssign = async () => {
    if (!assignee) {
      message.warning('请输入处理人');
      return;
    }
    try {
      await alertApi.assign(currentAlert.id, assignee);
      message.success('分配成功');
      setAssignModalVisible(false);
      loadAlerts();
      loadStats();
    } catch (error) {
      message.error('分配失败');
      console.error(error);
    }
  };

  const handleResolve = async () => {
    try {
      await alertApi.resolve(currentAlert.id, resolveNote);
      message.success('处理完成');
      setResolveModalVisible(false);
      loadAlerts();
      loadStats();
    } catch (error) {
      message.error('处理失败');
      console.error(error);
    }
  };

  const handleCheckAlerts = async () => {
    try {
      const results = await alertApi.check();
      message.success(`检查完成，新触发 ${results.length} 条预警`);
      loadAlerts();
      loadStats();
    } catch (error) {
      message.error('检查失败');
      console.error(error);
    }
  };

  const typeChartOption = stats ? {
    tooltip: { trigger: 'item' },
    series: [{
      name: '预警类型',
      type: 'pie',
      radius: ['40%', '70%'],
      center: ['50%', '50%'],
      avoidLabelOverlap: false,
      itemStyle: { borderRadius: 6, borderColor: '#fff', borderWidth: 2 },
      label: { show: true, formatter: '{b}: {c}' },
      data: (stats.byType || []).map(item => ({
        value: item.count,
        name: getAlertTypeName(item.alert_type)
      }))
    }]
  } : {};

  const columns = [
    {
      title: '严重程度',
      dataIndex: 'severity',
      key: 'severity',
      width: 100,
      render: (severity) => getSeverityBadge(severity)
    },
    {
      title: '类型',
      dataIndex: 'alert_type',
      key: 'alert_type',
      width: 120,
      render: (type) => getAlertTypeTag(type)
    },
    {
      title: '标题',
      dataIndex: 'title',
      key: 'title'
    },
    {
      title: '客户',
      dataIndex: 'customer_name',
      key: 'customer_name',
      width: 120,
      render: (name, record) => (
        <a href={`/customers/${record.customer_id}`}>{name || record.customer_unified_id}</a>
      )
    },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      width: 100,
      render: (status) => getStatusTag(status)
    },
    {
      title: '处理人',
      dataIndex: 'assignee',
      key: 'assignee',
      width: 100,
      render: (assignee) => assignee || '-'
    },
    {
      title: '创建时间',
      dataIndex: 'created_at',
      key: 'created_at',
      width: 160,
      render: (date) => date ? dayjs(date).format('YYYY-MM-DD HH:mm') : '-'
    },
    {
      title: '操作',
      key: 'action',
      width: 150,
      render: (_, record) => (
        <Space>
          {record.status === 'pending' && (
            <Button type="link" size="small" onClick={() => openAssignModal(record)}>
              分配
            </Button>
          )}
          {(record.status === 'pending' || record.status === 'processing') && (
            <Button type="link" size="small" onClick={() => openResolveModal(record)}>
              处理
            </Button>
          )}
        </Space>
      )
    }
  ];

  return (
    <div>
      <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
        <Col span={6}>
          <Card>
            <Statistic
              title="预警总数"
              value={stats?.total || 0}
              prefix={<BellOutlined style={{ color: '#1890ff' }} />}
              valueStyle={{ color: '#1890ff' }}
            />
          </Card>
        </Col>
        <Col span={6}>
          <Card>
            <Statistic
              title="待处理"
              value={stats?.pending || 0}
              prefix={<ClockCircleOutlined style={{ color: '#faad14' }} />}
              valueStyle={{ color: '#faad14' }}
            />
          </Card>
        </Col>
        <Col span={6}>
          <Card>
            <Statistic
              title="处理中"
              value={stats?.processing || 0}
              prefix={<ExclamationCircleOutlined style={{ color: '#1890ff' }} />}
              valueStyle={{ color: '#1890ff' }}
            />
          </Card>
        </Col>
        <Col span={6}>
          <Card>
            <Statistic
              title="高严重度"
              value={stats?.highSeverity || 0}
              prefix={<ExclamationCircleOutlined style={{ color: '#ff4d4f' }} />}
              valueStyle={{ color: '#ff4d4f' }}
            />
          </Card>
        </Col>
      </Row>

      <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
        <Col span={8}>
          <Card title="预警类型分布" size="small">
            <ReactECharts option={typeChartOption} style={{ height: 200 }} />
          </Card>
        </Col>
        <Col span={16}>
          <Card title="筛选" size="small">
            <Space wrap>
              <span style={{ color: '#8c8c8c' }}>状态：</span>
              <Button type={!selectedStatus ? 'primary' : 'default'} size="small" onClick={() => setSelectedStatus('')}>
                全部
              </Button>
              <Button type={selectedStatus === 'pending' ? 'primary' : 'default'} size="small" onClick={() => setSelectedStatus('pending')}>
                待处理
              </Button>
              <Button type={selectedStatus === 'processing' ? 'primary' : 'default'} size="small" onClick={() => setSelectedStatus('processing')}>
                处理中
              </Button>
              <Button type={selectedStatus === 'resolved' ? 'primary' : 'default'} size="small" onClick={() => setSelectedStatus('resolved')}>
                已解决
              </Button>
            </Space>
            <Space wrap style={{ marginTop: 12 }}>
              <span style={{ color: '#8c8c8c' }}>严重度：</span>
              <Button type={!selectedSeverity ? 'primary' : 'default'} size="small" onClick={() => setSelectedSeverity('')}>
                全部
              </Button>
              <Button type={selectedSeverity === 'high' ? 'primary' : 'default'} size="small" danger onClick={() => setSelectedSeverity('high')}>
                高
              </Button>
              <Button type={selectedSeverity === 'medium' ? 'primary' : 'default'} size="small" onClick={() => setSelectedSeverity('medium')}>
                中
              </Button>
              <Button type={selectedSeverity === 'normal' ? 'primary' : 'default'} size="small" onClick={() => setSelectedSeverity('normal')}>
                一般
              </Button>
            </Space>
            <Space wrap style={{ marginTop: 12 }}>
              <span style={{ color: '#8c8c8c' }}>类型：</span>
              <Button type={!selectedType ? 'primary' : 'default'} size="small" onClick={() => setSelectedType('')}>
                全部
              </Button>
              <Button type={selectedType === 'value_downgrade' ? 'primary' : 'default'} size="small" onClick={() => setSelectedType('value_downgrade')}>
                价值降级
              </Button>
              <Button type={selectedType === 'frequent_complaints' ? 'primary' : 'default'} size="small" onClick={() => setSelectedType('frequent_complaints')}>
                投诉频发
              </Button>
              <Button type={selectedType === 'high_churn_risk' ? 'primary' : 'default'} size="small" onClick={() => setSelectedType('high_churn_risk')}>
                高流失风险
              </Button>
              <Button type={selectedType === 'long_inactivity' ? 'primary' : 'default'} size="small" onClick={() => setSelectedType('long_inactivity')}>
                沉睡客户
              </Button>
            </Space>
          </Card>
        </Col>
      </Row>

      <Card
        title="预警列表"
        extra={
          <Space>
            <Button icon={<ReloadOutlined />} onClick={loadAlerts}>刷新</Button>
            <Button type="primary" icon={<BellOutlined />} onClick={handleCheckAlerts}>
              检查预警
            </Button>
          </Space>
        }
      >
        <Table
          dataSource={data}
          columns={columns}
          rowKey="id"
          loading={loading}
          pagination={{
            showSizeChanger: true,
            showQuickJumper: true,
            showTotal: (total) => `共 ${total} 条记录`
          }}
          expandable={{
            expandedRowRender: (record) => {
              let triggerTags = [];
              if (record.trigger_tags) {
                try {
                  triggerTags = JSON.parse(record.trigger_tags);
                } catch (e) {
                  triggerTags = [];
                }
              }
              return (
                <p style={{ margin: 0, padding: '0 24px', color: '#595959' }}>
                  {record.description}
                  {triggerTags.length > 0 && (
                    <span style={{ marginLeft: 12 }}>
                      触发标签：{triggerTags.join('、')}
                    </span>
                  )}
                </p>
              );
            }
          }}
        />
      </Card>

      <Modal
        title="分配预警工单"
        open={assignModalVisible}
        onOk={handleAssign}
        onCancel={() => setAssignModalVisible(false)}
        okText="确认分配"
      >
        <div style={{ marginBottom: 12 }}>
          <strong>预警标题：</strong>{currentAlert?.title}
        </div>
        <div style={{ marginBottom: 16 }}>
          <strong>预警描述：</strong>{currentAlert?.description}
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
        onOk={handleResolve}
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

function getAlertTypeName(type) {
  const names = {
    value_downgrade: '价值降级',
    frequent_complaints: '投诉频发',
    high_churn_risk: '高流失风险',
    long_inactivity: '沉睡客户'
  };
  return names[type] || type;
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

function getSeverityBadge(severity) {
  const colors = {
    high: '#ff4d4f',
    medium: '#faad14',
    normal: '#1890ff',
    low: '#52c41a'
  };
  const texts = {
    high: '高',
    medium: '中',
    normal: '一般',
    low: '低'
  };
  return <Badge color={colors[severity]} text={texts[severity]} />;
}

function getStatusTag(status) {
  const colors = { pending: 'orange', processing: 'blue', resolved: 'green', closed: 'default' };
  const texts = { pending: '待处理', processing: '处理中', resolved: '已解决', closed: '已关闭' };
  return <Tag color={colors[status]}>{texts[status] || status}</Tag>;
}

export default Alerts;
