import React, { useState } from 'react';
import { Image, Modal, Tag } from 'antd';
import { PlayCircleOutlined, PictureOutlined } from '@ant-design/icons';
import CrudPage, { type CrudConfig } from '@/components/CrudPage';
import ImageUpload from '@/components/ImageUpload';
import {
  listHomebanner, getHomebanner, addHomebanner, updateHomebanner, delHomebanner
} from '@/api/aid/homebanner';

/** 资源类型选项 */
const BANNER_TYPE_OPTIONS = [
  { label: 'Image', value: 'image' },
  { label: 'Video', value: 'video' },
  { label: 'Animated image', value: 'gif' }
];

/** 跳转类型选项 */
const LINK_TYPE_OPTIONS = [
  { label: 'No redirect', value: 'none' },
  { label: 'External link', value: 'external' },
  { label: 'Internal page', value: 'internal' }
];

/** 状态选项 */
const STATUS_OPTIONS = [
  { label: 'Show', value: '0' },
  { label: 'Hide', value: '1' }
];

function labelOf(options: Array<{ label: string; value: any }>, value: any) {
  return options.find((o) => o.value === value)?.label ?? value;
}

/** 资源单元格：图片/动图走 antd Image 灯箱预览，视频弹窗内联播放 */
function BannerResourceCell({ value, bannerType, cover, large }: { value?: string; bannerType?: string; cover?: string; large?: boolean }) {
  const [open, setOpen] = useState(false);
  if (!value) return <span style={{ color: '#94a3b8' }}>-</span>;

  const w = large ? 260 : 56;
  const h = large ? 150 : 34;

  if (bannerType === 'video') {
    return (
      <>
        <div
          onClick={() => setOpen(true)}
          style={{ width: w, height: h, borderRadius: large ? 8 : 6, border: '1px solid #f0f0f0', position: 'relative', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', background: cover ? `center/cover no-repeat url(${cover})` : '#1f2937' }}
          title="Click to preview video"
        >
          <PlayCircleOutlined style={{ color: '#fff', fontSize: large ? 40 : 18, textShadow: '0 1px 4px rgba(0,0,0,.6)' }} />
        </div>
        <Modal open={open} onCancel={() => setOpen(false)} footer={null} width={720} destroyOnClose title="Video preview" centered>
          <video src={value} controls autoPlay style={{ width: '100%', maxHeight: '70vh', borderRadius: 8, background: '#000' }} />
        </Modal>
      </>
    );
  }
  // 图片 / 动图：缩略图 + 点击灯箱预览
  return (
    <Image
      src={value}
      width={w}
      height={h}
      style={{ objectFit: 'cover', borderRadius: large ? 8 : 6, border: '1px solid #f0f0f0' }}
      preview={{ mask: <PictureOutlined /> }}
      fallback="data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSI1NiIgaGVpZ2h0PSIzNCI+PHJlY3Qgd2lkdGg9IjU2IiBoZWlnaHQ9IjM0IiBmaWxsPSIjZjVmNWY1Ii8+PC9zdmc+"
    />
  );
}

export default function HomebannerPage() {
  const config: CrudConfig = {
    title: 'Home banner',
    permPrefix: 'aid:homebanner',
    rowKey: 'id',
    modalWidth: 760,
    viewable: true,
    api: {
      list: listHomebanner,
      get: getHomebanner,
      add: addHomebanner,
      update: updateHomebanner,
      remove: delHomebanner,
      exportUrl: '/aid/homebanner/export'
    },
    searchFields: [
      { name: 'title', label: 'Title', type: 'input' },
      { name: 'bannerType', label: 'Resource type', type: 'select', options: BANNER_TYPE_OPTIONS },
      { name: 'status', label: 'Status', type: 'select', options: STATUS_OPTIONS }
    ],
    columns: [
      { title: 'ID', dataIndex: 'id', width: 70 },
      { title: 'Title', dataIndex: 'title', width: 160 },
      {
        title: 'Resources',
        dataIndex: 'resourceUrl',
        width: 90,
        render: (v: string, r: any) => <BannerResourceCell value={v} bannerType={r.bannerType} cover={r.coverUrl} />
      },
      {
        title: 'Cover',
        dataIndex: 'coverUrl',
        width: 90,
        render: (v: string) => <BannerResourceCell value={v} bannerType="image" />
      },
      { title: 'Type', dataIndex: 'bannerType', width: 80, render: (v: string) => <Tag>{labelOf(BANNER_TYPE_OPTIONS, v)}</Tag> },
      { title: 'Summary', dataIndex: 'summary', ellipsis: true, width: 180 },
      { title: 'Redirect', dataIndex: 'linkType', width: 90, render: (v: string) => labelOf(LINK_TYPE_OPTIONS, v) },
      { title: 'Sort', dataIndex: 'sortOrder', width: 70 },
      {
        title: 'Status', dataIndex: 'status', width: 80,
        render: (v: string) => <Tag color={v === '0' ? 'green' : 'default'}>{labelOf(STATUS_OPTIONS, v)}</Tag>
      },
      { title: 'Effective from', dataIndex: 'startTime', dateFormat: true, width: 160 },
      { title: 'Effective until', dataIndex: 'endTime', dateFormat: true, width: 160 },
      { title: 'Created at', dataIndex: 'createTime', dateFormat: true, width: 160 }
    ],
    formFields: [
      { name: 'title', label: 'Title', required: true, maxLength: 128 },
      { name: 'bannerType', label: 'Resource type', type: 'select', options: BANNER_TYPE_OPTIONS, required: true, initialValue: 'image' },
      {
        name: 'resourceUrl', label: 'Resource (image/video/animation)', span: 24, required: true, type: 'custom',
        render: () => (
          <ImageUpload maxCount={1} maxSize={20} accept="image/*,video/*" />
        ),
        viewRender: (v: any, row: any) => <BannerResourceCell value={v} bannerType={row?.bannerType} cover={row?.coverUrl} large />
      },
      {
        name: 'coverUrl', label: 'Cover (video/animation poster)', span: 24, type: 'custom',
        render: () => (
          <ImageUpload maxCount={1} maxSize={20} accept="image/*" />
        ),
        viewRender: (v: any) => <BannerResourceCell value={v} bannerType="image" large />
      },
      { name: 'summary', label: 'Summary', type: 'textarea', span: 24, maxLength: 512 },
      { name: 'linkType', label: 'Redirect type', type: 'select', options: LINK_TYPE_OPTIONS, initialValue: 'none' },
      { name: 'linkUrl', label: 'Redirect URL', maxLength: 1024, placeholder: 'External links start with http(s)://; internal ones use a relative path starting with /' },
      { name: 'sortOrder', label: 'Sort', type: 'number', initialValue: 0 },
      { name: 'status', label: 'Status', type: 'select', options: STATUS_OPTIONS, initialValue: '0' },
      { name: 'startTime', label: 'Start time', type: 'date' },
      { name: 'endTime', label: 'End time', type: 'date' },
      { name: 'remark', label: 'Remarks', type: 'textarea', span: 24, maxLength: 500 }
    ]
  };

  return <CrudPage config={config} />;
}
