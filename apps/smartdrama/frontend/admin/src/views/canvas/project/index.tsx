import React from 'react';
import { Alert, Button, Tag } from 'antd';
import { ReloadOutlined } from '@ant-design/icons';
import CrudPage, { type CrudConfig } from '@/components/CrudPage';
import PageHeader from '@/components/PageHeader';
import { getCanvasProject, listCanvasProjects, type CanvasProjectRow } from '@/api/canvas';
import { displayBytes, displayText } from '../common';
import Identifier from '../Identifier';
import StatusTag from '../StatusTag';
import '../style.less';

const config: CrudConfig<CanvasProjectRow> = {
  title: 'Free canvas projects',
  rowKey: 'projectId',
  perms: { query: 'aid:canvas:project:query' },
  api: {
    list: listCanvasProjects,
    get: getCanvasProject
  },
  searchFields: [
    { name: 'projectName', label: 'Project name', type: 'input', placeholder: 'Enter the project name' },
    { name: 'ownerUserId', label: 'Owner ID', type: 'input', placeholder: 'Enter a user ID' },
    {
      name: 'status',
      label: 'Project status',
      type: 'select',
      options: [
        { label: 'Active', value: 0 },
        { label: 'Disabled', value: 1 }
      ]
    }
  ],
  columns: [
    { title: 'Project ID', dataIndex: 'projectId', width: 130, render: (value) => <Identifier value={value} /> },
    { title: 'Project name', dataIndex: 'projectName', width: 200, ellipsis: true },
    {
      title: 'Owner', dataIndex: 'ownerName', width: 180,
      render: (value, row) => (
        <div>
          <div>{displayText(value)}</div>
          <Identifier value={row.ownerUserId} />
        </div>
      )
    },
    { title: 'Status', dataIndex: 'status', width: 90, render: (value) => <StatusTag status={value} /> },
    { title: 'Nodes', dataIndex: 'nodeCount', width: 80, align: 'right' },
    { title: 'Members', dataIndex: 'memberCount', width: 80, align: 'right' },
    {
      title: 'Online', dataIndex: 'onlineCount', width: 90, align: 'right',
      render: (value) => <Tag color={Number(value) > 0 ? 'green' : 'default'}>{Number(value) || 0}</Tag>
    },
    { title: 'Workspace version', dataIndex: 'revision', width: 110, align: 'right' },
    { title: 'Updated at', dataIndex: 'updateTime', width: 170, dateFormat: true }
  ],
  formFields: [
    { name: 'projectId', label: 'Project ID', disabled: true },
    { name: 'projectName', label: 'Project name', disabled: true },
    { name: 'ownerUserId', label: 'Owner ID', disabled: true },
    { name: 'ownerName', label: 'Owner name', disabled: true },
    { name: 'status', label: 'Status', disabled: true },
    { name: 'workspaceId', label: 'Workspace ID', disabled: true },
    { name: 'workspaceType', label: 'Workspace type', disabled: true },
    { name: 'schemaVersion', label: 'Schema version', disabled: true },
    { name: 'revision', label: 'Workspace version', disabled: true },
    { name: 'nodeCount', label: 'Node count', disabled: true },
    { name: 'edgeCount', label: 'Edge count', disabled: true },
    { name: 'groupCount', label: 'Group count', disabled: true },
    { name: 'memberCount', label: 'Member count', disabled: true },
    { name: 'onlineCount', label: 'Online count', disabled: true },
    {
      name: 'storageBytes', label: 'Storage used', type: 'custom', span: 24,
      viewRender: (value) => displayBytes(value)
    },
    { name: 'updateTime', label: 'Updated at', disabled: true }
  ],
  hideAdd: true,
  hideEdit: true,
  hideDelete: true,
  selectable: false,
  exportable: false,
  viewable: true,
  pageSize: 20,
  toolbarExtra: ({ refresh }) => (
    <Button icon={<ReloadOutlined />} onClick={refresh}>Refresh</Button>
  )
};

export default function CanvasProjectPage() {
  return (
    <div className="canvas-admin-page">
      <PageHeader title="Free canvas projects" desc="Read-only view of projects, workspace size and online collaboration" />
      <Alert
        className="canvas-readonly-alert"
        type="info"
        showIcon
        message="Project content and members are managed by client-side permissions; the admin offers no direct edit or delete."
      />
      <CrudPage config={config} />
    </div>
  );
}
