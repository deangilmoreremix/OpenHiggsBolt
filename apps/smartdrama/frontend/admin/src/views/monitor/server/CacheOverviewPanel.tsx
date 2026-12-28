import React, { useEffect, useState } from 'react';
import { Button, Col, Descriptions, Progress, Row, Spin, Table, Tag } from 'antd';
import {
  ApiOutlined, BarChartOutlined, CheckCircleOutlined, ClockCircleOutlined, DashboardOutlined,
  DatabaseOutlined, DeploymentUnitOutlined, DesktopOutlined, FileProtectOutlined, HddOutlined,
  KeyOutlined, ReloadOutlined, SwapOutlined, TagOutlined, TeamOutlined
} from '@ant-design/icons';
import type { ColumnsType } from 'antd/es/table';
import { getCache } from '@/api/monitor/cache';
import PageCard from '@/components/PageCard';
import SectionTitle from '@/components/SectionTitle';
import StatCard from '@/components/StatCard';

interface CommandStat {
  name: string;
  value: string | number;
}

/** 缓存概览面板：Redis 基本信息 + 命令统计 + 内存信息 */
export default function CacheOverviewPanel() {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const res: any = await getCache();
      setData(res.data ?? res);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  if (loading || !data) {
    return (
      <div style={{ padding: 60, textAlign: 'center' }}>
        <Spin size="large" />
      </div>
    );
  }

  const info = data.info || {};
  const commandStats: CommandStat[] = data.commandStats || [];

  const totalCmd = commandStats.reduce((sum, c) => sum + Number(c.value || 0), 0);
  const commandColumns: ColumnsType<CommandStat> = [
    { title: 'Command', dataIndex: 'name', width: 200 },
    { title: 'Calls', dataIndex: 'value', width: 120, align: 'right' },
    {
      title: 'Share',
      width: 240,
      render: (_, r) => {
        const percent = totalCmd > 0 ? Math.round((Number(r.value) / totalCmd) * 10000) / 100 : 0;
        return <Progress percent={percent} size="small" />;
      }
    }
  ];

  const memUsage = parseFloat(info.used_memory_human || '0');

  return (
    <div>
      <PageCard className="page-card">
        <SectionTitle
          title={<><DesktopOutlined />Basic info</>}
          extra={<Button icon={<ReloadOutlined />} onClick={load}>Refresh</Button>}
        />
        <Row gutter={[16, 16]}>
          <Col xs={12} md={6}><StatCard label="Redis version" value={info.redis_version || '-'} icon={<TagOutlined />} color="#6366f1" /></Col>
          <Col xs={12} md={6}>
            <StatCard
              label="Mode"
              value={info.redis_mode === 'standalone' ? 'Standalone' : info.redis_mode === 'cluster' ? 'Cluster' : info.redis_mode || '-'}
              icon={<DeploymentUnitOutlined />}
              color="#2563eb"
            />
          </Col>
          <Col xs={12} md={6}><StatCard label="Port" value={info.tcp_port || '-'} icon={<ApiOutlined />} color="#0ea5e9" /></Col>
          <Col xs={12} md={6}><StatCard label="Clients" value={info.connected_clients || 0} icon={<TeamOutlined />} color="#16a34a" /></Col>
          <Col xs={12} md={6}><StatCard label="Uptime (days)" value={info.uptime_in_days || 0} icon={<ClockCircleOutlined />} color="#f59e0b" /></Col>
          <Col xs={12} md={6}><StatCard label="Memory used" value={info.used_memory_human || '-'} icon={<DatabaseOutlined />} color="#8b5cf6" /></Col>
          <Col xs={12} md={6}>
            <StatCard label="CPU used" value={parseFloat(info.used_cpu_user_children || 0).toFixed(2)} icon={<DashboardOutlined />} color="#ef4444" />
          </Col>
          <Col xs={12} md={6}><StatCard label="Memory config" value={info.maxmemory_human || '-'} icon={<HddOutlined />} color="#64748b" /></Col>
          <Col xs={12} md={6}>
            <StatCard
              label="AOF enabled"
              value={info.aof_enabled === '0' ? 'No' : 'Yes'}
              icon={<FileProtectOutlined />}
              color={info.aof_enabled === '0' ? '#f59e0b' : '#16a34a'}
            />
          </Col>
          <Col xs={12} md={6}>
            <StatCard
              label="RDB successful"
              value={info.rdb_last_bgsave_status || '-'}
              icon={<CheckCircleOutlined />}
              color={info.rdb_last_bgsave_status === 'ok' ? '#16a34a' : '#ef4444'}
            />
          </Col>
          <Col xs={12} md={6}><StatCard label="Total keys" value={data.dbSize || 0} icon={<KeyOutlined />} color="#06b6d4" /></Col>
          <Col xs={12} md={6}>
            <StatCard
              label="Network in/out (kbps)"
              value={`${info.instantaneous_input_kbps || 0} / ${info.instantaneous_output_kbps || 0}`}
              icon={<SwapOutlined />}
              color="#f97316"
            />
          </Col>
        </Row>
      </PageCard>

      <Row gutter={[16, 16]} style={{ marginTop: 16 }}>
        <Col xs={24} lg={12}>
          <PageCard>
            <SectionTitle title={<><BarChartOutlined />Command stats</>} />
            {commandStats.length ? (
              <Table
                rowKey="name"
                size="small"
                columns={commandColumns}
                dataSource={commandStats}
                pagination={false}
                scroll={{ y: 360 }}
              />
            ) : (
              <div className="help-text">No command statistics</div>
            )}
          </PageCard>
        </Col>
        <Col xs={24} lg={12}>
          <PageCard>
            <SectionTitle title={<><DatabaseOutlined />Memory info</>} />
            <div style={{ padding: '20px 0' }}>
              <div style={{ textAlign: 'center', marginBottom: 24 }}>
                <Progress
                  type="dashboard"
                  percent={Math.min(100, Math.round(memUsage * 10) / 10)}
                  format={() => info.used_memory_human || '-'}
                  strokeColor={{ '0%': '#60a5fa', '100%': '#3b82f6' }}
                />
                <div style={{ marginTop: 16 }}><Tag color="blue">Peak memory</Tag></div>
              </div>
              <Descriptions column={1} size="small">
                <Descriptions.Item label="Used memory">{info.used_memory_human}</Descriptions.Item>
                <Descriptions.Item label="Max memory">{info.maxmemory_human || 'No limit configured'}</Descriptions.Item>
                <Descriptions.Item label="Lua memory">{info.used_memory_lua_human}</Descriptions.Item>
                <Descriptions.Item label="Memory fragmentation ratio">{info.mem_fragmentation_ratio}</Descriptions.Item>
              </Descriptions>
            </div>
          </PageCard>
        </Col>
      </Row>
    </div>
  );
}
