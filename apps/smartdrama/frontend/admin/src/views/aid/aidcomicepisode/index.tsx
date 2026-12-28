import React from 'react';
import { Tag } from 'antd';
import CrudPage, { type CrudConfig, type EmbeddedScope, scopedConfig } from '@/components/CrudPage';
import {
  listAidcomicepisode, getAidcomicepisode, addAidcomicepisode, updateAidcomicepisode, delAidcomicepisode
} from '@/api/aid/aidcomicepisode';
import {
  GEN_MODE_OPTIONS, STORYBOARD_MODE_OPTIONS, CREATION_MODE_OPTIONS,
  CURRENT_STEP_OPTIONS, EPISODE_STATUS_OPTIONS, YES_NO_OPTIONS,
  getLabelByValue, getAntdTagColor
} from '@/utils/enums';

const config: CrudConfig = {
  title: 'Series',
  permPrefix: 'aid:aidcomicepisode',
  rowKey: 'id',
  viewable: true,
  modalWidth: 720,
  api: {
    list: listAidcomicepisode,
    get: getAidcomicepisode,
    add: addAidcomicepisode,
    update: updateAidcomicepisode,
    remove: delAidcomicepisode,
    exportUrl: '/aid/aidcomicepisode/export'
  },
  searchFields: [
    { name: 'episodeNo', label: 'Episode number', type: 'input' },
    { name: 'comicTitle', label: 'Episode title', type: 'input' },
    { name: 'genMode', label: 'Generation mode', type: 'select', options: GEN_MODE_OPTIONS },
    { name: 'storyboardMode', label: 'Storyboard mode', type: 'select', options: STORYBOARD_MODE_OPTIONS },
    { name: 'creationMode', label: 'Creation mode', type: 'select', options: CREATION_MODE_OPTIONS },
    { name: 'status', label: 'Status', type: 'select', options: EPISODE_STATUS_OPTIONS.map((o) => ({ label: o.label, value: o.value })) }
  ],
  columns: [
    { title: 'ID', dataIndex: 'id', width: 80 },
    { title: 'Project ID', dataIndex: 'projectId', width: 100 },
    { title: 'Episode number', dataIndex: 'episodeNo', width: 80 },
    { title: 'Episode title', dataIndex: 'comicTitle', width: 180, ellipsis: true },
    { title: 'Cover', dataIndex: 'comicCoverUrl', width: 80, render: (v: string) => v ? <img src={v} alt="" style={{ width: 40, height: 56, objectFit: 'cover', borderRadius: 4 }} /> : '-' },
    { title: 'Generation mode', dataIndex: 'genMode', width: 100, render: (v: string) => getLabelByValue(GEN_MODE_OPTIONS, v) },
    { title: 'Storyboard mode', dataIndex: 'storyboardMode', width: 100, render: (v: string) => getLabelByValue(STORYBOARD_MODE_OPTIONS, v) },
    { title: 'Creation mode', dataIndex: 'creationMode', width: 110, render: (v: string) => getLabelByValue(CREATION_MODE_OPTIONS, v) },
    { title: 'Step', dataIndex: 'currentStep', width: 120, render: (v: number) => <Tag color={getAntdTagColor(CURRENT_STEP_OPTIONS, v)}>{getLabelByValue(CURRENT_STEP_OPTIONS, v)}</Tag> },
    { title: 'Status', dataIndex: 'status', width: 110, render: (v: number) => <Tag color={getAntdTagColor(EPISODE_STATUS_OPTIONS, v)}>{getLabelByValue(EPISODE_STATUS_OPTIONS, v)}</Tag> },
    { title: 'Public', dataIndex: 'isPublic', width: 100, render: (v: string) => <Tag color={getAntdTagColor(YES_NO_OPTIONS, v)}>{getLabelByValue(YES_NO_OPTIONS, v)}</Tag> },
    { title: 'Created at', dataIndex: 'createTime', dateFormat: true, width: 160 }
  ],
  formFields: [
    { name: 'projectId', label: 'Parent project ID', type: 'number', required: true },
    { name: 'episodeNo', label: 'Episode number', type: 'number', required: true },
    { name: 'comicTitle', label: 'Episode title', required: true, span: 24 },
    { name: 'comicDesc', label: 'Episode description', type: 'textarea', span: 24 },
    { name: 'comicCoverUrl', label: 'Episode cover image', type: 'image', span: 24 },
    { name: 'genMode', label: 'Generation mode', type: 'select', options: GEN_MODE_OPTIONS },
    { name: 'storyboardMode', label: 'Storyboard mode', type: 'select', options: STORYBOARD_MODE_OPTIONS },
    { name: 'creationMode', label: 'Creation mode', type: 'select', options: CREATION_MODE_OPTIONS },
    { name: 'currentStep', label: 'Current step', type: 'select', options: CURRENT_STEP_OPTIONS.map((o) => ({ label: o.label, value: o.value })) },
    { name: 'statusReason', label: 'Status reason', type: 'textarea', span: 24 },
    { name: 'isPublic', label: 'Public', type: 'select', options: YES_NO_OPTIONS },
    { name: 'remark', label: 'Remarks', type: 'textarea', span: 24 }
  ]
};

export default function Page({ scope }: { scope?: EmbeddedScope } = {}) {
  return <CrudPage config={scopedConfig(config, scope)} />;
}
