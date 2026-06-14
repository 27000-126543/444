import React, { useState } from 'react';
import { Layout, Menu, theme } from 'antd';
import {
  DashboardOutlined,
  TeamOutlined,
  BellOutlined,
  BarChartOutlined,
  FileTextOutlined,
  BulbOutlined,
  HistoryOutlined,
  DatabaseOutlined
} from '@ant-design/icons';
import { Routes, Route, useNavigate, useLocation } from 'react-router-dom';
import Dashboard from './pages/Dashboard';
import CustomerList from './pages/CustomerList';
import CustomerDetail from './pages/CustomerDetail';
import Alerts from './pages/Alerts';
import Recommendations from './pages/Recommendations';
import Reports from './pages/Reports';
import AuditLogs from './pages/AuditLogs';
import DataIntegration from './pages/DataIntegration';

const { Header, Sider, Content } = Layout;

const menuItems = [
  { key: '/dashboard', icon: <DashboardOutlined />, label: '数据概览' },
  { key: '/customers', icon: <TeamOutlined />, label: '客户管理' },
  { key: '/alerts', icon: <BellOutlined />, label: '预警中心' },
  { key: '/recommendations', icon: <BulbOutlined />, label: '智能推荐' },
  { key: '/reports', icon: <FileTextOutlined />, label: '报告中心' },
  { key: '/integration', icon: <DatabaseOutlined />, label: '数据集成' },
  { key: '/audit-logs', icon: <HistoryOutlined />, label: '操作日志' }
];

function App() {
  const navigate = useNavigate();
  const location = useLocation();
  const [collapsed, setCollapsed] = useState(false);
  const {
    token: { colorBgContainer, borderRadiusLG }
  } = theme.useToken();

  const selectedKey = location.pathname.startsWith('/customers/') 
    ? '/customers' 
    : location.pathname === '/' 
      ? '/dashboard' 
      : location.pathname;

  const handleMenuClick = ({ key }) => {
    navigate(key);
  };

  return (
    <Layout style={{ minHeight: '100vh' }}>
      <Sider 
        collapsible 
        collapsed={collapsed} 
        onCollapse={(value) => setCollapsed(value)}
        theme="dark"
      >
        <div style={{
          height: 64,
          margin: 16,
          background: 'rgba(255, 255, 255, 0.2)',
          borderRadius: 6,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: '#fff',
          fontWeight: 600,
          fontSize: collapsed ? 14 : 18
        }}>
          {collapsed ? 'CDP' : '客户数据平台'}
        </div>
        <Menu
          theme="dark"
          mode="inline"
          selectedKeys={[selectedKey]}
          items={menuItems}
          onClick={handleMenuClick}
        />
      </Sider>
      <Layout>
        <Header style={{
          padding: '0 24px',
          background: colorBgContainer,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          borderBottom: '1px solid #f0f0f0'
        }}>
          <div style={{ fontSize: 16, fontWeight: 500 }}>
            {menuItems.find(item => item.key === selectedKey)?.label || '客户数据平台'}
          </div>
          <div style={{ color: '#8c8c8c', fontSize: 13 }}>
            管理员
          </div>
        </Header>
        <Content style={{
          margin: '16px',
          padding: 24,
          minHeight: 280,
          background: '#f0f2f5',
          borderRadius: borderRadiusLG
        }}>
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/dashboard" element={<Dashboard />} />
            <Route path="/customers" element={<CustomerList />} />
            <Route path="/customers/:id" element={<CustomerDetail />} />
            <Route path="/alerts" element={<Alerts />} />
            <Route path="/recommendations" element={<Recommendations />} />
            <Route path="/reports" element={<Reports />} />
            <Route path="/integration" element={<DataIntegration />} />
            <Route path="/audit-logs" element={<AuditLogs />} />
          </Routes>
        </Content>
      </Layout>
    </Layout>
  );
}

export default App;
