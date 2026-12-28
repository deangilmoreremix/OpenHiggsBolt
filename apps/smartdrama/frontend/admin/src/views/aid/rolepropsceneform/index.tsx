import React from 'react';
import CrudPage, { type CrudConfig, type EmbeddedScope, scopedConfig } from '@/components/CrudPage';
import {
  listRolepropsceneform, getRolepropsceneform, addRolepropsceneform,
  updateRolepropsceneform, delRolepropsceneform
} from '@/api/aid/rolepropsceneform';

const config: CrudConfig = {
  title: 'Scene variant image',
  permPrefix: 'aid:rolepropsceneform',
  rowKey: 'id',
  viewable: true,
  modalWidth: 720,
  api: {
    list: listRolepropsceneform,
    get: getRolepropsceneform,
    add: addRolepropsceneform,
    update: updateRolepropsceneform,
    remove: delRolepropsceneform,
    exportUrl: '/aid/rolepropsceneform/export'
  },
  searchFields: [
    { name: 'name', label: 'Variant name', type: 'input' },
    { name: 'isUse', label: 'Enabled', type: 'dict', dictType: 'one_or_zero' }
  ],
  columns: [
    { title: 'ID', dataIndex: 'id', width: 80 },
    { title: 'Asset ID', dataIndex: 'assetId', width: 100 },
    { title: 'Project ID', dataIndex: 'projectId', width: 100 },
    { title: 'Episode ID', dataIndex: 'episodeId', width: 100 },
    { title: 'User ID', dataIndex: 'userId', width: 100 },
    { title: 'Variant name', dataIndex: 'name', width: 160, ellipsis: true },
    { title: 'Enabled', dataIndex: 'isUse', width: 100, dictType: 'one_or_zero' },
    { title: 'Created at', dataIndex: 'createTime', dateFormat: true, width: 160 }
  ],
  formFields: [
    { name: 'assetId', label: 'Linked asset ID', type: 'number', required: true },
    { name: 'projectId', label: 'Project ID', type: 'number' },
    { name: 'episodeId', label: 'Episode ID', type: 'number' },
    { name: 'userId', label: 'User ID', type: 'number' },
    { name: 'name', label: 'Variant name', required: true, maxLength: 64, placeholder: 'Casual/battle-damaged/profile, etc.' },
    { name: 'promptText', label: 'AI prompt', type: 'textarea', span: 24 },
    { name: 'isUse', label: 'Enabled', type: 'dict', dictType: 'one_or_zero', initialValue: '1' },
    { name: 'remark', label: 'Remarks', type: 'textarea', span: 24 }
  ],
  dictTypes: ['one_or_zero']
};

export default function Page({ scope }: { scope?: EmbeddedScope } = {}) {
  return <CrudPage config={scopedConfig(config, scope)} />;
}
