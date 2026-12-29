import React from 'react';
import { Tag, message } from 'antd';
import { useNavigate } from 'react-router-dom';
import { entityId } from '@/utils/adminWorkspaces';
import { StopOutlined, CheckCircleOutlined } from '@ant-design/icons';
import CrudPage, { type CrudConfig } from '@/components/CrudPage';
import {
  listInviteRelation,
  getInviteRelation,
  changeInviteRelationStatus
} from '@/api/aid/inviterelation';

const channelTagMap: Record<string, { color: string; text: string }> = {
  sms: { color: 'blue', text: 'Phone number' },
  email: { color: 'cyan', text: 'Email' },
  wechat: { color: 'green', text: 'WeChat' }
};

function ChannelTag({ value }: { value?: string }) {
  if (!value) return <span>-</span>;
  const hit = channelTagMap[value];
  return hit ? <Tag color={hit.color}>{hit.text}</Tag> : <Tag>{value}</Tag>;
}

function StatusTag({ value }: { value?: string }) {
  return value === '1'
    ? <Tag color="error">Disabled</Tag>
    : <Tag color="success">Active</Tag>;
}

const config: CrudConfig = {
  title: 'Invitation relations',
  permPrefix: 'aid:inviterelation',
  rowKey: 'id',
  viewable: true,
  // 邀请关系由注册链路自动建立，后台禁止手动增删改（仅风控禁用/恢复）
  hideAdd: true,
  hideEdit: true,
  hideDelete: true,
  api: {
    list: listInviteRelation,
    get: getInviteRelation
  },
  searchFields: [
    { name: 'inviterUserId', label: 'Inviter ID', type: 'input' },
    { name: 'inviteeUserId', label: 'Invitee ID', type: 'input' },
    { name: 'inviteCode', label: 'Invite code', type: 'input' },
    {
      name: 'registerChannel',
      label: 'Sign-up channel',
      type: 'select',
      options: [
        { label: 'Phone number', value: 'sms' },
        { label: 'Email', value: 'email' },
        { label: 'WeChat', value: 'wechat' }
      ]
    },
    {
      name: 'status',
      label: 'Status',
      type: 'select',
      options: [
        { label: 'Active', value: '0' },
        { label: 'Disabled', value: '1' }
      ]
    }
  ],
  columns: [
    { title: 'ID', dataIndex: 'id', width: 70 },
    { title: 'Inviter ID', dataIndex: 'inviterUserId', width: 90 },
    { title: 'Inviter nickname', dataIndex: 'inviterNickName', width: 130, ellipsis: true },
    { title: 'Invitee ID', dataIndex: 'inviteeUserId', width: 100 },
    { title: 'Invitee nickname', dataIndex: 'inviteeNickName', width: 130, ellipsis: true },
    { title: 'Invite code', dataIndex: 'inviteCode', width: 110 },
    {
      title: 'Sign-up channel',
      dataIndex: 'registerChannel',
      width: 100,
      render: (v: string) => <ChannelTag value={v} />
    },
    { title: 'Sign-up IP', dataIndex: 'registerIp', width: 130, ellipsis: true },
    {
      title: 'Status',
      dataIndex: 'status',
      width: 90,
      render: (v: string) => <StatusTag value={v} />
    },
    { title: 'Total rebates', dataIndex: 'totalRebate', width: 100 },
    { title: 'Remarks', dataIndex: 'remark', ellipsis: true },
    { title: 'Bound at', dataIndex: 'createTime', dateFormat: true, width: 160 }
  ],
  formFields: [],
  rowActions: [
    {
      label: 'Disabled',
      icon: <StopOutlined />,
      danger: true,
      perm: 'aid:inviterelation:edit',
      visible: (row) => row.status === '0',
      confirm: (row) => `After disabling, “${row.inviterNickName || row.inviterUserId}” no longer earns rebates from this relation (past rebates unaffected). Disable?`,
      onClick: async (row, { refresh }) => {
        const res: any = await changeInviteRelationStatus({ id: row.id, status: '1', remark: 'Disabled by admin risk control' });
        message.success(res.msg || 'Disabled');
        refresh();
      }
    },
    {
      label: 'Restore',
      icon: <CheckCircleOutlined />,
      perm: 'aid:inviterelation:edit',
      visible: (row) => row.status === '1',
      confirm: () => 'After restoring, this relation again produces top-up rebates. Restore?',
      onClick: async (row, { refresh }) => {
        const res: any = await changeInviteRelationStatus({ id: row.id, status: '0', remark: 'Restored by admin' });
        message.success(res.msg || 'Restored');
        refresh();
      }
    }
  ]
};

export default function Page({ rebatePath }: { rebatePath?: string }) {
  const navigate = useNavigate();
  const relationConfig: CrudConfig = {
    ...config,
    rowActions: rebatePath ? [{
      label: 'Rebate ledger',
      perm: 'aid:inviterebate:list',
      visible: row => Boolean(entityId(String(row.inviterUserId)) && entityId(String(row.inviteeUserId))),
      onClick: row => {
        const search = new URLSearchParams({
          inviterUserId: String(row.inviterUserId),
          inviteeUserId: String(row.inviteeUserId)
        });
        navigate({ pathname: rebatePath, search: search.toString() });
      }
    }, ...(config.rowActions ?? [])] : config.rowActions
  };
  return <CrudPage config={relationConfig} />;
}
