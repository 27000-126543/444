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
  Select,
  DatePicker,
  message
} from 'antd';
import {
  HistoryOutlined,
  SearchOutlined,
  ReloadOutlined,
  FilterOutlined
} from '@ant-design/icons';
import { auditLogApi } from '../api';
import dayjs from 'dayjs';
import ReactECharts from 'echarts-for-react';

const { Option } = Select;
const { RangePicker } = DatePicker;

function AuditLogs() {
  const [data, setData] = useState([]);
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(false);
  const [operator, setOperator] = useState('');
  const [operation, setOperation] = useState('');
  const [targetType, setTargetType] = useState('');
  const [dateRange, setDateRange] = useState(null);
  const [pagination, setPagination] = useState({ current: 1, pageSize: 20 });
  const [total, setTotal] = useState(0);

  useEffect(() => {
    loadStats();
    loadLogs();
  }, [pagination.current, pagination.pageSize]);

  const loadStats = async () => {
    try {
      const data = await auditLogApi.getStats(7);
      setStats(data);
    } catch (error) {
      console.error('Failed to load stats:', error);
    }
  };

  const loadLogs = async () => {
    try {
      setLoading(true);
      const filters = {
        page: pagination.current,
        pageSize: pagination.pageSize
      };
      
      if (operator) filters.operator = operator;
      if (operation) filters.operation = operation;
      if (targetType) filters.targetType = targetType;
      if (dateRange && dateRange.length === 2) {
        filters.startDate = dateRange[0].format('YYYY-MM-DD');
        filters.endDate = dateRange[1].format('YYYY-MM-DD');
      }
      
      const result = await auditLogApi.getList(filters);
      if (result && result.data !== undefined) {
        setData(result.data || []);
        setTotal(result.total || 0);
      } else {
        setData(result || []);
        setTotal(result?.length || 0);
      }
    } catch (error) {
      message.error('加载操作日志失败');
      console.error(error);
    } finally {
      setLoading(false);
    }
  };

  const handleSearch = () => {
    setPagination({ ...pagination, current: 1 });
    loadLogs();
  };

  const handleReset = () => {
    setOperator('');
    setOperation('');
    setTargetType('');
    setDateRange(null);
    setPagination({ current: 1, pageSize: 20 });
    setTimeout(loadLogs, 100);
  };

  const opChartOption = stats ? {
    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
    grid: { left: '3%', right: '4%', bottom: '3%', containLabel: true },
    xAxis: { type: 'category', data: (stats.byOperation || []).map(o => o.operation) },
    yAxis: { type: 'value' },
    series: [{
      type: 'bar',
      data: (stats.byOperation || []).map(o => o.count),
      itemStyle: { color: '#722ed1', borderRadius: [4, 4, 0, 0] }
    }]
  } : {};

  const columns = [
    {
      title: 'ID',
      dataIndex: 'id',
      key: 'id',
      width: 70
    },
    {
      title: '操作人',
      dataIndex: 'operator',
      key: 'operator',
      width: 120,
      render: (op) => <Tag color="blue">{op}</Tag>
    },
    {
      title: '操作类型',
      dataIndex: 'operation',
      key: 'operation',
      width: 150,
      render: (op) => getOperationTag(op)
    },
    {
      title: '目标类型',
      dataIndex: 'target_type',
      key: 'target_type',
      width: 100,
      render: (t) => t || '-'
    },
    {
      title: '目标ID',
      dataIndex: 'target_id',
      key: 'target_id',
      width: 200,
      render: (id) => id || '-'
    },
    {
      title: '详细信息',
      dataIndex: 'details',
      key: 'details',
      render: (details) => {
        if (!details) return '-';
        if (typeof details === 'object') return JSON.stringify(details);
        return details;
      }
    },
    {
      title: 'IP地址',
      dataIndex: 'ip_address',
      key: 'ip_address',
      width: 130,
      render: (ip) => ip || '-'
    },
    {
      title: '操作时间',
      dataIndex: 'created_at',
      key: 'created_at',
      width: 170,
      render: (date) => dayjs(date).format('YYYY-MM-DD HH:mm:ss')
    }
  ];

  return (
    <div>
      <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
        <Col span={8}>
          <Card>
            <Statistic
              title={`近7天操作总数`}
              value={stats?.total || 0}
              prefix={<HistoryOutlined style={{ color: '#722ed1' }} />}
              valueStyle={{ color: '#722ed1' }}
            />
          </Card>
        </Col>
        <Col span={16}>
          <Card title="操作类型分布 (近7天)" size="small">
            <ReactECharts option={opChartOption} style={{ height: 120 }} />
          </Card>
        </Col>
      </Row>

      <Card style={{ marginBottom: 16 }} title="筛选条件">
        <Row gutter={[16, 0]}>
          <Col span={5}>
            <Input
              placeholder="操作人"
              value={operator}
              onChange={(e) => setOperator(e.target.value)}
              allowClear
              prefix={<SearchOutlined />}
            />
          </Col>
          <Col span={5}>
            <Input
              placeholder="操作类型"
              value={operation}
              onChange={(e) => setOperation(e.target.value)}
              allowClear
              prefix={<SearchOutlined />}
            />
          </Col>
          <Col span={5}>
            <Select
              placeholder="目标类型"
              value={targetType || undefined}
              onChange={setTargetType}
              allowClear
              style={{ width: '100%' }}
            >
              <Option value="customer">客户</Option>
              <Option value="alert">预警</Option>
              <Option value="report">报告</Option>
              <Option value="recommendation">推荐</Option>
              <Option value="data_integration">数据集成</Option>
              <Option value="system_job">系统任务</Option>
            </Select>
          </Col>
          <Col span={5}>
            <RangePicker
              value={dateRange}
              onChange={setDateRange}
              style={{ width: '100%' }}
            />
          </Col>
          <Col span={4}>
            <Space>
              <Button type="primary" icon={<SearchOutlined />} onClick={handleSearch}>
                查询
              </Button>
              <Button icon={<ReloadOutlined />} onClick={handleReset}>
                重置
              </Button>
            </Space>
          </Col>
        </Row>
      </Card>

      <Card
        title="操作日志"
        extra={
          <Button icon={<ReloadOutlined />} onClick={loadLogs}>
            刷新
          </Button>
        }
      >
        <Table
          dataSource={data}
          columns={columns}
          rowKey="id"
          loading={loading}
          pagination={{
            current: pagination.current,
            pageSize: pagination.pageSize,
            total,
            showSizeChanger: true,
            showQuickJumper: true,
            showTotal: (total) => `共 ${total} 条记录`
          }}
          onChange={(page) => setPagination({ current: page.current, pageSize: page.pageSize })}
          size="small"
        />
      </Card>
    </div>
  );
}

function getOperationTag(operation) {
  const colors = {
    '查询': 'blue',
    '查看': 'blue',
    '导出': 'green',
    '生成': 'purple',
    '计算': 'purple',
    '分配': 'orange',
    '处理': 'orange',
    '创建': 'green',
    '更新': 'blue',
    '删除': 'red',
    '同步': 'cyan',
    '执行': 'geekblue'
  };
  
  let color = 'default';
  for (const [key, value] of Object.entries(colors)) {
    if (operation && operation.includes(key)) {
      color = value;
      break;
    }
  }
  
  return <Tag color={color}>{operation}</Tag>;
}

export default AuditLogs;
