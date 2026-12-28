import React, { useEffect, useMemo, useState } from 'react';
import {
  Avatar, Button, Card, Col, Empty, Form, Input, Modal, Row, Space, Spin, Table, Tag, Tooltip, message
} from 'antd';
import {
  ChromeOutlined, DesktopOutlined, EnvironmentOutlined, LogoutOutlined, ReloadOutlined,
  SearchOutlined, TeamOutlined, UserOutlined
} from '@ant-design/icons';
import { list as listOnline, forceLogout, forceLogoutByUser } from '@/api/monitor/online';
import { useAuth } from '@/hooks/useAuth';
import PageHeader from '@/components/PageHeader';
import StatCard from '@/components/StatCard';
import { parseTime } from '@/utils/ruoyi';
import './style.less';

/**
 * 在线用户监控（按用户聚合）
 * - 一行 = 一个在线用户；展开后显示该用户名下所有在线会话（Token）
 * - 解决"同一用户多个未过期Token被当成多个在线用户"的问题
 * - 支持强退单个会话，或一键强退该用户全部会话
 */
export default function OnlinePage() {
  const { hasPermi } = useAuth();
  const canForceLogout = hasPermi('monitor:online:forceLogout');

  const [form] = Form.useForm();
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [filters, setFilters] = useState<{ userName?: string; ipaddr?: string }>({});

  const load = async () => {
    setLoading(true);
    try {
      const res: any = await listOnline(filters);
      setRows(res.rows || res.data || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filters]);

  const stats = useMemo(() => {
    const sessions = rows.reduce((sum, r) => sum + (r.onlineCount || (r.tokens ? r.tokens.length : 0)), 0);
    const locations = new Set(
      rows.flatMap((r) => (r.tokens || []).map((t: any) => t.loginLocation)).filter(Boolean)
    );
    return { sessions, users: rows.length, locations: locations.size };
  }, [rows]);

  // 强退单个会话
  const handleLogoutToken = (token: any) => {
    forceLogout(token.tokenId).then(() => {
      message.success('Session forced offline');
      load();
    });
  };

  // 强退该用户全部会话
  const handleLogoutUser = (user: any) => {
    forceLogoutByUser(user.userId).then(() => {
      message.success('All sessions of the user forced offline');
      load();
    });
  };

  // 主表：在线用户
  const columns = [
    {
      title: 'User', dataIndex: 'userName', width: 220,
      render: (v: string, r: any) => (
        <Space>
          <Avatar size={32} icon={<UserOutlined />} className="user-avatar" />
          <div style={{ lineHeight: 1.2 }}>
            <div style={{ fontWeight: 500 }}>{v || '-'}</div>
            <div className="help-text">{r.deptName || '—'}</div>
          </div>
        </Space>
      )
    },
    {
      title: 'User ID', dataIndex: 'userId', width: 120,
      render: (v: any) => <Tag>{v ?? '-'}</Tag>
    },
    {
      title: 'Online sessions', dataIndex: 'onlineCount', width: 130,
      render: (v: number, r: any) => <Tag color="green">{v ?? (r.tokens ? r.tokens.length : 0)}  </Tag>
    },
    {
      title: 'Latest login time', dataIndex: 'lastLoginTime', width: 180,
      render: (v: any) => parseTime(v) || '-'
    },
    {
      title: 'Actions', key: 'ops', fixed: 'right' as const, width: 130,
      render: (_: any, r: any) => canForceLogout ? (
        <Button type="link" size="small" danger icon={<LogoutOutlined />}
          onClick={() => {
            Modal.confirm({
              title: 'Force offline',
              content: `Force user “${r.userName || r.userId}” offline from all ${r.onlineCount || (r.tokens ? r.tokens.length : 0)} sessions?`,
              okType: 'danger',
              onOk: () => handleLogoutUser(r)
            });
          }}
        >Force all offline</Button>
      ) : null
    }
  ];

  // 展开子表：该用户名下的会话（Token）
  const expandedRowRender = (record: any) => {
    const tokenColumns = [
      {
        title: 'Login IP', dataIndex: 'ipaddr', width: 150,
        render: (v: string) => <Tag color="blue">{v || '-'}</Tag>
      },
      {
        title: 'Login location', dataIndex: 'loginLocation', width: 180,
        render: (v: string) => <Space size={4}><EnvironmentOutlined className="muted-icon" />{v || 'Unknown'}</Space>
      },
      {
        title: 'Browser', dataIndex: 'browser', width: 160,
        render: (v: string) => v ? <Space size={4}><ChromeOutlined className="browser-icon" />{v}</Space> : '-'
      },
      {
        title: 'Operating system', dataIndex: 'os', width: 160,
        render: (v: string) => v ? <Space size={4}><DesktopOutlined className="os-icon" />{v}</Space> : '-'
      },
      {
        title: 'Login time', dataIndex: 'loginTime', width: 170,
        render: (v: any) => parseTime(v) || '-'
      },
      {
        title: 'Session ID', dataIndex: 'tokenId', width: 220, ellipsis: true,
        render: (v: string) => <Tooltip title={v}><span className="help-text">{v}</span></Tooltip>
      },
      {
        title: 'Actions', key: 'ops', fixed: 'right' as const, width: 100,
        render: (_: any, t: any) => canForceLogout ? (
          <Button type="link" size="small" danger icon={<LogoutOutlined />}
            onClick={() => {
              Modal.confirm({
                title: 'Force offline',
                content: `Force this session offline? (${t.ipaddr || t.tokenId})`,
                okType: 'danger',
                onOk: () => handleLogoutToken(t)
              });
            }}
          >Kick</Button>
        ) : null
      }
    ];
    return (
      <Table
        rowKey="tokenId"
        size="small"
        dataSource={record.tokens || []}
        columns={tokenColumns as any}
        pagination={false}
        scroll={{ x: 'max-content' }}
      />
    );
  };

  return (
    <div className="crud-page online-page">
      <PageHeader
        title="Online users"
        desc="Online sessions grouped by user; force a single session or an entire user offline"
      />
      <Row gutter={16}>
        <Col xs={24} sm={8}>
          <StatCard label="Online users" value={stats.users} icon={<TeamOutlined />} color="#6366f1" />
        </Col>
        <Col xs={24} sm={8}>
          <StatCard label="Online sessions (tokens)" value={stats.sessions} icon={<UserOutlined />} color="#16a34a" />
        </Col>
        <Col xs={24} sm={8}>
          <StatCard label="Login locations" value={stats.locations} icon={<EnvironmentOutlined />} color="#0ea5e9" />
        </Col>
      </Row>

      <Card bordered={false} className="page-card">
        <Form form={form} layout="inline" onFinish={(v) => setFilters(v)}>
          <Form.Item name="userName" label="Username"><Input allowClear placeholder="Username" style={{ width: 160 }} /></Form.Item>
          <Form.Item name="ipaddr" label="Login IP"><Input allowClear placeholder="Login IP" style={{ width: 160 }} /></Form.Item>
          <Form.Item>
            <Space>
              <Button type="primary" icon={<SearchOutlined />} htmlType="submit">Search</Button>
              <Button icon={<ReloadOutlined />} onClick={() => { form.resetFields(); setFilters({}); }}>Reset</Button>
            </Space>
          </Form.Item>
        </Form>
      </Card>

      <Card bordered={false} className="page-card">
        <Spin spinning={loading}>
          {rows.length ? (
            <Table
              rowKey="userId"
              size="middle"
              dataSource={rows}
              columns={columns as any}
              expandable={{ expandedRowRender, defaultExpandAllRows: false }}
              scroll={{ x: 'max-content' }}
              pagination={{ pageSize: 10, showSizeChanger: true, showTotal: (t) => `Total ${t} online users` }}
            />
          ) : (
            <Empty description="No online users" />
          )}
        </Spin>
      </Card>
    </div>
  );
}
