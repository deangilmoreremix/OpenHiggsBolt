import React from 'react';
import CrudPage, { type CrudConfig } from '@/components/CrudPage';
import {
  listBalancelog,
  getBalancelog
} from '@/api/aid/balancelog';

const config: CrudConfig = {
  title: 'Balance change records',
  permPrefix: 'aid:balancelog',
  rowKey: 'id',
  viewable: true,
  hideAdd: true,
  hideEdit: true,
  hideDelete: true,
  api: {
    list: listBalancelog,
    get: getBalancelog,
    exportUrl: '/aid/balancelog/export'
  },
  searchFields: [
    { name: 'userId', label: 'User ID', type: 'input' },
    { name: 'changeType', label: 'Change type', type: 'dict', dictType: 'change_type' },
    { name: 'bizType', label: 'Business type', type: 'dict', dictType: 'biz_type' },
    { name: 'bizName', label: 'Business name', type: 'input' }
  ],
  columns: [
    { title: 'ID', dataIndex: 'id', width: 80 },
    { title: 'User ID', dataIndex: 'userId', width: 100 },
    { title: 'Change type', dataIndex: 'changeType', dictType: 'change_type', width: 110 },
    { title: 'Change amount', dataIndex: 'amount', width: 110, prefix: '¥' },
    { title: 'Before', dataIndex: 'beforeBalance', width: 110 },
    { title: 'After', dataIndex: 'afterBalance', width: 110 },
    { title: 'Business ID', dataIndex: 'relatedId', width: 110 },
    { title: 'Business type', dataIndex: 'bizType', dictType: 'biz_type', width: 120 },
    { title: 'Business name', dataIndex: 'bizName', ellipsis: true, width: 180 },
    { title: 'Remarks', dataIndex: 'remark', ellipsis: true },
    { title: 'Created at', dataIndex: 'createTime', dateFormat: true, width: 160 }
  ],
  formFields: []
};

export default function Page() {
  return <CrudPage config={config} />;
}
