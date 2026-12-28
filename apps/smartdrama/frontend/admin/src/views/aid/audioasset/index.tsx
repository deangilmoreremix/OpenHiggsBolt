import React, { useState } from 'react';
import { Button, Descriptions, Drawer, Tag, message } from 'antd';
import { EyeOutlined } from '@ant-design/icons';
import CrudPage, { type CrudConfig, type EmbeddedScope, scopedConfig } from '@/components/CrudPage';
import {
  listAudioAsset, getAudioAsset, delAudioAsset
} from '@/api/aid/audioasset';
import { parseTime } from '@/utils/ruoyi';
import { resolveEmotionLabel } from '../voicelibrary/constants';

export default function AudioAssetPage({ scope }: { scope?: EmbeddedScope } = {}) {
  const [detail, setDetail] = useState<any | null>(null);

  const config: CrudConfig = {
    title: 'Audio assets',
    perms: {
      remove: 'aid:audio-asset:remove',
      export: 'aid:audio-asset:export',
      query: 'aid:audio-asset:query'
    },
    rowKey: 'id',
    hideAdd: true,
    hideEdit: true,
    api: {
      list: listAudioAsset,
      get: getAudioAsset,
      remove: delAudioAsset
    },
    searchFields: [
      { name: 'projectId', label: 'Projects', type: 'input' },
      { name: 'episodeId', label: 'Series', type: 'input' },
      { name: 'storyboardId', label: 'Storyboard', type: 'input' },
      { name: 'voiceName', label: 'Voice', type: 'input', placeholder: 'Voice name' },
      { name: 'assetTitle', label: 'Title', type: 'input' },
      { name: 'audioSource', label: 'Source', type: 'select', options: [
        { label: 'AI generated', value: 1 },
        { label: 'User upload', value: 2 }
      ] }
    ],
    columns: [
      { title: 'ID', dataIndex: 'id', width: 80 },
      { title: 'User ID', dataIndex: 'userId', width: 100 },
      { title: 'Project/episode/storyboard', key: 'triple', width: 160, render: (_: any, r: any) => (
        <div style={{ fontSize: 12 }}>
          <div>Project: {r.projectId || '-'}</div>
          <div>Episode: {r.episodeId || '-'}</div>
          <div>Storyboard: {r.storyboardId || '-'}</div>
        </div>
      ) },
      { title: 'Title', dataIndex: 'assetTitle', ellipsis: true, width: 200 },
      { title: 'Voice', key: 'voice', width: 180, render: (_: any, r: any) => (
        <div style={{ fontSize: 12 }}>
          <div style={{ fontWeight: 500 }}>{r.voiceName || '-'}</div>
          <div style={{ color: '#94a3b8' }}>Code: {r.voiceCode || '-'}</div>
        </div>
      ) },
      { title: 'Source', dataIndex: 'audioSource', width: 90, render: (v: number) => v === 1 ? <Tag color="blue">AI generated</Tag> : v === 2 ? <Tag color="green">User upload</Tag> : '-' },
      { title: 'Audio', dataIndex: 'audioUrl', width: 320, render: (v: string) => v ? <audio src={v} controls preload="none" style={{ width: 300, height: 32 }} /> : '-' },
      { title: 'Format', dataIndex: 'audioFormat', width: 80 },
      { title: 'Created at', dataIndex: 'createTime', width: 160 }
    ],
    rowActions: [
      {
        label: 'Details',
        icon: <EyeOutlined />,
        perm: 'aid:audio-asset:query',
        onClick: async (row) => {
          const res: any = await getAudioAsset(row.id);
          setDetail(res.data || res);
        }
      }
    ]
  };

  const numDash = (v: any) => (v === null || v === undefined ? '-' : v);

  return (
    <>
      <CrudPage config={scopedConfig(config, scope)} />
      <Drawer open={!!detail} width={560} title={`Audio asset details #${detail?.id || ''}`} onClose={() => setDetail(null)}>
        {detail && (
          <>
            <Descriptions column={1} bordered size="small">
              <Descriptions.Item label="Asset ID">{detail.id}</Descriptions.Item>
              <Descriptions.Item label="Title">{detail.assetTitle || '-'}</Descriptions.Item>
              <Descriptions.Item label="Owner">{detail.userId || '-'}</Descriptions.Item>
              <Descriptions.Item label="Project / episode / storyboard">{detail.projectId || '-'} / {detail.episodeId || '-'} / {detail.storyboardId || '-'}</Descriptions.Item>
              <Descriptions.Item label="Voice">{detail.voiceName || '-'}  (code:  {detail.voiceCode || '-'})</Descriptions.Item>
              <Descriptions.Item label="Emotion / speed / volume / pitch">{detail.emotion ? resolveEmotionLabel(detail.emotion) : '-'} / {numDash(detail.speechRate)} / {numDash(detail.loudnessRate)} / {numDash(detail.pitch)}</Descriptions.Item>
              <Descriptions.Item label="Format / sample rate">{detail.audioFormat || '-'} / {detail.sampleRate || '-'}</Descriptions.Item>
              <Descriptions.Item label="File size (bytes)">{detail.fileSize || '-'}</Descriptions.Item>
              <Descriptions.Item label="Source">{detail.audioSource === 1 ? <Tag color="blue">AI generated</Tag> : detail.audioSource === 2 ? <Tag color="green">User upload</Tag> : '-'}</Descriptions.Item>
              <Descriptions.Item label="Linked task">Task: {detail.audioTaskId || '-'}  / media: {detail.mediaTaskId || '-'}</Descriptions.Item>
              <Descriptions.Item label="Created at">{parseTime(detail.createTime)}</Descriptions.Item>
              <Descriptions.Item label="Updated at">{parseTime(detail.updateTime)}</Descriptions.Item>
            </Descriptions>
            {detail.ttsText && (
              <div style={{ marginTop: 16 }}>
                <div style={{ fontWeight: 600, marginBottom: 4 }}>Dubbing text</div>
                <pre style={{ background: '#f5f7fa', padding: 12, borderRadius: 6, whiteSpace: 'pre-wrap', maxHeight: 200, overflow: 'auto' }}>{detail.ttsText}</pre>
              </div>
            )}
            {detail.audioUrl && (
              <div style={{ marginTop: 16 }}>
                <div style={{ fontWeight: 600, marginBottom: 4 }}>Audio preview</div>
                <audio src={detail.audioUrl} controls style={{ width: '100%' }} />
              </div>
            )}
          </>
        )}
      </Drawer>
    </>
  );
}
