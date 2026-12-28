import React from 'react';
import { Progress, Tag } from 'antd';
import CrudPage, { type CrudConfig, type EmbeddedScope, scopedConfig } from '@/components/CrudPage';
import {
  listPisodeeditor, getPisodeeditor, addPisodeeditor, updatePisodeeditor, delPisodeeditor
} from '@/api/aid/pisodeeditor';

const EXPORT_STATUS = [
  { label: 'Not exported/JSON modified', value: 0, color: 'default' },
  { label: 'Compositing', value: 1, color: 'processing' },
  { label: 'Export succeeded', value: 2, color: 'success' },
  { label: 'Export failed', value: 3, color: 'error' }
];

const config: CrudConfig = {
  title: 'Edited final video',
  permPrefix: 'aid:pisodeeditor',
  rowKey: 'id',
  viewable: true,
  modalWidth: 760,
  api: {
    list: listPisodeeditor,
    get: getPisodeeditor,
    add: addPisodeeditor,
    update: updatePisodeeditor,
    remove: delPisodeeditor,
    exportUrl: '/aid/pisodeeditor/export'
  },
  searchFields: [
    { name: 'exportStatus', label: 'Export status', type: 'select', options: EXPORT_STATUS.map((o) => ({ label: o.label, value: o.value })) }
  ],
  columns: [
    { title: 'ID', dataIndex: 'id', width: 80 },
    { title: 'Project ID', dataIndex: 'projectId', width: 100 },
    { title: 'Episode ID', dataIndex: 'episodeId', width: 100 },
    { title: 'User ID', dataIndex: 'userId', width: 100 },
    { title: 'Cover', dataIndex: 'coverUrl', width: 80, render: (v: string) => v ? <img src={v} alt="" style={{ width: 40, height: 56, objectFit: 'cover', borderRadius: 4 }} /> : '-' },
    { title: 'Export status', dataIndex: 'exportStatus', width: 130, render: (v: number) => {
      const hit = EXPORT_STATUS.find((o) => o.value === v);
      return hit ? <Tag color={hit.color}>{hit.label}</Tag> : '-';
    } },
    { title: 'Progress', dataIndex: 'exportProgress', width: 120, render: (v: number) => v != null ? <Progress percent={Number(v)} size="small" /> : '-' },
    { title: 'Task ID', dataIndex: 'exportTaskId', width: 150, ellipsis: true },
    { title: 'Created at', dataIndex: 'createTime', dateFormat: true, width: 160 }
  ],
  formFields: [
    { name: 'projectId', label: 'Parent project ID', type: 'number', required: true },
    { name: 'episodeId', label: 'Episode ID', type: 'number', required: true },
    { name: 'userId', label: 'Last modified by user ID', type: 'number' },
    { name: 'timelineJson', label: 'Project config JSON', type: 'textarea', span: 24 },
    { name: 'finalVideoUrl', label: 'Final video URL', span: 24 },
    { name: 'coverUrl', label: 'Cover image', type: 'image', span: 24 },
    { name: 'exportStatus', label: 'Export status', type: 'select', options: EXPORT_STATUS.map((o) => ({ label: o.label, value: o.value })) },
    { name: 'exportProgress', label: 'Export progress (0-100)', type: 'number' },
    { name: 'exportTaskId', label: 'Export task ID' },
    { name: 'errorMsg', label: 'Error message', type: 'textarea', span: 24 },
    { name: 'remark', label: 'Remarks', type: 'textarea', span: 24 }
  ]
};

export default function Page({ scope }: { scope?: EmbeddedScope } = {}) {
  return <CrudPage config={scopedConfig(config, scope)} />;
}
