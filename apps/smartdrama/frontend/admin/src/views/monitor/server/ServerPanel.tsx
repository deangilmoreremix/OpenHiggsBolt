import React, { useEffect, useState } from 'react';
import { Card, Col, Descriptions, Progress, Row, Spin, Table, Tag, Button, Space } from 'antd';
import {
  CloudServerOutlined,
  DatabaseOutlined,
  HddOutlined,
  RocketOutlined,
  ReloadOutlined
} from '@ant-design/icons';
import { getServer } from '@/api/monitor/server';

const cardStyle: React.CSSProperties = {
  height: '100%',
  borderRadius: 12,
  border: '1px solid #f0f2f5'
};

const headerIconStyle: React.CSSProperties = {
  width: 32,
  height: 32,
  borderRadius: 8,
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  color: '#fff',
  fontSize: 16,
  marginRight: 10
};

/** 服务监控面板：CPU / 内存 / 服务器 / JVM / 磁盘 */
export default function ServerPanel() {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const res: any = await getServer();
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
      <div style={{ padding: 80, textAlign: 'center' }}>
        <Spin size="large" />
      </div>
    );
  }

  const cpu = data.cpu || {};
  const mem = data.mem || {};
  const jvm = data.jvm || {};
  const sys = data.sys || {};
  const sysFiles = data.sysFiles || [];

  const memUsage = Number(mem.usage) || 0;
  const cpuUsed = Number(cpu.used) || 0;
  const jvmUsage = jvm.total ? Math.round((Number(jvm.used) / Number(jvm.total)) * 100) : 0;

  const fileColumns = [
    { title: 'Mount path', dataIndex: 'dirName', width: 180 },
    { title: 'File system', dataIndex: 'sysTypeName', width: 120 },
    { title: 'Disk type', dataIndex: 'typeName', width: 100 },
    { title: 'Total size', dataIndex: 'total', width: 100 },
    { title: 'Available', dataIndex: 'free', width: 100 },
    { title: 'Used', dataIndex: 'used', width: 100 },
    {
      title: 'Used %',
      dataIndex: 'usage',
      render: (v: number) => {
        const pct = Number(v) || 0;
        const status = pct > 85 ? 'exception' : pct > 70 ? 'active' : 'normal';
        return <Progress percent={pct} size="small" status={status as any} />;
      }
    }
  ];

  return (
    <div>
      <div style={{ textAlign: 'right', marginBottom: 12 }}>
        <Button icon={<ReloadOutlined />} onClick={load}>Refresh</Button>
      </div>
      <Row gutter={[16, 16]}>
        <Col xs={24} md={12}>
          <Card
            bordered={false}
            style={cardStyle}
            bodyStyle={{ padding: 20 }}
            title={
              <span>
                <span style={{ ...headerIconStyle, background: 'linear-gradient(135deg, #2563eb 0%, #6366f1 100%)' }}>
                  <DatabaseOutlined />
                </span>
                CPU
              </span>
            }
          >
            <Descriptions column={2} size="small" colon>
              <Descriptions.Item label="Cores">{cpu.cpuNum}</Descriptions.Item>
              <Descriptions.Item label="User usage">{cpu.used}%</Descriptions.Item>
              <Descriptions.Item label="System usage">{cpu.sys}%</Descriptions.Item>
              <Descriptions.Item label="Idle">{cpu.free}%</Descriptions.Item>
            </Descriptions>
            <Progress percent={cpuUsed} status={cpuUsed > 85 ? 'exception' : 'active'} style={{ marginTop: 14 }} />
          </Card>
        </Col>

        <Col xs={24} md={12}>
          <Card
            bordered={false}
            style={cardStyle}
            bodyStyle={{ padding: 20 }}
            title={
              <span>
                <span style={{ ...headerIconStyle, background: 'linear-gradient(135deg, #06b6d4 0%, #3b82f6 100%)' }}>
                  <HddOutlined />
                </span>
                Memory
              </span>
            }
          >
            <Descriptions column={2} size="small" colon>
              <Descriptions.Item label="Total memory">{mem.total} GB</Descriptions.Item>
              <Descriptions.Item label="Used memory">{mem.used} GB</Descriptions.Item>
              <Descriptions.Item label="Free memory">{mem.free} GB</Descriptions.Item>
              <Descriptions.Item label="Utilization">
                <Tag color={memUsage > 85 ? 'error' : memUsage > 70 ? 'warning' : 'success'}>{memUsage}%</Tag>
              </Descriptions.Item>
            </Descriptions>
            <Progress percent={memUsage} status={memUsage > 85 ? 'exception' : 'active'} style={{ marginTop: 14 }} />
          </Card>
        </Col>

        <Col xs={24} md={12}>
          <Card
            bordered={false}
            style={cardStyle}
            bodyStyle={{ padding: 20 }}
            title={
              <span>
                <span style={{ ...headerIconStyle, background: 'linear-gradient(135deg, #f59e0b 0%, #f97316 100%)' }}>
                  <CloudServerOutlined />
                </span>
                Server info
              </span>
            }
          >
            <Descriptions column={1} size="small" colon>
              <Descriptions.Item label="Server name">{sys.computerName}</Descriptions.Item>
              <Descriptions.Item label="Server IP">{sys.computerIp}</Descriptions.Item>
              <Descriptions.Item label="Project path">{sys.userDir}</Descriptions.Item>
              <Descriptions.Item label="Operating system">{sys.osName}</Descriptions.Item>
              <Descriptions.Item label="Architecture">{sys.osArch}</Descriptions.Item>
            </Descriptions>
          </Card>
        </Col>

        <Col xs={24} md={12}>
          <Card
            bordered={false}
            style={cardStyle}
            bodyStyle={{ padding: 20 }}
            title={
              <span>
                <span style={{ ...headerIconStyle, background: 'linear-gradient(135deg, #64748b 0%, #475569 100%)' }}>
                  <RocketOutlined />
                </span>
                Java VM info
              </span>
            }
          >
            <Descriptions column={2} size="small" colon>
              <Descriptions.Item label="JVM name" span={2}>{jvm.name}</Descriptions.Item>
              <Descriptions.Item label="JVM version">{jvm.version}</Descriptions.Item>
              <Descriptions.Item label="Started at">{jvm.startTime}</Descriptions.Item>
              <Descriptions.Item label="Uptime" span={2}>{jvm.runTime}</Descriptions.Item>
              <Descriptions.Item label="Total memory">{jvm.total} MB</Descriptions.Item>
              <Descriptions.Item label="Used memory">{jvm.used} MB</Descriptions.Item>
              <Descriptions.Item label="Install path" span={2}>{jvm.home}</Descriptions.Item>
            </Descriptions>
            <Progress percent={jvmUsage} status={jvmUsage > 85 ? 'exception' : 'active'} style={{ marginTop: 14 }} />
          </Card>
        </Col>

        <Col span={24}>
          <Card bordered={false} style={{ ...cardStyle, height: 'auto' }} bodyStyle={{ padding: 20 }} title="Disk status">
            <Table
              rowKey={(r: any, i: any) => `${r.dirName}-${i}`}
              size="small"
              columns={fileColumns}
              dataSource={sysFiles}
              pagination={false}
            />
          </Card>
        </Col>
      </Row>
    </div>
  );
}
