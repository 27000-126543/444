import React, { useState, useEffect } from 'react';
import {
  Card,
  Table,
  Button,
  Space,
  Tag,
  Statistic,
  Row,
  Col,
  Modal,
  message,
  List,
  Descriptions,
  Progress
} from 'antd';
import {
  FileTextOutlined,
  FilePdfOutlined,
  FileExcelOutlined,
  ReloadOutlined,
  PlusOutlined,
  EyeOutlined,
  DownloadOutlined
} from '@ant-design/icons';
import { reportApi } from '../api';
import dayjs from 'dayjs';
import ReactECharts from 'echarts-for-react';

function Reports() {
  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(false);
  const [detailModalVisible, setDetailModalVisible] = useState(false);
  const [selectedReport, setSelectedReport] = useState(null);
  const [reportData, setReportData] = useState(null);

  useEffect(() => {
    loadReports();
  }, []);

  const loadReports = async () => {
    try {
      setLoading(true);
      const data = await reportApi.getList();
      setReports(data || []);
    } catch (error) {
      message.error('加载报告列表失败');
      console.error(error);
    } finally {
      setLoading(false);
    }
  };

  const handleGenerate = async () => {
    try {
      const result = await reportApi.generate();
      message.success('报告生成成功');
      loadReports();
    } catch (error) {
      message.error('生成报告失败');
      console.error(error);
    }
  };

  const handleViewDetail = async (id) => {
    try {
      const data = await reportApi.getDetail(id);
      setReportData(data);
      setSelectedReport(data);
      setDetailModalVisible(true);
    } catch (error) {
      message.error('加载报告详情失败');
      console.error(error);
    }
  };

  const handleDownload = (id, format) => {
    reportApi.download(id, format);
  };

  const columns = [
    {
      title: '报告类型',
      dataIndex: 'report_type',
      key: 'report_type',
      width: 150,
      render: (type) => getReportTypeTag(type)
    },
    { title: '标题', dataIndex: 'title', key: 'title' },
    {
      title: '报告周期',
      dataIndex: 'period',
      key: 'period',
      width: 120,
      render: (period) => period || '日报'
    },
    {
      title: '生成时间',
      dataIndex: 'generated_at',
      key: 'generated_at',
      width: 170,
      render: (date) => dayjs(date).format('YYYY-MM-DD HH:mm:ss')
    },
    {
      title: '生成者',
      dataIndex: 'generated_by',
      key: 'generated_by',
      width: 100
    },
    {
      title: '操作',
      key: 'action',
      width: 220,
      render: (_, record) => (
        <Space>
          <Button type="link" size="small" icon={<EyeOutlined />} onClick={() => handleViewDetail(record.id)}>
            查看
          </Button>
          <Button type="link" size="small" icon={<FilePdfOutlined />} onClick={() => handleDownload(record.id, 'pdf')}>
            PDF
          </Button>
          <Button type="link" size="small" icon={<FileExcelOutlined />} onClick={() => handleDownload(record.id, 'excel')}>
            Excel
          </Button>
        </Space>
      )
    }
  ];

  const renderReportContent = () => {
    if (!reportData?.data) return null;
    const data = reportData.data;

    const regionChartOption = {
      tooltip: { trigger: 'item' },
      series: [{
        type: 'pie',
        radius: ['40%', '70%'],
        data: (data.regionDistribution || []).map(r => ({
          value: r.count,
          name: r.region || '未知'
        }))
      }]
    };

    const valueChartOption = {
      tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
      grid: { left: '3%', right: '4%', bottom: '3%', containLabel: true },
      xAxis: { type: 'category', data: (data.valueDistribution || []).map(v => v.value_range) },
      yAxis: { type: 'value' },
      series: [{
        type: 'bar',
        data: (data.valueDistribution || []).map(v => v.count),
        itemStyle: { color: '#1890ff', borderRadius: [4, 4, 0, 0] }
      }]
    };

    const loyaltyNames = { platinum: '铂金', gold: '黄金', silver: '白银', bronze: '青铜', new: '新客户' };
    const loyaltyChartOption = {
      tooltip: { trigger: 'item' },
      series: [{
        type: 'pie',
        radius: ['40%', '70%'],
        data: (data.loyaltyDistribution || []).map(l => ({
          value: l.count,
          name: loyaltyNames[l.loyalty_level] || l.loyalty_level
        }))
      }]
    };

    return (
      <div>
        <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
          <Col span={6}>
            <Card size="small">
              <Statistic title="总客户数" value={data.customerStats?.totalCustomers || 0} />
            </Card>
          </Col>
          <Col span={6}>
            <Card size="small">
              <Statistic title="今日新增" value={data.customerStats?.newToday || 0} />
            </Card>
          </Col>
          <Col span={6}>
            <Card size="small">
              <Statistic title="活跃客户" value={data.customerStats?.activeCustomers || 0} />
            </Card>
          </Col>
          <Col span={6}>
            <Card size="small">
              <Statistic
                title="平均客户价值"
                value={data.customerStats?.avgCustomerValue || 0}
                prefix="¥"
              />
            </Card>
          </Col>
        </Row>

        <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
          <Col span={8}>
            <Card title="区域分布" size="small">
              <ReactECharts option={regionChartOption} style={{ height: 200 }} />
            </Card>
          </Col>
          <Col span={8}>
            <Card title="价值分布" size="small">
              <ReactECharts option={valueChartOption} style={{ height: 200 }} />
            </Card>
          </Col>
          <Col span={8}>
            <Card title="忠诚度分布" size="small">
              <ReactECharts option={loyaltyChartOption} style={{ height: 200 }} />
            </Card>
          </Col>
        </Row>

        <Row gutter={[16, 16]}>
          <Col span={12}>
            <Card title="流失风险分析" size="small">
              <Space direction="vertical" style={{ width: '100%' }} size="middle">
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                    <span>高风险客户</span>
                    <span style={{ color: '#ff4d4f' }}>{data.churnStats?.highRisk || 0} 人</span>
                  </div>
                  <Progress percent={data.churnStats?.highRisk || 0} strokeColor="#ff4d4f" showInfo={false} />
                </div>
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                    <span>中风险客户</span>
                    <span style={{ color: '#faad14' }}>{data.churnStats?.mediumRisk || 0} 人</span>
                  </div>
                  <Progress percent={data.churnStats?.mediumRisk || 0} strokeColor="#faad14" showInfo={false} />
                </div>
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                    <span>低风险客户</span>
                    <span style={{ color: '#52c41a' }}>{data.churnStats?.lowRisk || 0} 人</span>
                  </div>
                  <Progress percent={data.churnStats?.lowRisk || 0} strokeColor="#52c41a" showInfo={false} />
                </div>
              </Space>
            </Card>
          </Col>
          <Col span={12}>
            <Card title="互动数据统计" size="small">
              <Descriptions column={1} size="small">
                <Descriptions.Item label="总互动数">{data.interactionStats?.total || 0}</Descriptions.Item>
                <Descriptions.Item label="投诉数">{data.interactionStats?.complaints || 0}</Descriptions.Item>
              </Descriptions>
              <List
                size="small"
                header={<span style={{ fontWeight: 500 }}>按渠道分布</span>}
                dataSource={data.interactionStats?.byChannel || []}
                renderItem={item => (
                  <List.Item>
                    <span>{item.channel}</span>
                    <Tag color="blue">{item.count}</Tag>
                  </List.Item>
                )}
              />
            </Card>
          </Col>
        </Row>

        <Card title="高价值客户 TOP 10" size="small" style={{ marginTop: 16 }}>
          <List
            size="small"
            dataSource={(data.highValueCustomers || []).slice(0, 10)}
            renderItem={(item, index) => (
              <List.Item>
                <List.Item.Meta
                  avatar={<span style={{ 
                    width: 24, height: 24, borderRadius: '50%',
                    background: index < 3 ? '#faad14' : '#1890ff',
                    color: '#fff', display: 'inline-flex',
                    alignItems: 'center', justifyContent: 'center',
                    fontSize: 12, fontWeight: 600
                  }}>{index + 1}</span>}
                  title={item.name}
                  description={`${item.unified_id} · ${item.industry || '-'} · ${item.region || '-'}`}
                />
                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontWeight: 600, color: '#52c41a' }}>¥{item.customer_value?.toFixed(0)}</div>
                  <div style={{ fontSize: 12, color: '#8c8c8c' }}>
                    {loyaltyNames[item.loyalty_level] || item.loyalty_level}
                  </div>
                </div>
              </List.Item>
            )}
          />
        </Card>
      </div>
    );
  };

  return (
    <div>
      <Card
        title="报告列表"
        extra={
          <Space>
            <Button icon={<ReloadOutlined />} onClick={loadReports}>刷新</Button>
            <Button type="primary" icon={<PlusOutlined />} onClick={handleGenerate}>
              生成新报告
            </Button>
          </Space>
        }
      >
        <Table
          dataSource={reports}
          columns={columns}
          rowKey="id"
          loading={loading}
          pagination={{
            showSizeChanger: true,
            showQuickJumper: true,
            showTotal: (total) => `共 ${total} 份报告`
          }}
        />
      </Card>

      <Modal
        title={selectedReport?.title || '报告详情'}
        open={detailModalVisible}
        onCancel={() => setDetailModalVisible(false)}
        footer={[
          <Button key="close" onClick={() => setDetailModalVisible(false)}>关闭</Button>,
          <Button key="pdf" icon={<FilePdfOutlined />} onClick={() => handleDownload(selectedReport?.id, 'pdf')}>
            导出 PDF
          </Button>,
          <Button key="excel" type="primary" icon={<FileExcelOutlined />} onClick={() => handleDownload(selectedReport?.id, 'excel')}>
            导出 Excel
          </Button>
        ]}
        width={900}
      >
        {renderReportContent()}
      </Modal>
    </div>
  );
}

function getReportTypeTag(type) {
  const colors = {
    daily_insight: 'blue',
    weekly_insight: 'green',
    monthly_insight: 'purple',
    churn_analysis: 'orange',
    value_analysis: 'gold'
  };
  const names = {
    daily_insight: '日报',
    weekly_insight: '周报',
    monthly_insight: '月报',
    churn_analysis: '流失分析',
    value_analysis: '价值分析'
  };
  return <Tag color={colors[type]}>{names[type] || type}</Tag>;
}

export default Reports;
