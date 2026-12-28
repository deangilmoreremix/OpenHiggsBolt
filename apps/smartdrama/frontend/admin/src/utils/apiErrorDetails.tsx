/* eslint-disable react-refresh/only-export-components -- modal helpers are invoked imperatively, not mounted for hot refresh */
import React from 'react';
import { Alert, Button, Modal, Space, Table, Tag, Typography } from 'antd';

export interface ApiReference {
  type?: string;
  id?: number | string;
  code?: string;
  name?: string;
  version?: string;
  purpose?: string;
  bindingPurpose?: string;
  modelId?: number | string;
  capabilityCode?: string;
  reason?: string;
  managementPath?: string;
}

export interface ApiErrorDetails {
  errorCode?: string;
  field?: string;
  suppliedValue?: unknown;
  reason?: string;
  allowedValues?: string[];
  catalogPath?: string;
  retryable?: boolean;
  totalReferences?: number;
  references?: ApiReference[];
}

export class ApiBusinessError extends Error {
  constructor(message: string, readonly code: number, readonly details?: ApiErrorDetails) {
    super(message);
    this.name = 'ApiBusinessError';
  }
}

/** 引用拒绝时保留服务端提供的目标与原因；只接受站内相对管理路径。 */
export function showReferenceConflict(error: unknown, title = 'This content is still in use') {
  if (!(error instanceof ApiBusinessError) || !error.details
    || !(error.details.references?.length || error.details.totalReferences
      || error.details.errorCode?.endsWith('_IN_USE'))) return false;
  const details = error.details;
  const references = details.references || [];
  Modal.info({
    title,
    width: 900,
    okText: 'Close',
    content: <Space direction="vertical" size={12} style={{ width: '100%' }}>
      <Alert type="warning" showIcon message={error.message}
        description={details.reason || 'Handle the active references below, then retry the operation.'} />
      <Typography.Text>Active references: {details.totalReferences ?? references.length}  items</Typography.Text>
      <Table size="small" rowKey={(row, index) => `${row.type}-${row.id}-${index}`}
        dataSource={references} pagination={{ pageSize: 5 }} scroll={{ x: 760 }}
        columns={[
          { title: 'Type', dataIndex: 'type', width: 100, render: (value?: string) => <Tag>{value || '--'}</Tag> },
          { title: 'Name / code', width: 220, render: (_, row: ApiReference) => <Space direction="vertical" size={0}>
            <Typography.Text>{row.name || '--'}</Typography.Text>
            <Typography.Text type="secondary" copyable={!!row.code}>{row.code || row.id || '--'}</Typography.Text>
          </Space> },
          { title: 'Version', dataIndex: 'version', width: 95, render: (value?: string) => value || '--' },
          { title: 'Model / capability', width: 150, render: (_, row: ApiReference) =>
            [row.modelId, row.capabilityCode].filter(Boolean).join(' / ') || '--' },
          { title: 'Binding purpose', width: 120, render: (_, row: ApiReference) => row.bindingPurpose || row.purpose || '--' },
          { title: 'Reason', dataIndex: 'reason', width: 190, render: (value?: string) => value || '--' },
          { title: 'Manage', width: 90, render: (_, row: ApiReference) => {
            const path = row.managementPath;
            return path?.startsWith('/') && !path.startsWith('//') && !path.includes('\\')
              ? <Button type="link" href={path}>Open</Button> : '--';
          } }
        ]} />
    </Space>
  });
  return true;
}

export function ReferenceDetailsModal({ open, title, details, loading, page, pageSize, onPage, onClose }: {
  open: boolean;
  title: string;
  details?: ApiErrorDetails;
  loading?: boolean;
  page: number;
  pageSize: number;
  onPage: (page: number, pageSize: number) => void;
  onClose: () => void;
}) {
  return <Modal open={open} title={title} width={920} footer={<Button onClick={onClose}>Close</Button>}
    onCancel={onClose}>
    <Alert showIcon type="warning" style={{ marginBottom: 16 }} message="There are still active references; it cannot be deleted"
      description={details?.reason || 'Handle the bindings in the corresponding configuration first; they are not unbound automatically.'} />
    <Table size="small" rowKey={(row, index) => `${row.type}-${row.id}-${index}`}
      loading={loading} dataSource={details?.references || []} scroll={{ x: 800 }}
      pagination={{ current: page, pageSize, total: details?.totalReferences || 0,
        showSizeChanger: true, showTotal: (total) => `Total ${total} active references`, onChange: onPage }}
      columns={[
        { title: 'Type', dataIndex: 'type', width: 100, render: (value?: string) => <Tag>{value || '--'}</Tag> },
        { title: 'Name / code', width: 230, render: (_, row: ApiReference) => <Space direction="vertical" size={0}>
          <Typography.Text>{row.name || '--'}</Typography.Text>
          <Typography.Text type="secondary" copyable={!!row.code}>{row.code || row.id || '--'}</Typography.Text>
        </Space> },
        { title: 'Version', dataIndex: 'version', width: 100, render: (value?: string) => value || '--' },
        { title: 'Model / capability', width: 150, render: (_, row: ApiReference) =>
          [row.modelId, row.capabilityCode].filter(Boolean).join(' / ') || '--' },
        { title: 'Binding purpose', width: 130, render: (_, row: ApiReference) => row.bindingPurpose || row.purpose || '--' },
        { title: 'Reason', dataIndex: 'reason', width: 190, render: (value?: string) => value || '--' },
        { title: 'Manage', width: 90, render: (_, row: ApiReference) => {
          const path = row.managementPath;
          return path?.startsWith('/') && !path.startsWith('//') && !path.includes('\\')
            ? <Button type="link" href={path}>Open</Button> : '--';
        } }
      ]} />
  </Modal>;
}
