import React from 'react';
import { Tag } from 'antd';
import CrudPage, { type CrudConfig } from '@/components/CrudPage';
import {
  listRechargepackage, getRechargepackage, addRechargepackage, updateRechargepackage, delRechargepackage
} from '@/api/aid/rechargepackage';
import { YES_NO_OPTIONS, getLabelByValue, getAntdTagColor } from '@/utils/enums';
import { useDict } from '@/hooks/useDict';

export default function RechargepackagePage() {
  const dicts = useDict('one_or_zero');
  const statusDict = dicts['one_or_zero'] || [];

  const config: CrudConfig = {
    title: 'Top-up packages',
    permPrefix: 'aid:rechargepackage',
    rowKey: 'id',
    viewable: true,
    api: {
      list: listRechargepackage,
      get: getRechargepackage,
      add: addRechargepackage,
      update: updateRechargepackage,
      remove: delRechargepackage,
      exportUrl: '/aid/rechargepackage/export'
    },
    searchFields: [
      { name: 'packageName', label: 'Package name', type: 'input' },
      { name: 'credits', label: 'Credits granted', type: 'input' },
      { name: 'status', label: 'Status', type: 'dict', dictType: 'one_or_zero' }
    ],
    columns: [
      { title: 'ID', dataIndex: 'id', width: 80 },
      { title: 'Package name', dataIndex: 'packageName', width: 160 },
      { title: 'Credits granted', dataIndex: 'credits', width: 100 },
      { title: 'List price (CNY)', dataIndex: 'originalPrice', width: 100, prefix: '¥' },
      { title: 'Discount', dataIndex: 'discount', width: 80 },
      { title: 'Paid (CNY)', dataIndex: 'payPrice', width: 100, prefix: '¥' },
      { title: 'Icon', dataIndex: 'icon', width: 80, render: (v: string) => v ? <img src={v} alt="" style={{ width: 24, height: 24, objectFit: 'cover' }} /> : '-' },
      { title: 'Description', dataIndex: 'description', ellipsis: true, width: 180 },
      { title: 'Sort', dataIndex: 'sortOrder', width: 80 },
      { title: 'Status', dataIndex: 'status', width: 100, dictType: 'one_or_zero' },
      { title: 'Remarks', dataIndex: 'remark', ellipsis: true },
      { title: 'Created at', dataIndex: 'createTime', dateFormat: true, width: 160 }
    ],
    formFields: [
      { name: 'packageName', label: 'Package name', required: true, maxLength: 64 },
      { name: 'credits', label: 'Credits granted', type: 'number', required: true },
      { name: 'originalPrice', label: 'List price (CNY)', type: 'number' },
      { name: 'discount', label: 'Discount', type: 'number', placeholder: '0.9 = 10% off' },
      { name: 'payPrice', label: 'Amount paid (CNY)', type: 'number', required: true },
      { name: 'icon', label: 'Icon', type: 'image', span: 24 },
      { name: 'sortOrder', label: 'Sort', type: 'number', initialValue: 0 },
      { name: 'status', label: 'Status', type: 'dict', dictType: 'one_or_zero', initialValue: '0' },
      { name: 'description', label: 'Description', type: 'textarea', span: 24 },
      { name: 'remark', label: 'Remarks', type: 'textarea', span: 24 }
    ],
    dictTypes: ['one_or_zero']
  };

  return <CrudPage config={config} />;
}
