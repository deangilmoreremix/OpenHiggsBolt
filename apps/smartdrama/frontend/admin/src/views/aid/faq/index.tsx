import React from 'react';
import { Tag } from 'antd';
import CrudPage, { type CrudConfig } from '@/components/CrudPage';
import {
  listFaq, getFaq, addFaq, updateFaq, delFaq
} from '@/api/aid/faq';

/** 状态选项 */
const STATUS_OPTIONS = [
  { label: 'Show', value: '0' },
  { label: 'Hide', value: '1' }
];

/** 常用分类建议（combobox 既可选用也可自定义输入，分类不固定死） */
const CATEGORY_SUGGESTIONS = [
  { label: 'Account', value: '账号' },
  { label: 'Top-up', value: '充值' },
  { label: 'Generation', value: '生成' },
  { label: 'Membership', value: '会员' },
  { label: 'Feature usage', value: '功能使用' },
  { label: 'Other', value: '其他' }
];

function labelOf(options: Array<{ label: string; value: any }>, value: any) {
  return options.find((o) => o.value === value)?.label ?? value;
}

/** 去除 HTML 标签，用于列表内容预览 */
function stripHtml(html: any): string {
  if (!html) return '';
  return String(html).replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').trim();
}

export default function FaqPage() {
  const config: CrudConfig = {
    title: 'FAQ',
    permPrefix: 'aid:faq',
    rowKey: 'id',
    modalWidth: 820,
    viewable: true,
    api: {
      list: listFaq,
      get: getFaq,
      add: addFaq,
      update: updateFaq,
      remove: delFaq,
      exportUrl: '/aid/faq/export'
    },
    searchFields: [
      { name: 'title', label: 'Question title', type: 'input' },
      { name: 'category', label: 'Category', type: 'input' },
      { name: 'status', label: 'Status', type: 'select', options: STATUS_OPTIONS }
    ],
    columns: [
      { title: 'ID', dataIndex: 'id', width: 70 },
      { title: 'Question title', dataIndex: 'title', width: 220, ellipsis: true },
      { title: 'Category', dataIndex: 'category', width: 100, render: (v: string) => (v ? <Tag>{v}</Tag> : '-') },
      {
        title: 'Content preview', dataIndex: 'content', ellipsis: true, width: 260,
        render: (v: any) => {
          const text = stripHtml(v);
          return text ? <span title={text}>{text.length > 60 ? text.slice(0, 60) + '…' : text}</span> : '-';
        }
      },
      { title: 'Sort', dataIndex: 'sortOrder', width: 70 },
      { title: 'Views', dataIndex: 'viewCount', width: 90 },
      {
        title: 'Status', dataIndex: 'status', width: 80,
        render: (v: string) => <Tag color={v === '0' ? 'green' : 'default'}>{labelOf(STATUS_OPTIONS, v)}</Tag>
      },
      { title: 'Published at', dataIndex: 'publishTime', dateFormat: true, width: 160 },
      { title: 'Created at', dataIndex: 'createTime', dateFormat: true, width: 160 }
    ],
    formFields: [
      { name: 'title', label: 'Question title', required: true, maxLength: 255 },
      { name: 'category', label: 'Category', type: 'combobox', options: CATEGORY_SUGGESTIONS, maxLength: 64, placeholder: 'Select or type a custom category' },
      { name: 'content', label: 'Question content (answer)', type: 'richtext', span: 24, required: true },
      { name: 'sortOrder', label: 'Sort', type: 'number', initialValue: 0 },
      { name: 'status', label: 'Status', type: 'select', options: STATUS_OPTIONS, initialValue: '0' },
      { name: 'publishTime', label: 'Published at', type: 'date' },
      { name: 'remark', label: 'Remarks', type: 'textarea', span: 24, maxLength: 500 }
    ]
  };

  return <CrudPage config={config} />;
}
