import React from 'react';
import { Button, Image, Tag } from 'antd';
import { PlayCircleOutlined } from '@ant-design/icons';
import CrudPage, { type CrudConfig, type EmbeddedScope, scopedConfig } from '@/components/CrudPage';
import {
  listGenrecord, getGenrecord
} from '@/api/aid/genrecord';
import { GEN_TYPE_OPTIONS, YES_NO_OPTIONS, getLabelByValue, getAntdTagColor } from '@/utils/enums';

const config: CrudConfig = {
  title: 'Image/video generation records',
  permPrefix: 'aid:genrecord',
  rowKey: 'id',
  viewable: true,
  modalWidth: 720,
  hideAdd: true,
  hideEdit: true,
  hideDelete: true,
  api: {
    list: listGenrecord,
    get: getGenrecord,
    exportUrl: '/aid/genrecord/export'
  },
  searchFields: [
    { name: 'genType', label: 'Generation type', type: 'select', options: GEN_TYPE_OPTIONS },
    { name: 'isSelected', label: 'Selected', type: 'select', options: YES_NO_OPTIONS }
  ],
  columns: [
    { title: 'ID', dataIndex: 'id', width: 80 },
    { title: 'User ID', dataIndex: 'userId', width: 100 },
    { title: 'Storyboard ID', dataIndex: 'storyboardId', width: 100 },
    { title: 'Generation type', dataIndex: 'genType', width: 100, render: (v: string) => getLabelByValue(GEN_TYPE_OPTIONS, v) },
    { title: 'Result preview', dataIndex: 'fileUrl', width: 90, render: (v: string, r: any) => {
      if (!v) return '-';
      const isVideo = r.genType === 'i2v' || r.genType === 'multi' || r.genType === 'edge';
      if (isVideo) return <Button type="link" size="small" title={v} icon={<PlayCircleOutlined />} onClick={() => window.open(v)} />;
      return <Image src={v} alt="" width={40} height={40} style={{ objectFit: 'cover', borderRadius: 4 }} />;
    } },
    { title: 'Model ID', dataIndex: 'modelId', width: 110 },
    { title: 'Video duration', dataIndex: 'videoDuration', width: 100 },
    { title: 'Credits used', dataIndex: 'costCredits', width: 100 },
    { title: 'Selected', dataIndex: 'isSelected', width: 100, render: (v: string) => <Tag color={getAntdTagColor(YES_NO_OPTIONS, v)}>{getLabelByValue(YES_NO_OPTIONS, v)}</Tag> },
    { title: 'Created at', dataIndex: 'createTime', dateFormat: true, width: 160 }
  ],
  formFields: [
    { name: 'userId', label: 'User ID' },
    { name: 'storyboardId', label: 'Storyboard ID' },
    { name: 'genType', label: 'Generation type' },
    { name: 'fileUrl', label: 'Result file', span: 24 },
    { name: 'modelId', label: 'Model ID' },
    { name: 'promptText', label: 'Prompt', type: 'textarea', span: 24 },
    { name: 'userInputText', label: 'Extra text', type: 'textarea', span: 24 },
    { name: 'baseImageId', label: 'Base image ID' },
    { name: 'firstImageId', label: 'First image ID' },
    { name: 'lastImageId', label: 'Last image ID' },
    { name: 'videoDuration', label: 'Video duration' },
    { name: 'soundDesc', label: 'Sound effect description', type: 'textarea', span: 24 },
    { name: 'costCredits', label: 'Credits used' },
    { name: 'isSelected', label: 'Selected' },
    { name: 'remark', label: 'Remarks', type: 'textarea', span: 24 }
  ]
};

export default function Page({ scope }: { scope?: EmbeddedScope } = {}) {
  return <CrudPage config={scopedConfig(config, scope)} />;
}
