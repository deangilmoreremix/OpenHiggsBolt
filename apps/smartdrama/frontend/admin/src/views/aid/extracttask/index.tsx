import React from 'react';
import { Tag } from 'antd';
import CrudPage, { type CrudConfig, type EmbeddedScope, scopedConfig } from '@/components/CrudPage';
import {
  listExtracttask, getExtracttask
} from '@/api/aid/extracttask';
import { TASK_STATUS_OPTIONS, getAntdTagColor, getLabelByValue } from '@/utils/enums';

const config: CrudConfig = {
  title: 'Asset extraction tasks',
  permPrefix: 'aid:extracttask',
  rowKey: 'id',
  viewable: true,
  modalWidth: 720,
  hideAdd: true,
  hideEdit: true,
  hideDelete: true,
  api: {
    list: listExtracttask,
    get: getExtracttask,
    exportUrl: '/aid/extracttask/export'
  },
  searchFields: [
    {
      name: 'status',
      label: 'Status',
      type: 'select',
      options: TASK_STATUS_OPTIONS.map((o) => ({ label: o.label, value: o.value }))
    },
    { name: 'modelName', label: 'AI model name', type: 'input' }
  ],
  columns: [
    { title: 'Primary key', dataIndex: 'id', width: 80 },
    { title: 'Project ID', dataIndex: 'projectId', width: 100 },
    { title: 'Episode ID', dataIndex: 'episodeId', width: 100 },
    { title: 'User ID', dataIndex: 'userId', width: 100 },
    { title: 'Task type', dataIndex: 'taskType', width: 120 },
    {
      title: 'Status',
      dataIndex: 'status',
      width: 110,
      render: (v: string, r: any) => {
        if (!v) return '-';
        const tag = <Tag color={getAntdTagColor(TASK_STATUS_OPTIONS, v)}>{getLabelByValue(TASK_STATUS_OPTIONS, v, v)}</Tag>;
        // 排队中：附带排队位次（后端 C 端 detail 返回 queuePosition，列表若带上则展示）
        if (v === 'QUEUED' && r.queuePosition != null) {
          return <span>{tag}<span style={{ color: '#94a3b8', marginLeft: 4 }}>Page  {r.queuePosition}  items</span></span>;
        }
        return tag;
      }
    },
    { title: 'AI model name', dataIndex: 'modelName', width: 180, ellipsis: true },
    { title: 'Total extracted', dataIndex: 'totalCount', width: 90 },
    { title: 'Created at', dataIndex: 'createTime', dateFormat: true, width: 160 }
  ],
  formFields: []
};

export default function Page({ scope }: { scope?: EmbeddedScope } = {}) {
  return <CrudPage config={scopedConfig(config, scope)} />;
}
