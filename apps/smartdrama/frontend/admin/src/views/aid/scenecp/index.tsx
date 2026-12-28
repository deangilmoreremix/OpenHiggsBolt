import React from 'react';
import CrudPage, { type CrudConfig, type EmbeddedScope, scopedConfig } from '@/components/CrudPage';
import {
  listScenecp, getScenecp, addScenecp, updateScenecp, delScenecp
} from '@/api/aid/scenecp';

const ASSET_TYPE_SHORT = [
  { label: 'Scene', value: 'scene' },
  { label: 'Character', value: 'character' },
  { label: 'Prop', value: 'prop' }
];

const config: CrudConfig = {
  title: 'Character, prop and scene',
  permPrefix: 'aid:scenecp',
  rowKey: 'id',
  viewable: true,
  api: {
    list: listScenecp,
    get: getScenecp,
    add: addScenecp,
    update: updateScenecp,
    remove: delScenecp,
    exportUrl: '/aid/scenecp/export'
  },
  searchFields: [
    { name: 'name', label: 'Name', type: 'input' },
    { name: 'assetType', label: 'Type', type: 'select', options: ASSET_TYPE_SHORT }
  ],
  columns: [
    { title: 'ID', dataIndex: 'id', width: 80 },
    { title: 'Project ID', dataIndex: 'projectId', width: 100 },
    { title: 'Episode ID', dataIndex: 'episodeId', width: 100 },
    { title: 'User ID', dataIndex: 'userId', width: 100 },
    { title: 'Name', dataIndex: 'name', width: 160, ellipsis: true },
    { title: 'Type', dataIndex: 'assetType', width: 100, render: (v: string) => ASSET_TYPE_SHORT.find((o) => o.value === v)?.label || v },
    { title: 'Created at', dataIndex: 'createTime', dateFormat: true, width: 160 }
  ],
  formFields: [
    { name: 'projectId', label: 'Project ID', type: 'number', required: true },
    { name: 'episodeId', label: 'Episode ID', type: 'number' },
    { name: 'userId', label: 'User ID', type: 'number' },
    { name: 'name', label: 'Name', required: true },
    { name: 'assetType', label: 'Type', type: 'select', options: ASSET_TYPE_SHORT, required: true },
    { name: 'remark', label: 'Remarks', type: 'textarea', span: 24 }
  ]
};

export default function Page({ scope }: { scope?: EmbeddedScope } = {}) {
  return <CrudPage config={scopedConfig(config, scope)} />;
}
