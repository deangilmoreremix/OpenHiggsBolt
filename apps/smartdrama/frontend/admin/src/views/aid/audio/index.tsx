import React from 'react';
import { Tag } from 'antd';
import CrudPage, { type CrudConfig } from '@/components/CrudPage';
import {
  listAudioRecord, getAudioRecord
} from '@/api/aid/audio';
import { AUDIO_SOURCE_OPTIONS, YES_NO_OPTIONS, getLabelByValue, getAntdTagColor } from '@/utils/enums';

const config: CrudConfig = {
  title: 'Storyboard dubbing business records',
  permPrefix: 'aid:audiorecord',
  rowKey: 'id',
  modalWidth: 720,
  hideAdd: true,
  hideEdit: true,
  hideDelete: true,
  api: {
    list: listAudioRecord,
    get: getAudioRecord,
    exportUrl: '/aid/audiorecord/export'
  },
  searchFields: [
    { name: 'userId', label: 'User ID', type: 'input' },
    { name: 'storyboardId', label: 'Storyboard ID', type: 'input' },
    { name: 'audioSource', label: 'Dubbing source', type: 'select', options: AUDIO_SOURCE_OPTIONS.map((o) => ({ label: o.label, value: o.value })) },
    { name: 'enableLipSync', label: 'Lip sync on', type: 'select', options: YES_NO_OPTIONS }
  ],
  columns: [
    { title: 'ID', dataIndex: 'id', width: 80 },
    { title: 'User ID', dataIndex: 'userId', width: 100 },
    { title: 'Storyboard ID', dataIndex: 'storyboardId', width: 100 },
    { title: 'Dubbing source', dataIndex: 'audioSource', width: 120, render: (v: number) => getLabelByValue(AUDIO_SOURCE_OPTIONS, v) },
    { title: 'Dubbing file', dataIndex: 'audioUrl', ellipsis: true, width: 200, render: (v: string) => v ? <audio src={v} controls style={{ width: 180, height: 28 }} /> : '-' },
    { title: 'Dubbing text', dataIndex: 'ttsText', ellipsis: true, width: 200 },
    { title: 'Dubbing model ID', dataIndex: 'voiceModelId', width: 110 },
    { title: 'Voice code', dataIndex: 'timbreCode', width: 140, ellipsis: true },
    { title: 'Lip sync on', dataIndex: 'enableLipSync', width: 110, render: (v: string) => <Tag color={getAntdTagColor(YES_NO_OPTIONS, v)}>{getLabelByValue(YES_NO_OPTIONS, v)}</Tag> },
    { title: 'Lip-sync video', dataIndex: 'syncVideoUrl', ellipsis: true, width: 200 },
    { title: 'Business status', dataIndex: 'status', width: 110 },
    { title: 'Failure reason', dataIndex: 'errorMessage', width: 110 },
    { title: 'Remarks', dataIndex: 'remark', ellipsis: true },
    { title: 'Created at', dataIndex: 'createTime', dateFormat: true, width: 160 }
  ],
  formFields: []
};

export default function Page() {
  return <CrudPage config={config} />;
}
