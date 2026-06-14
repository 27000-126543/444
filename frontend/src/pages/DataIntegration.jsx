import React, { useState } from 'react';
import {
  Card,
  Button,
  Space,
  Row,
  Col,
  Statistic,
  Progress,
  List,
  Tag,
  message,
  Timeline,
  Result,
  Divider,
  Steps
} from 'antd';
import {
  DatabaseOutlined,
  SyncOutlined,
  CheckCircleOutlined,
  CloudUploadOutlined,
  ClockCircleOutlined,
  PlayCircleOutlined
} from '@ant-design/icons';
import { integrationApi } from '../api';

const { Step } = Steps;

function DataIntegration() {
  const [loading, setLoading] = useState(false);
  const [syncResult, setSyncResult] = useState(null);
  const [dailyJobResult, setDailyJobResult] = useState(null);

  const handleSync = async () => {
    try {
      setLoading(true);
      const result = await integrationApi.sync();
      setSyncResult(result);
      message.success('数据同步完成');
    } catch (error) {
      message.error('数据同步失败');
      console.error(error);
    } finally {
      setLoading(false);
    }
  };

  const handleDailyJob = async () => {
    try {
      setLoading(true);
      const result = await integrationApi.runDailyJob();
      setDailyJobResult(result);
      message.success('每日任务执行完成');
    } catch (error) {
      message.error('每日任务执行失败');
      console.error(error);
    } finally {
      setLoading(false);
    }
  };

  const dataSources = [
    { name: 'CRM系统', type: 'crm', icon: '👥', desc: '客户基础信息同步', status: 'active' },
    { name: '订单系统', type: 'order', icon: '📦', desc: '交易记录同步', status: 'active' },
    { name: '客服系统', type: 'cs', icon: '💬', desc: '客服互动记录', status: 'active' },
    { name: '社交媒体', type: 'social', icon: '📱', desc: '社媒评论与互动', status: 'active' }
  ];

  const dailySteps = [
    { title: '数据集成', description: '多系统数据抓取与合并', key: 'integration' },
    { title: 'RFM计算', description: '客户价值评分计算', key: 'rfm' },
    { title: '标签生成', description: '多维标签智能生成', key: 'tags' },
    { title: '预警检查', description: '关键指标异常检测', key: 'alerts' },
    { title: '推荐计算', description: '销售推荐生成', key: 'recommendations' },
    { title: '报告生成', description: '洞察报告自动生成', key: 'report' }
  ];

  const getStepStatus = (key) => {
    if (!dailyJobResult) return 'wait';
    return 'finish';
  };

  return (
    <div>
      <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
        <Col span={12}>
          <Card
            title="数据同步"
            extra={
              <Button
              type="primary"
              icon={<SyncOutlined spin={loading} />}
              onClick={handleSync}
              loading={loading}
            >
              立即同步
            </Button>
            }
          >
            <p style={{ color: '#8c8c8c', marginBottom: 16 }}>
              从多个业务系统抓取客户数据，进行去重合并，智能匹配相同客户并生成唯一标识
            </p>
            <List
              dataSource={dataSources}
              renderItem={item => (
                <List.Item>
                  <List.Item.Meta
                    avatar={<span style={{ fontSize: 24 }}>{item.icon}</span>}
                    title={
                      <Space>
                        {item.name}
                        <Tag color="green">已连接</Tag>
                      </Space>
                    }
                    description={item.desc}
                  />
                  {syncResult ? (
                    <Tag color="blue">
                      {getSyncCount(syncResult, item.type)}
                    </Tag>
                  ) : (
                    <Tag color="default">等待同步</Tag>
                  )}
                </List.Item>
              )}
            />
          </Card>
        </Col>
        <Col span={12}>
          <Card
            title="每日定时任务"
            extra={
              <Button
                type="primary"
                icon={<PlayCircleOutlined />}
                onClick={handleDailyJob}
                loading={loading}
                danger
              >
                执行每日任务
              </Button>
            }
          >
            <p style={{ color: '#8c8c8c', marginBottom: 16 }}>
              每天凌晨自动执行：数据集成 → RFM计算 → 标签生成 → 预警检查 → 推荐生成 → 报告输出
            </p>
            <Steps
              direction="vertical"
              size="small"
              current={dailyJobResult ? 6 : 0}
            >
              {dailySteps.map(step => (
                <Step key={step.key} title={step.title} description={step.description} />
              ))}
            </Steps>
            <div style={{ marginTop: 16, color: '#8c8c8c', fontSize: 12 }}>
              <ClockCircleOutlined /> 每日凌晨 2:00 自动执行
            </div>
          </Card>
        </Col>
      </Row>

      <Row gutter={[16, 16]}>
        <Col span={24}>
          <Card title="数据处理流程">
            <Timeline mode="alternate">
              <Timeline.Item color="blue">
                <Card size="small" title="数据抓取">
                  <p style={{ margin: 0 }}>从CRM、订单、客服、社交媒体等系统定时抓取客户数据</p>
                </Card>
              </Timeline.Item>
              <Timeline.Item color="green">
                <Card size="small" title="数据清洗">
                  <p style={{ margin: 0 }}>去除重复数据，标准化字段格式，补充缺失信息</p>
                </Card>
              </Timeline.Item>
              <Timeline.Item color="orange">
                <Card size="small" title="智能匹配">
                  <p style={{ margin: 0 }}>基于邮箱、手机号、姓名等多维度进行客户身份匹配</p>
                </Card>
              </Timeline.Item>
              <Timeline.Item color="purple">
                <Card size="small" title="合并去重">
                  <p style={{ margin: 0 }}>合并同一客户的多源数据，生成唯一客户标识</p>
                </Card>
              </Timeline.Item>
              <Timeline.Item color="cyan">
                <Card size="small" title="唯一标识">
                  <p style={{ margin: 0 }}>生成统一的客户ID，构建客户360度视图基础</p>
                </Card>
              </Timeline.Item>
            </Timeline>
          </Card>
        </Col>
      </Row>

      <Row gutter={[16, 16]} style={{ marginTop: 16 }}>
        <Col span={8}>
          <Card>
            <Statistic
              title="数据源数量"
              value={4}
              prefix={<DatabaseOutlined style={{ color: '#1890ff' }} />}
              valueStyle={{ color: '#1890ff' }}
            />
            <div style={{ fontSize: 12, color: '#8c8c8c', marginTop: 8 }}>
              CRM、订单、客服、社交媒体
            </div>
          </Card>
        </Col>
        <Col span={8}>
          <Card>
            <Statistic
              title="匹配准确率"
              value={95.8}
              suffix="%"
              prefix={<CheckCircleOutlined style={{ color: '#52c41a' }} />}
              valueStyle={{ color: '#52c41a' }}
            />
            <Progress percent={95.8} strokeColor="#52c41a" showInfo={false} />
          </Card>
        </Col>
        <Col span={8}>
          <Card>
            <Statistic
              title="日均处理数据量"
              value={10000}
              suffix="条"
              prefix={<CloudUploadOutlined style={{ color: '#722ed1' }} />}
              valueStyle={{ color: '#722ed1' }}
            />
            <div style={{ fontSize: 12, color: '#8c8c8c', marginTop: 8 }}>
              结构化与非结构化数据
            </div>
          </Card>
        </Col>
      </Row>
    </div>
  );
}

function getSyncCount(result, type) {
  if (!result) return '-';
  const normalizedType = type.replace('cs', 'customer_service');
  if (normalizedType === 'crm' && result.crmResults) return `${result.crmResults.length} 客户`;
  if (normalizedType === 'order' && result.orderResults) return `${result.orderResults.length} 订单`;
  if (normalizedType === 'customer_service' && result.csResults) return `${result.csResults.length} 互动`;
  if (normalizedType === 'social' && result.socialResults) return `${result.socialResults.length} 互动`;
  return '-';
}

export default DataIntegration;
