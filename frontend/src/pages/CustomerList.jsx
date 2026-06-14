import React, { useState, useEffect } from 'react';
import {
  Table,
  Input,
  Button,
  Space,
  Tag,
  Select,
  Form,
  Row,
  Col,
  Card,
  Modal,
  message,
  Statistic,
  Divider
} from 'antd';
import {
  SearchOutlined,
  ExportOutlined,
  ReloadOutlined,
  UserOutlined,
  EyeOutlined,
  FilterOutlined
} from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import { customerApi } from '../api';
import dayjs from 'dayjs';

const { Option } = Select;

function CustomerList() {
  const navigate = useNavigate();
  const [form] = Form.useForm();
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(false);
  const [total, setTotal] = useState(0);
  const [pagination, setPagination] = useState({ current: 1, pageSize: 20 });
  const [selectedRowKeys, setSelectedRowKeys] = useState([]);
  const [summary, setSummary] = useState(null);
  const [exportModalVisible, setExportModalVisible] = useState(false);

  useEffect(() => {
    loadSummary();
    loadCustomers();
  }, [pagination.current, pagination.pageSize]);

  const loadSummary = async () => {
    try {
      const data = await customerApi.getSummary();
      setSummary(data);
    } catch (error) {
      console.error('Failed to load summary:', error);
    }
  };

  const loadCustomers = async () => {
    try {
      setLoading(true);
      const values = form.getFieldsValue();
      const result = await customerApi.getList({
        page: pagination.current,
        pageSize: pagination.pageSize,
        ...values
      });
      setData(result.customers || []);
      setTotal(result.total || 0);
    } catch (error) {
      message.error('加载客户列表失败');
      console.error(error);
    } finally {
      setLoading(false);
    }
  };

  const handleSearch = () => {
    setPagination({ ...pagination, current: 1 });
    loadCustomers();
  };

  const handleReset = () => {
    form.resetFields();
    setPagination({ current: 1, pageSize: 20 });
    loadCustomers();
  };

  const handleTableChange = (page) => {
    setPagination({ current: page.current, pageSize: page.pageSize });
  };

  const handleViewDetail = (id) => {
    navigate(`/customers/${id}`);
  };

  const handleExportSelected = async () => {
    if (selectedRowKeys.length === 0) {
      message.warning('请先选择要导出的客户');
      return;
    }
    try {
      const result = await customerApi.exportSelected(selectedRowKeys);
      message.success(`成功导出 ${result.customerCount} 条客户数据`);
      window.open(`/api/customers/download/${result.filePath.split('/').pop()}`, '_blank');
      setExportModalVisible(false);
    } catch (error) {
      message.error('导出失败');
      console.error(error);
    }
  };

  const handleExportByFilter = async () => {
    try {
      const values = form.getFieldsValue();
      const result = await customerApi.exportByFilter(values);
      message.success(`成功导出 ${result.customerCount} 条客户数据`);
      const fileName = result.filePath.split('/').pop();
      window.open(`/api/customers/download/${fileName}`, '_blank');
      setExportModalVisible(false);
    } catch (error) {
      message.error('导出失败');
      console.error(error);
    }
  };

  const columns = [
    {
      title: '客户ID',
      dataIndex: 'unified_id',
      key: 'unified_id',
      width: 130,
      fixed: 'left'
    },
    {
      title: '姓名',
      dataIndex: 'name',
      key: 'name',
      width: 100,
      render: (text) => <span><UserOutlined style={{ marginRight: 4, color: '#1890ff' }} />{text}</span>
    },
    {
      title: '邮箱',
      dataIndex: 'email',
      key: 'email',
      width: 200,
      ellipsis: true
    },
    {
      title: '手机',
      dataIndex: 'phone',
      key: 'phone',
      width: 130
    },
    {
      title: '区域',
      dataIndex: 'region',
      key: 'region',
      width: 80
    },
    {
      title: '行业',
      dataIndex: 'industry',
      key: 'industry',
      width: 100
    },
    {
      title: '客户价值',
      dataIndex: 'customer_value',
      key: 'customer_value',
      width: 100,
      sorter: true,
      render: (val) => <span style={{ fontWeight: 500, color: '#52c41a' }}>¥{val?.toFixed(2) || 0}</span>
    },
    {
      title: '忠诚度',
      dataIndex: 'loyalty_level',
      key: 'loyalty_level',
      width: 90,
      render: (level) => getLoyaltyTag(level)
    },
    {
      title: '流失风险',
      dataIndex: 'churn_risk',
      key: 'churn_risk',
      width: 100,
      render: (risk) => (
        <span style={{ color: risk >= 70 ? '#ff4d4f' : risk >= 40 ? '#faad14' : '#52c41a' }}>
          {risk != null ? risk.toFixed(1) : 0}%
        </span>
      )
    },
    {
      title: '订单数',
      dataIndex: 'order_count',
      key: 'order_count',
      width: 80
    },
    {
      title: '最近购买',
      dataIndex: 'last_purchase_date',
      key: 'last_purchase_date',
      width: 150,
      render: (date) => date ? dayjs(date).format('YYYY-MM-DD') : '-'
    },
    {
      title: '生命周期',
      dataIndex: 'lifecycle_stage',
      key: 'lifecycle_stage',
      width: 100,
      render: (stage) => getLifecycleTag(stage)
    },
    {
      title: '操作',
      key: 'action',
      width: 100,
      fixed: 'right',
      render: (_, record) => (
        <Button type="link" size="small" icon={<EyeOutlined />} onClick={() => handleViewDetail(record.id)}>
          详情
        </Button>
      )
    }
  ];

  const rowSelection = {
    selectedRowKeys,
    onChange: (keys) => setSelectedRowKeys(keys)
  };

  return (
    <div>
      <Card style={{ marginBottom: 16 }}>
        <Form form={form} layout="vertical">
          <Row gutter={16}>
            <Col span={6}>
              <Form.Item name="keyword" label="关键词搜索">
                <Input placeholder="姓名、邮箱、手机、ID" allowClear />
              </Form.Item>
            </Col>
            <Col span={4}>
              <Form.Item name="loyaltyLevel" label="忠诚度">
                <Select placeholder="请选择" allowClear>
                  <Option value="platinum">铂金</Option>
                  <Option value="gold">黄金</Option>
                  <Option value="silver">白银</Option>
                  <Option value="bronze">青铜</Option>
                  <Option value="new">新客户</Option>
                </Select>
              </Form.Item>
            </Col>
            <Col span={4}>
              <Form.Item name="lifecycleStage" label="生命周期">
                <Select placeholder="请选择" allowClear>
                  <Option value="acquisition">获客期</Option>
                  <Option value="new">新客户</Option>
                  <Option value="active">活跃期</Option>
                  <Option value="growth">成长期</Option>
                  <Option value="loyal">忠诚期</Option>
                  <Option value="at_risk">风险期</Option>
                  <Option value="churned">流失期</Option>
                </Select>
              </Form.Item>
            </Col>
            <Col span={4}>
              <Form.Item name="region" label="区域">
                <Select placeholder="请选择" allowClear showSearch>
                  {(summary?.regions || []).map(r => (
                    <Option key={r.region} value={r.region}>{r.region}</Option>
                  ))}
                </Select>
              </Form.Item>
            </Col>
            <Col span={4}>
              <Form.Item name="minValue" label="最低价值">
                <Input type="number" placeholder="最小客户价值" />
              </Form.Item>
            </Col>
            <Col span={4}>
              <Form.Item name="tag" label="标签">
                <Input placeholder="标签名称" allowClear />
              </Form.Item>
            </Col>
          </Row>
          <Row justify="end">
            <Space>
              <Button icon={<ReloadOutlined />} onClick={handleReset}>重置</Button>
              <Button type="primary" icon={<SearchOutlined />} onClick={handleSearch}>查询</Button>
            </Space>
          </Row>
        </Form>
      </Card>

      <Card
        title={
          <Space>
            <span>客户列表</span>
            <Tag color="blue">共 {total} 条</Tag>
            {selectedRowKeys.length > 0 && <Tag color="orange">已选 {selectedRowKeys.length} 条</Tag>}
          </Space>
        }
        extra={
          <Space>
            <Button icon={<ExportOutlined />} onClick={() => setExportModalVisible(true)}>
              导出
            </Button>
            <Button type="primary" icon={<ReloadOutlined />} onClick={loadCustomers}>
              刷新
            </Button>
          </Space>
        }
      >
        <Table
          rowKey="id"
          columns={columns}
          dataSource={data}
          loading={loading}
          pagination={{
            ...pagination,
            total,
            showSizeChanger: true,
            showQuickJumper: true,
            showTotal: (total) => `共 ${total} 条记录`
          }}
          onChange={handleTableChange}
          rowSelection={rowSelection}
          scroll={{ x: 1400 }}
          size="middle"
        />
      </Card>

      <Modal
        title="导出客户数据"
        open={exportModalVisible}
        onCancel={() => setExportModalVisible(false)}
        footer={null}
        width={400}
      >
        <Space direction="vertical" style={{ width: '100%' }} size="large">
          <Card size="small" hoverable onClick={handleExportSelected} style={{ cursor: 'pointer' }}>
            <Statistic title="导出选中客户" value={selectedRowKeys.length} suffix="人" />
            <div style={{ fontSize: 12, color: '#8c8c8c', marginTop: 8 }}>
              导出当前勾选的客户数据
            </div>
          </Card>
          <Card size="small" hoverable onClick={handleExportByFilter} style={{ cursor: 'pointer' }}>
            <Statistic title="按筛选条件导出" value={total} suffix="人" />
            <div style={{ fontSize: 12, color: '#8c8c8c', marginTop: 8 }}>
              导出符合当前筛选条件的所有客户数据
            </div>
          </Card>
        </Space>
      </Modal>
    </div>
  );
}

function getLoyaltyTag(level) {
  const colors = {
    platinum: 'purple',
    gold: 'gold',
    silver: 'blue',
    bronze: 'orange',
    new: 'default'
  };
  const names = {
    platinum: '铂金',
    gold: '黄金',
    silver: '白银',
    bronze: '青铜',
    new: '新客户'
  };
  return <Tag color={colors[level]}>{names[level] || level}</Tag>;
}

function getLifecycleTag(stage) {
  const colors = {
    acquisition: 'default',
    new: 'cyan',
    active: 'green',
    growth: 'blue',
    loyal: 'purple',
    at_risk: 'orange',
    churned: 'red'
  };
  const names = {
    acquisition: '获客期',
    new: '新客户',
    active: '活跃期',
    growth: '成长期',
    loyal: '忠诚期',
    at_risk: '风险期',
    churned: '流失期'
  };
  return <Tag color={colors[stage]}>{names[stage] || stage}</Tag>;
}

export default CustomerList;
