import React, { useState } from 'react';
import { Button, Image, Modal, Space, Tag, Typography } from 'antd';
import { PlayCircleOutlined } from '@ant-design/icons';
import CrudPage, { type CrudConfig } from '@/components/CrudPage';
import ImageUpload from '@/components/ImageUpload';
import {
  listPromptlib, getPromptlib, addPromptlib, updatePromptlib, delPromptlib
} from '@/api/aid/promptlib';
import {
  PROMPT_TYPE_OPTIONS, ENABLE_STATUS_OPTIONS, getLabelByValue, getAntdTagColor
} from '@/utils/enums';

const filterCategories = [
  ...PROMPT_TYPE_OPTIONS,
  { label: 'Video style (old category)', value: 'style' },
  { label: 'Camera language (old category)', value: 'camera' },
  { label: 'Subject description (old category)', value: 'subject' }
];

function categoryLabel(value: string) {
  return filterCategories.find((option) => option.value === value)?.label
    ?? (value ? `Old category (${value})` : 'Uncategorized');
}

function isVideoPreview(src: string) {
  return /\.(mp4|webm|mov|m4v)(?:[?#]|$)/i.test(src);
}

function PromptMedia({ src: storedUrl, compact = false }: { src?: string; compact?: boolean }) {
  const [failed, setFailed] = useState(false);
  const [playing, setPlaying] = useState(false);
  const src = storedUrl && /^\/aid\/storyboard\/img\//.test(storedUrl)
    ? `${String(import.meta.env.VITE_APP_BASE_API || '').replace(/\/$/, '')}/profile${storedUrl}`
    : storedUrl;
  if (!src || failed) {
    return <Typography.Text type="secondary">{failed ? 'Failed to load preview' : 'No preview'}</Typography.Text>;
  }
  if (!isVideoPreview(src)) {
    return <Image src={src} alt="Material preview" loading="lazy" preview={!compact} onError={() => setFailed(true)}
      width={compact ? 40 : 160} height={compact ? 40 : undefined}
      style={{ objectFit: 'cover', borderRadius: 4 }} />;
  }
  if (!compact) return <video src={src} aria-label="Material video preview" controls playsInline preload="metadata"
    onError={() => setFailed(true)} style={{ display: 'block', width: '100%', maxHeight: 360 }} />;
  return (
    <>
      <Button size="small" icon={<PlayCircleOutlined />} onClick={() => setPlaying(true)}>Preview video</Button>
      <Modal title="Material preview" open={playing} onCancel={() => setPlaying(false)} footer={null}>
        {playing && <PromptMedia src={src} />}
      </Modal>
    </>
  );
}

function PromptCoverInput({ value, onChange }: { value?: string; onChange?: (next: string) => void }) {
  if (value && isVideoPreview(value)) {
    return <Space>
      <PromptMedia key={value} src={value} compact />
      <Button onClick={() => onChange?.('')}>Remove preview</Button>
    </Space>;
  }
  return <ImageUpload value={value} onChange={onChange} maxCount={1} />;
}

const config: CrudConfig = {
  title: 'Prompt material library',
  permPrefix: 'aid:promptlib',
  rowKey: 'id',
  modalWidth: 760,
  viewable: true,
  api: {
    list: listPromptlib,
    get: getPromptlib,
    add: addPromptlib,
    update: updatePromptlib,
    remove: delPromptlib,
    exportUrl: '/aid/promptlib/export'
  },
  searchFields: [
    { name: 'userId', label: 'User ID', type: 'input', placeholder: '0 is official preset' },
    { name: 'promptType', label: 'Category', type: 'select', options: filterCategories },
    { name: 'promptName', label: 'Prompt name', type: 'input' },
    { name: 'status', label: 'Status', type: 'select', options: ENABLE_STATUS_OPTIONS }
  ],
  columns: [
    { title: 'ID', dataIndex: 'id', width: 80 },
    { title: 'User ID', dataIndex: 'userId', width: 110, render: (v: any) => v == 0 ? 'Official preset' : v },
    { title: 'Category', dataIndex: 'promptType', width: 145, render: categoryLabel },
    { title: 'Name', dataIndex: 'promptName', width: 140 },
    { title: 'Preview', dataIndex: 'coverUrl', width: 120, render: (src: string) => <PromptMedia key={src} src={src} compact /> },
    { title: 'Sort', dataIndex: 'sortOrder', width: 80 },
    { title: 'Status', dataIndex: 'status', width: 100, render: (v: string) => <Tag color={getAntdTagColor(ENABLE_STATUS_OPTIONS, v)}>{getLabelByValue(ENABLE_STATUS_OPTIONS, v)}</Tag> },
    { title: 'Created at', dataIndex: 'createTime', dateFormat: true, width: 160 }
  ],
  formFields: [
    { name: 'userId', label: 'Owner user ID', type: 'number', required: true, placeholder: '0 = official preset' },
    { name: 'promptType', label: 'Prompt category', type: 'select', options: PROMPT_TYPE_OPTIONS, required: true,
      viewRender: categoryLabel },
    { name: 'promptName', label: 'Prompt name', required: true, maxLength: 100 },
    { name: 'promptContent', label: 'Prompt content', type: 'textarea', required: true, span: 24, maxLength: 5000 },
    { name: 'coverUrl', label: 'Preview material', type: 'custom', span: 24, render: () => <PromptCoverInput />,
      viewRender: (src: string) => <PromptMedia key={src} src={src} /> },
    { name: 'sortOrder', label: 'Sort', type: 'number', initialValue: 0 },
    { name: 'status', label: 'Status', type: 'select', options: ENABLE_STATUS_OPTIONS, initialValue: '0' },
    { name: 'remark', label: 'Remarks', type: 'textarea', span: 24 }
  ]
};

export default function Page() {
  return <CrudPage config={config} />;
}
