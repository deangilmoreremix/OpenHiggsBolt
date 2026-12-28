import React from 'react';
import { Alert, Tag } from 'antd';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { entityId } from '@/utils/adminWorkspaces';
import CrudPage, { type CrudConfig } from '@/components/CrudPage';
import {
  listInviteRebate,
  getInviteRebate
} from '@/api/aid/inviterebate';

function RebateStatusTag({ value }: { value?: string }) {
  if (value === 'revoked') return <Tag color="orange">Withdrawn</Tag>;
  return <Tag color="success">Issued</Tag>;
}

const config: CrudConfig = {
  title: 'Invite rebate records',
  permPrefix: 'aid:inviterebate',
  rowKey: 'id',
  viewable: true,
  // 返佣记录由支付回调自动产生（发放/退款撤回），审计数据禁止任何增删改
  hideAdd: true,
  hideEdit: true,
  hideDelete: true,
  api: {
    list: listInviteRebate,
    get: getInviteRebate
  },
  searchFields: [
    { name: 'inviterUserId', label: 'Inviter ID', type: 'input' },
    { name: 'inviteeUserId', label: 'Invitee ID', type: 'input' },
    { name: 'orderNo', label: 'Order no.', type: 'input' },
    {
      name: 'status',
      label: 'Status',
      type: 'select',
      options: [
        { label: 'Issued', value: 'granted' },
        { label: 'Withdrawn', value: 'revoked' }
      ]
    }
  ],
  columns: [
    { title: 'ID', dataIndex: 'id', width: 70 },
    { title: 'Inviter ID', dataIndex: 'inviterUserId', width: 90 },
    { title: 'Inviter nickname', dataIndex: 'inviterNickName', width: 130, ellipsis: true },
    { title: 'Invitee ID', dataIndex: 'inviteeUserId', width: 100 },
    { title: 'Invitee nickname', dataIndex: 'inviteeNickName', width: 130, ellipsis: true },
    { title: 'Order no.', dataIndex: 'orderNo', width: 200, ellipsis: true },
    { title: 'Order credits', dataIndex: 'orderCredits', width: 100 },
    { title: 'Amount paid', dataIndex: 'payPrice', width: 100, prefix: '¥' },
    { title: 'Rebate rate', dataIndex: 'rebateRatio', width: 90, suffix: '%' },
    { title: 'Rebate credits', dataIndex: 'rebateAmount', width: 100 },
    {
      title: 'Status',
      dataIndex: 'status',
      width: 90,
      render: (v: string) => <RebateStatusTag value={v} />
    },
    { title: 'Remarks', dataIndex: 'remark', ellipsis: true },
    { title: 'Rebate time', dataIndex: 'createTime', dateFormat: true, width: 160 }
  ],
  formFields: []
};

export default function Page() {
  const { pathname } = useLocation();
  const [params] = useSearchParams();
  const inviter = entityId(params.get('inviterUserId'));
  const invitee = entityId(params.get('inviteeUserId'));
  if (!inviter || !invitee) return <CrudPage key="all" config={config} />;

  const filters = { inviterUserId: inviter, inviteeUserId: invitee };
  return (
    <>
      <Alert type="info" showIcon style={{ marginBottom: 8 }}
        message={'Inviter ' + inviter + ' · Invitee ' + invitee}
        action={<Link to={pathname}>View all rebate ledger</Link>} />
      <CrudPage key={inviter + ':' + invitee} config={{
        ...config,
        defaultQuery: filters,
        searchFields: config.searchFields?.filter(field => !(field.name in filters))
      }} />
    </>
  );
}
