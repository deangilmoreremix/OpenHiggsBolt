import React, { useState } from 'react';
import { Image, Modal, Tag } from 'antd';
import { PlayCircleOutlined, PictureOutlined, VerticalAlignTopOutlined } from '@ant-design/icons';
import CrudPage, { type CrudConfig } from '@/components/CrudPage';
import ImageUpload from '@/components/ImageUpload';
import {
  listNotice, getNotice, addNotice, updateNotice, delNotice
} from '@/api/aid/notice';

/** 公告类型选项 */
const NOTICE_TYPE_OPTIONS = [
  { label: 'System announcement', value: 'system' },
  { label: 'Event announcement', value: 'activity' },
  { label: 'Update announcement', value: 'update' }
];

/** 公告类型标签颜色 */
const NOTICE_TYPE_COLORS: Record<string, string> = {
  system: 'blue',
  activity: 'orange',
  update: 'green'
};

/** 是否选项（0否 1是） */
const YES_NO_OPTIONS = [
  { label: 'No', value: '0' },
  { label: 'Yes', value: '1' }
];

/** 状态选项 */
const STATUS_OPTIONS = [
  { label: 'Show', value: '0' },
  { label: 'Hide', value: '1' }
];

function labelOf(options: Array<{ label: string; value: any }>, value: any) {
  return options.find((o) => o.value === value)?.label ?? value;
}

