import React, { useEffect, useState } from 'react';
import { Alert, Checkbox, Descriptions, Modal, Skeleton, Space, Table, Tag, Typography } from 'antd';
import type { OrchestrationImpact } from '@/api/aid/orchestration';

const { Text, Paragraph } = Typography;

interface Props {
  open: boolean;
  loading?: boolean;
  submitting?: boolean;
  impact?: OrchestrationImpact | null;
  replacementOptions?: { label: string; value: string }[];
  onCancel: () => void;
  onConfirm: (replacementCode?: string) => Promise<void> | void;
}

/** 有效引用存在时只展示影响，不执行自动解绑或替换。 */
export default function RetirementModal({
  open,
  loading,
  submitting,
  impact,
  replacementOptions: _replacementOptions = [],
  onCancel,
  onConfirm
}: Props) {
  const [confirmed, setConfirmed] = useState(false);

  useEffect(() => {
    if (open) {
      setConfirmed(false);
    }
  }, [open, impact?.resourceId]);

  const typeName = impact?.resourceType === 'agent' ? 'Agent' : 'Model';
  const hasReferences = (impact?.activeReferenceCount || 0) > 0;

  return (
    <Modal
      open={open}
      width={760}
      title={`${typeName}Controlled retirement`}
      okText="Confirm retirement"
      okButtonProps={{ danger: true, disabled: !impact || hasReferences || !confirmed }}
      confirmLoading={submitting}
      onCancel={onCancel}
      onOk={() => onConfirm()}
      destroyOnClose
    >
      {loading || !impact ? <Skeleton active paragraph={{ rows: 6 }} /> : (
        <Space direction="vertical" size={16} style={{ width: '100%' }}>
          <Alert
            type={hasReferences ? 'warning' : 'info'}
            showIcon
            message={hasReferences
              ? `Detected ${impact.activeReferenceCount} active references; cannot retire now`
              : 'No active references found; you can soft-retire'}
            description={hasReferences ? 'Handle each reference first; nothing is unbound or replaced automatically.'
              : 'The server rechecks references before retiring.'}
          />

          <Descriptions size="small" column={2} bordered>
            <Descriptions.Item label={`${typeName}Name`}>{impact.resourceName || '-'}</Descriptions.Item>
            <Descriptions.Item label="Stable code"><Text code>{impact.resourceCode}</Text></Descriptions.Item>
            {impact.bizCategoryCode && (
              <Descriptions.Item label="Business category" span={2}><Text code>{impact.bizCategoryCode}</Text></Descriptions.Item>
            )}
          </Descriptions>

          <Table
            rowKey="type"
            size="small"
            pagination={false}
            dataSource={(impact.references || []).filter((item) => item.count > 0)}
            locale={{ emptyText: 'No active references' }}
            columns={[
              { title: 'Referenced at', dataIndex: 'label', width: 180 },
              { title: 'Count', dataIndex: 'count', width: 80, render: (count: number) => <Tag color="orange">{count}</Tag> },
              { title: 'Reference description', dataIndex: 'action' }
            ]}
          />

          <Alert type="success" showIcon message="History data policy" description={impact.historyPolicy} />
          {!hasReferences && <Checkbox checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)}>
            <Paragraph style={{ display: 'inline', margin: 0 }}>
              I have checked the impact above and confirm retirement.
            </Paragraph>
          </Checkbox>}
        </Space>
      )}
    </Modal>
  );
}
