import React from 'react';
import { Tag } from 'antd';
import CrudPage, { type CrudConfig, type EmbeddedScope, scopedConfig } from '@/components/CrudPage';
import {
  listAidproject, getAidproject, addAidproject, updateAidproject, delAidproject
} from '@/api/aid/aidproject';
import {
  PROJECT_TYPE_OPTIONS, SCRIPT_TYPE_OPTIONS, ASPECT_RATIO_OPTIONS,
  GEN_MODE_OPTIONS, STORYBOARD_MODE_OPTIONS, CREATION_MODE_OPTIONS, PROJECT_STATUS_OPTIONS,
  YES_NO_OPTIONS, CURRENT_STEP_WITH_MOVIE_OPTIONS, getLabelByValue, getAntdTagColor
} from '@/utils/enums';

const config: CrudConfig = {
  title: 'Comic drama project',
  permPrefix: 'aid:aidproject',
  rowKey: 'id',
  modalWidth: 760,
  viewable: true,
  hideAdd: true,
  api: {
    list: listAidproject,
    get: getAidproject,
    add: addAidproject,
    update: updateAidproject,
    remove: delAidproject,
    exportUrl: '/aid/aidproject/export'
  },
  searchFields: [
    { name: 'userId', label: 'User ID', type: 'input' },
    { name: 'projectName', label: 'Project name', type: 'input' },
    { name: 'projectType', label: 'Project type', type: 'select', options: PROJECT_TYPE_OPTIONS },
    { name: 'defaultGenMode', label: 'Generation mode', type: 'select', options: GEN_MODE_OPTIONS },
    { name: 'status', label: 'Project status', type: 'select', options: PROJECT_STATUS_OPTIONS.map((o) => ({ label: o.label, value: o.value })) }
  ],
  columns: [
    { title: 'ID', dataIndex: 'id', width: 80 },
    { title: 'User ID', dataIndex: 'userId', width: 90 },
    { title: 'Project name', dataIndex: 'projectName', width: 160, ellipsis: true },
    { title: 'Project type', dataIndex: 'projectType', width: 100, render: (v: string) => getLabelByValue(PROJECT_TYPE_OPTIONS, v) },
    { title: 'Cover', dataIndex: 'coverUrl', width: 80, render: (v: string) => v ? <img src={v} alt="" style={{ width: 40, height: 56, objectFit: 'cover', borderRadius: 4 }} /> : '-' },
    { title: 'Aspect ratio', dataIndex: 'aspectRatio', width: 100 },
    { title: 'Script type', dataIndex: 'scriptType', width: 110, render: (v: string) => getLabelByValue(SCRIPT_TYPE_OPTIONS, v) },
    { title: 'Style name', dataIndex: 'videoStyleType', width: 140, ellipsis: true },
    { title: 'Generation mode', dataIndex: 'defaultGenMode', width: 100, render: (v: string) => getLabelByValue(GEN_MODE_OPTIONS, v) },
    { title: 'Storyboard mode', dataIndex: 'defaultStoryboardMode', width: 100, render: (v: string) => getLabelByValue(STORYBOARD_MODE_OPTIONS, v) },
    { title: 'Creation mode', dataIndex: 'defaultCreationMode', width: 110, render: (v: string) => getLabelByValue(CREATION_MODE_OPTIONS, v) },
    { title: 'Current step', dataIndex: 'currentStep', width: 120, render: (v: number) => <Tag color={getAntdTagColor(CURRENT_STEP_WITH_MOVIE_OPTIONS, v)}>{getLabelByValue(CURRENT_STEP_WITH_MOVIE_OPTIONS, v)}</Tag> },
    { title: 'Status', dataIndex: 'status', width: 100, render: (v: number) => <Tag color={getAntdTagColor(PROJECT_STATUS_OPTIONS, v)}>{getLabelByValue(PROJECT_STATUS_OPTIONS, v)}</Tag> },
    { title: 'Public', dataIndex: 'isPublic', width: 100, render: (v: string) => <Tag color={getAntdTagColor(YES_NO_OPTIONS, v)}>{getLabelByValue(YES_NO_OPTIONS, v)}</Tag> },
    { title: 'Created at', dataIndex: 'createTime', dateFormat: true, width: 160 }
  ],
  formFields: [
    { name: 'userId', label: 'Owner user ID', type: 'number', required: true },
    { name: 'projectName', label: 'Project name', required: true, span: 24 },
    { name: 'projectDesc', label: 'Project description', type: 'textarea', span: 24 },
    { name: 'projectType', label: 'Project type', type: 'select', options: PROJECT_TYPE_OPTIONS },
    { name: 'aspectRatio', label: 'Aspect ratio', type: 'select', options: ASPECT_RATIO_OPTIONS },
    { name: 'coverUrl', label: 'Cover image', type: 'image', span: 24 },
    { name: 'scriptType', label: 'Script type', type: 'select', options: SCRIPT_TYPE_OPTIONS },
    { name: 'videoStyleType', label: 'Style name', disabled: true },
    { name: 'videoStyleValue', label: 'Public style description snapshot', type: 'textarea', span: 24, disabled: true },
    { name: 'defaultGenMode', label: 'Default generation mode', type: 'select', options: GEN_MODE_OPTIONS },
    { name: 'defaultStoryboardMode', label: 'Default storyboard mode', type: 'select', options: STORYBOARD_MODE_OPTIONS },
    { name: 'defaultCreationMode', label: 'Default creation mode', type: 'select', options: CREATION_MODE_OPTIONS },
    { name: 'currentStep', label: 'Current step', type: 'select', options: CURRENT_STEP_WITH_MOVIE_OPTIONS.map((o) => ({ label: o.label, value: o.value })) },
    { name: 'statusReason', label: 'Status reason', type: 'textarea', span: 24 },
    { name: 'isPublic', label: 'Public', type: 'select', options: YES_NO_OPTIONS },
    { name: 'remark', label: 'Remarks', type: 'textarea', span: 24 }
  ],
  beforeSubmit: (data: any) => {
    const payload = { ...data };
    // 风格快照由创作流程维护，后台普通编辑不得覆盖。
    delete payload.videoStyleType;
    delete payload.videoStyleValue;
    return payload;
  }
};

export default function Page({ scope }: { scope?: EmbeddedScope } = {}) {
  return <CrudPage config={scopedConfig(config, scope)} />;
}