/** 媒体单元格：图片走灯箱预览；视频公告点击弹窗内联播放（imageUrl 作为封面） */
function NoticeMediaCell({ image, video, isVideo, large }: { image?: string; video?: string; isVideo?: boolean; large?: boolean }) {
  const [open, setOpen] = useState(false);

  const w = large ? 260 : 56;
  const h = large ? 150 : 34;

  if (isVideo && video) {
    return (
      <>
        <div
          onClick={() => setOpen(true)}
          style={{ width: w, height: h, borderRadius: large ? 8 : 6, border: '1px solid #f0f0f0', position: 'relative', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', background: image ? `center/cover no-repeat url(${image})` : '#1f2937' }}
          title="Click to preview video"
        >
          <PlayCircleOutlined style={{ color: '#fff', fontSize: large ? 40 : 18, textShadow: '0 1px 4px rgba(0,0,0,.6)' }} />
        </div>
        <Modal open={open} onCancel={() => setOpen(false)} footer={null} width={720} destroyOnClose title="Video preview" centered>
          <video src={video} controls autoPlay style={{ width: '100%', maxHeight: '70vh', borderRadius: 8, background: '#000' }} />
        </Modal>
      </>
    );
  }
  if (!image) return <span style={{ color: '#94a3b8' }}>-</span>;
  // 图片：缩略图 + 点击灯箱预览
  return (
    <Image
      src={image}
      width={w}
      height={h}
      style={{ objectFit: 'cover', borderRadius: large ? 8 : 6, border: '1px solid #f0f0f0' }}
      preview={{ mask: <PictureOutlined /> }}
      fallback="data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSI1NiIgaGVpZ2h0PSIzNCI+PHJlY3Qgd2lkdGg9IjU2IiBoZWlnaHQ9IjM0IiBmaWxsPSIjZjVmNWY1Ii8+PC9zdmc+"
    />
  );
}

export default function NoticePage() {
  const config: CrudConfig = {
    title: 'Client announcement',
    permPrefix: 'aid:notice',
    rowKey: 'id',
    modalWidth: 820,
    viewable: true,
    api: {
      list: listNotice,
      get: getNotice,
      add: addNotice,
      update: updateNotice,
      remove: delNotice,
      exportUrl: '/aid/notice/export'
    },
    searchFields: [
      { name: 'title', label: 'Title', type: 'input' },
      { name: 'noticeType', label: 'Announcement type', type: 'select', options: NOTICE_TYPE_OPTIONS },
      { name: 'isVideo', label: 'Video', type: 'select', options: YES_NO_OPTIONS },
      { name: 'status', label: 'Status', type: 'select', options: STATUS_OPTIONS }
    ],
    columns: [
      { title: 'ID', dataIndex: 'id', width: 70 },
      {
        title: 'Title', dataIndex: 'title', width: 200, ellipsis: true,
        render: (v: string, r: any) => (
          <span title={v} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, maxWidth: '100%' }}>
            {r.isTop === '1' && <VerticalAlignTopOutlined style={{ color: '#f5222d', flexShrink: 0 }} title="Move to top" />}
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{v}</span>
          </span>
        )
      },
      {
        title: 'Media',
        dataIndex: 'imageUrl',
        width: 90,
        render: (v: string, r: any) => <NoticeMediaCell image={v} video={r.videoUrl} isVideo={r.isVideo === '1'} />
      },
      { title: 'Type', dataIndex: 'noticeType', width: 96, render: (v: string) => <Tag color={NOTICE_TYPE_COLORS[v]}>{labelOf(NOTICE_TYPE_OPTIONS, v)}</Tag> },
      { title: 'Video', dataIndex: 'isVideo', width: 84, render: (v: string) => (v === '1' ? <Tag color="purple">Video</Tag> : <Tag>Image & text</Tag>) },
      { title: 'Description', dataIndex: 'description', ellipsis: true, width: 180 },
      { title: 'Sort', dataIndex: 'sortOrder', width: 70 },
      { title: 'Views', dataIndex: 'viewCount', width: 90 },
      {
        title: 'Status', dataIndex: 'status', width: 80,
        render: (v: string) => <Tag color={v === '0' ? 'green' : 'default'}>{labelOf(STATUS_OPTIONS, v)}</Tag>
      },
      { title: 'Published at', dataIndex: 'publishTime', dateFormat: true, width: 160 },
      { title: 'Effective from', dataIndex: 'startTime', dateFormat: true, width: 160 },
      { title: 'Effective until', dataIndex: 'endTime', dateFormat: true, width: 160 },
      { title: 'Created at', dataIndex: 'createTime', dateFormat: true, width: 160 }
    ],
    formFields: [
      { name: 'title', label: 'Announcement title', required: true, maxLength: 128 },
      {
        name: 'noticeType', label: 'Announcement type', type: 'select', options: NOTICE_TYPE_OPTIONS, initialValue: 'system',
        viewRender: (v: any) => <Tag color={NOTICE_TYPE_COLORS[v]}>{labelOf(NOTICE_TYPE_OPTIONS, v)}</Tag>
      },
      {
        name: 'imageUrl', label: 'Image (cover for video announcements)', span: 12, type: 'custom',
        render: () => (
          <ImageUpload maxCount={1} maxSize={20} accept="image/*" />
        ),
        viewRender: (v: any) => <NoticeMediaCell image={v} large />
      },
      {
        name: 'videoUrl', label: 'Video (upload only for video announcements)', span: 12, type: 'custom',
        render: () => (
          <ImageUpload maxCount={1} maxSize={100} accept="video/*" />
        ),
        viewRender: (v: any, row: any) => (v ? <NoticeMediaCell image={row?.imageUrl} video={v} isVideo large /> : <span style={{ color: '#94a3b8' }}>-</span>),
        // 选择「视频公告」时必须上传视频
        rules: [
          ({ getFieldValue }: any) => ({
            validator(_: any, value: any) {
              if (getFieldValue('isVideo') === '1' && !value) {
                return Promise.reject(new Error('A video announcement requires a video'));
              }
              return Promise.resolve();
            }
          })
        ]
      },
      {
        name: 'isVideo', label: 'Video announcement', type: 'select', options: YES_NO_OPTIONS, initialValue: '0',
        viewRender: (v: any) => (v === '1' ? <Tag color="purple">Video</Tag> : <Tag>Image & text</Tag>)
      },
      {
        name: 'isTop', label: 'Pinned', type: 'select', options: YES_NO_OPTIONS, initialValue: '0',
        viewRender: (v: any) => (v === '1' ? <Tag color="red">Move to top</Tag> : <Tag>No</Tag>)
      },
      { name: 'description', label: 'Announcement description', type: 'textarea', span: 24, maxLength: 512 },
      { name: 'content', label: 'Announcement content', type: 'richtext', span: 24, required: true },
      { name: 'sortOrder', label: 'Sort', type: 'number', initialValue: 0 },
      {
        name: 'status', label: 'Status', type: 'select', options: STATUS_OPTIONS, initialValue: '0',
        viewRender: (v: any) => <Tag color={v === '0' ? 'green' : 'default'}>{labelOf(STATUS_OPTIONS, v)}</Tag>
      },
      { name: 'publishTime', label: 'Published at', type: 'date' },
      { name: 'startTime', label: 'Start time', type: 'date' },
      { name: 'endTime', label: 'End time', type: 'date' },
      { name: 'remark', label: 'Remarks', type: 'textarea', span: 24, maxLength: 500 }
    ]
  };

  return <CrudPage config={config} />;
}
