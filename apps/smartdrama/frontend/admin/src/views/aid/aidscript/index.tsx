import React from 'react';
import { Tag } from 'antd';
import CrudPage, { type CrudConfig, type EmbeddedScope, scopedConfig } from '@/components/CrudPage';
import {
  listAidscript, getAidscript, addAidscript, updateAidscript, delAidscript
} from '@/api/aid/aidscript';
import {
  YES_NO_OPTIONS, SCRIPT_STATUS_OPTIONS, getLabelByValue, getAntdTagColor
} from '@/utils/enums';

const config: CrudConfig = {
  title: 'Script',
  permPrefix: 'aid:aidscript',
  rowKey: 'id',
  viewable: true,
  modalWidth: 820,
  api: {
    list: listAidscript,
    get: getAidscript,
    add: addAidscript,
    update: updateAidscript,
    remove: delAidscript,
    exportUrl: '/aid/aidscript/export'
  },
  searchFields: [
    { name: 'isExtracted', label: 'Asset extraction', type: 'select', options: YES_NO_OPTIONS },
    { name: 'status', label: 'Status', type: 'select', options: SCRIPT_STATUS_OPTIONS.map((o) => ({ label: o.label, value: o.value })) }
  ],
  columns: [
    { title: 'ID', dataIndex: 'id', width: 80 },
    { title: 'Project ID', dataIndex: 'projectId', width: 100 },
    { title: 'Episode ID', dataIndex: 'episodeId', width: 100 },
    { title: 'Extracted assets', dataIndex: 'isExtracted', width: 110, render: (v: string) => <Tag color={getAntdTagColor(YES_NO_OPTIONS, v)}>{getLabelByValue(YES_NO_OPTIONS, v)}</Tag> },
    { title: 'Series version', dataIndex: 'comicVersion', width: 100 },
    { title: 'Status', dataIndex: 'status', width: 110, render: (v: number) => <Tag color={getAntdTagColor(SCRIPT_STATUS_OPTIONS, v)}>{getLabelByValue(SCRIPT_STATUS_OPTIONS, v)}</Tag> },
    { title: 'Created at', dataIndex: 'createTime', dateFormat: true, width: 160 }
  ],
  formFields: [
    { name: 'projectId', label: 'Project ID', type: 'number', required: true },
    { name: 'episodeId', label: 'Episode ID', type: 'number', placeholder: '0 for movies' },
    { name: 'originalText', label: 'Original script', type: 'textarea', span: 24, maxLength: 50000 },
    { name: 'simplifiedText', label: 'Simplified script', type: 'textarea', span: 24, maxLength: 50000 },
    { name: 'isExtracted', label: 'Extracted assets', type: 'select', options: YES_NO_OPTIONS },
    { name: 'comicVersion', label: 'Series version', type: 'number' },
    { name: 'status', label: 'Status', type: 'select', options: SCRIPT_STATUS_OPTIONS.map((o) => ({ label: o.label, value: o.value })) },
    { name: 'remark', label: 'Remarks', type: 'textarea', span: 24 }
  ]
};

export default function Page({ scope }: { scope?: EmbeddedScope } = {}) {
  return <CrudPage config={scopedConfig(config, scope)} />;
}
