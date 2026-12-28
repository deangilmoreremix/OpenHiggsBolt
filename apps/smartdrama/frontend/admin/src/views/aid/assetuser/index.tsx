import React from 'react';
import CrudPage, { type CrudConfig, type EmbeddedScope, scopedConfig } from '@/components/CrudPage';
import {
  listAssetuser, getAssetuser, addAssetuser, updateAssetuser, delAssetuser
} from '@/api/aid/assetuser';

const ASSET_TYPE = [
  { label: 'Character reference image', value: 'reference_character' },
  { label: 'Scene reference image', value: 'reference_scene' },
  { label: 'Prop reference image', value: 'reference_prop' },
  { label: 'Style', value: 'style' },
  { label: 'Pose', value: 'pose' },
  { label: 'Expression', value: 'expression' },
  { label: 'Effect', value: 'effect' },
  { label: 'File', value: 'file' },
  { label: 'Emotion', value: 'mood' },
  { label: 'Camera parameters', value: 'camera' }
];

const SOURCE_TYPE = [
  { label: 'User created', value: 'USER' },
  { label: 'Official copy', value: 'OFFICIAL_COPY' },
  { label: 'AI generated', value: 'AI_GENERATED' }
];

const config: CrudConfig = {
  title: 'User reference assets',
  permPrefix: 'aid:assetuser',
  rowKey: 'id',
  viewable: true,
  modalWidth: 720,
  api: {
    list: listAssetuser,
    get: getAssetuser,
    add: addAssetuser,
    update: updateAssetuser,
    remove: delAssetuser,
    exportUrl: '/aid/assetuser/export'
  },
  searchFields: [
    { name: 'assetName', label: 'Asset name', type: 'input' },
    { name: 'assetType', label: 'Asset type', type: 'select', options: ASSET_TYPE },
    { name: 'status', label: 'Status', type: 'dict', dictType: 'one_or_zero' }
  ],
  columns: [
    { title: 'ID', dataIndex: 'id', width: 80 },
    { title: 'User ID', dataIndex: 'userId', width: 100 },
    { title: 'Asset type', dataIndex: 'assetType', width: 120, render: (v: string) => ASSET_TYPE.find((o) => o.value === v)?.label || v },
    { title: 'Asset name', dataIndex: 'assetName', width: 160, ellipsis: true },
    { title: 'Main image', dataIndex: 'imageUrl', width: 80, render: (v: string) => v ? <img src={v} alt="" style={{ width: 40, height: 40, objectFit: 'cover', borderRadius: 4 }} /> : '-' },
    { title: 'Source', dataIndex: 'sourceType', width: 110, render: (v: string) => SOURCE_TYPE.find((o) => o.value === v)?.label || v },
    { title: 'Sort', dataIndex: 'sortOrder', width: 80 },
    { title: 'Status', dataIndex: 'status', width: 100, dictType: 'one_or_zero' },
    { title: 'Created at', dataIndex: 'createTime', dateFormat: true, width: 160 }
  ],
  formFields: [
    { name: 'userId', label: 'User ID', type: 'number', required: true },
    { name: 'assetType', label: 'Asset type', type: 'select', options: ASSET_TYPE, required: true },
    { name: 'assetName', label: 'Asset name', required: true, maxLength: 100 },
    { name: 'personalityDesc', label: 'Trait description/generation constraints', type: 'textarea', span: 24 },
    { name: 'promptText', label: 'Prompt content', type: 'textarea', span: 24 },
    { name: 'imageUrl', label: 'Main image', type: 'image', span: 24 },
    { name: 'sourceType', label: 'Source type', type: 'select', options: SOURCE_TYPE, initialValue: 'USER' },
    { name: 'sortOrder', label: 'Sort value', type: 'number', initialValue: 0 },
    { name: 'status', label: 'Status', type: 'dict', dictType: 'one_or_zero', initialValue: '0' },
    { name: 'remark', label: 'Remarks', type: 'textarea', span: 24 }
  ],
  dictTypes: ['one_or_zero']
};

export default function Page({ scope }: { scope?: EmbeddedScope } = {}) {
  return <CrudPage config={scopedConfig(config, scope)} />;
}
