import React from 'react';
import CrudPage, { type CrudConfig } from '@/components/CrudPage';
import {
  listPost,
  getPost,
  addPost,
  updatePost,
  delPost
} from '@/api/system/post';

const config: CrudConfig = {
  title: 'Post',
  permPrefix: 'system:post',
  rowKey: 'postId',
  api: {
    list: listPost,
    get: getPost,
    add: addPost,
    update: updatePost,
    remove: delPost,
    exportUrl: '/system/post/export'
  },
  searchFields: [
    { name: 'postCode', label: 'Post code', type: 'input' },
    { name: 'postName', label: 'Post name', type: 'input' },
    { name: 'status', label: 'Status', type: 'dict', dictType: 'sys_normal_disable' }
  ],
  columns: [
    { title: 'Post no.', dataIndex: 'postId', width: 100 },
    { title: 'Post code', dataIndex: 'postCode', width: 160 },
    { title: 'Post name', dataIndex: 'postName', width: 160 },
    { title: 'Post sort', dataIndex: 'postSort', width: 100 },
    { title: 'Status', dataIndex: 'status', dictType: 'sys_normal_disable', width: 100 },
    { title: 'Created at', dataIndex: 'createTime', dateFormat: true, width: 160 }
  ],
  formFields: [
    { name: 'postName', label: 'Post name', required: true, maxLength: 50 },
    { name: 'postCode', label: 'Post code', required: true, maxLength: 64 },
    { name: 'postSort', label: 'Post order', type: 'number', required: true, initialValue: 0 },
    { name: 'status', label: 'Post status', type: 'dict', dictType: 'sys_normal_disable', initialValue: '0' },
    { name: 'remark', label: 'Remarks', type: 'textarea', span: 24 }
  ]
};

export default function Page() {
  return <CrudPage config={config} />;
}
