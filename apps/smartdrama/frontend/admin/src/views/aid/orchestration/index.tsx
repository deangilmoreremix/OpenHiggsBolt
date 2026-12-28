import React, { useEffect, useState } from 'react';
import { Alert, Card, Empty, Space, Tabs, Tag, Typography } from 'antd';
import { ApartmentOutlined, DeploymentUnitOutlined, RobotOutlined } from '@ant-design/icons';
import AgentPage from '@/views/agent';
import FuncConfigPage from '@/views/aid/funcconfig';
import GenAgentPoolPage from '@/views/aid/genagentpool';
import PageHeader from '@/components/PageHeader';
import { useAuth } from '@/hooks/useAuth';

const { Paragraph, Text, Title } = Typography;

const DESCRIPTIONS = {
  models: {
    title: 'Model pool',
    summary: 'Defines which underlying models each business function may use; the runtime model allow-list and ordering entry.',
    details: [
      'funcCode is a stable scene identifier, consistent with agent business categories and matrix business scenes.',
      'Model order determines fallback priority; disabled models or providers are removed automatically at runtime.',
      'Provider keys, billing rules and model capability are not changed here; underlying models are still maintained in “AI Model Management”.'
    ],
    icon: <DeploymentUnitOutlined />,
    color: 'blue'
  },
  agents: {
    title: 'Agent',
    summary: 'Packages prompts, role descriptions, default model and business category into reusable business execution units.',
    details: [
      'One model pool can link multiple agents for different roles, quality tiers or prompt versions.',
      'The default model must be in the model pool of the same business category; when empty, the pool or strategy matrix provides a fallback.',
      'Agent codes stay stable after creation to avoid dangling references in matrices, project configs and history.'
    ],
    icon: <RobotOutlined />,
    color: 'purple'
  },
  matrix: {
    title: 'Strategy matrix',
    summary: 'Arranges economy/performance defaults and candidate agents by business scene, creation mode and script type.',
    details: [
      'The matrix only references model pools and agents; it does not copy prompts, keys, prices or capabilities.',
      'The client reads the matrix default first, then the agent’s default model, then the first usable model in the pool.',
      'On save, the server rechecks agent ownership, pool membership and definition/ratio capability.'
    ],
    icon: <ApartmentOutlined />,
    color: 'cyan'
  }
} as const;

function NoPermission({ label }: { label: string }) {
  return <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={`This account has no “${label}” view permission`} />;
}

/** AI 模型池、智能体和策略矩阵的统一业务编排入口。 */
export default function AiOrchestrationPage() {
  const { hasPermi, hasPermiOr } = useAuth();
  const available = [
    { key: 'models', allowed: hasPermiOr(['aid:funcconfig:query', 'aid:funcconfig:list']) },
    { key: 'agents', allowed: hasPermi('aid:agent:list') },
    { key: 'matrix', allowed: hasPermi('aid:genagentpool:list') }
  ];
  const firstAllowed = available.find((item) => item.allowed)?.key || 'models';
  const [activeKey, setActiveKey] = useState(firstAllowed);
  const activeAllowed = available.some((item) => item.key === activeKey && item.allowed);

  useEffect(() => {
    if (!activeAllowed) setActiveKey(firstAllowed);
  }, [activeAllowed, firstAllowed]);

  const meta = DESCRIPTIONS[activeKey as keyof typeof DESCRIPTIONS];

  const page = activeKey === 'models'
    ? (available[0].allowed ? <FuncConfigPage /> : <NoPermission label="Model pool" />)
    : activeKey === 'agents'
      ? (available[1].allowed ? <AgentPage /> : <NoPermission label="Agent" />)
      : (available[2].allowed ? <GenAgentPoolPage /> : <NoPermission label="Strategy matrix" />);

  return (
    <div className="crud-page">
      <PageHeader
        title="AI business orchestration"
        desc="Organizes generation capability as “model supply → agent packaging → strategy routing”; a unified entry does not change each domain’s data and permission boundaries."
      />
      <Alert
        type="info"
        showIcon
        message="Three-layer relationship"
        description="Model pools determine available models, agents define business roles and prompts, and the strategy matrix decides which agent and model a scene prefers."
        style={{ marginBottom: 16 }}
      />
      <Card bordered={false} className="page-card">
        <Tabs
          activeKey={activeKey}
          onChange={setActiveKey}
          items={(Object.keys(DESCRIPTIONS) as (keyof typeof DESCRIPTIONS)[]).map((key) => ({
            key,
            label: <Space>{DESCRIPTIONS[key].icon}{DESCRIPTIONS[key].title}</Space>
          }))}
        />
        <div style={{ padding: '4px 4px 16px' }}>
          <Title level={5} style={{ marginTop: 0 }}>
            <Tag color={meta.color}>{meta.title}</Tag>{meta.summary}
          </Title>
          {meta.details.map((detail) => (
            <Paragraph key={detail} style={{ marginBottom: 6, color: '#64748b' }}>
              <Text type="secondary">•</Text> {detail}
            </Paragraph>
          ))}
        </div>
      </Card>
      <div style={{ marginTop: 16 }}>{page}</div>
    </div>
  );
}
