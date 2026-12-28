import React from 'react';
import CrudPage, { type CrudConfig, type EmbeddedScope, scopedConfig } from '@/components/CrudPage';
import {
  listStoryboard, getStoryboard, addStoryboard, updateStoryboard, delStoryboard
} from '@/api/aid/storyboard';

const config: CrudConfig = {
  title: 'Storyboard timeline',
  permPrefix: 'aid:storyboard',
  rowKey: 'id',
  viewable: true,
  modalWidth: 900,
  api: {
    list: listStoryboard,
    get: getStoryboard,
    add: addStoryboard,
    update: updateStoryboard,
    remove: delStoryboard,
    exportUrl: '/aid/storyboard/export'
  },
  searchFields: [
    { name: 'title', label: 'Shot title', type: 'input' }
  ],
  columns: [
    { title: 'ID', dataIndex: 'id', width: 80 },
    { title: 'Project ID', dataIndex: 'projectId', width: 90 },
    { title: 'Episode ID', dataIndex: 'episodeId', width: 90 },
    { title: 'Shot number', dataIndex: 'sortOrder', width: 90 },
    { title: 'Title', dataIndex: 'title', width: 200, ellipsis: true },
    { title: 'Storyboard image ID', dataIndex: 'finalImageId', width: 110 },
    { title: 'Video ID', dataIndex: 'finalVideoId', width: 110 },
    { title: 'Dubbing ID', dataIndex: 'finalAudioId', width: 110 },
    { title: 'Created at', dataIndex: 'createTime', dateFormat: true, width: 160 }
  ],
  formFields: [
    { name: 'projectId', label: 'Project ID', type: 'number', required: true },
    { name: 'episodeId', label: 'Episode ID', type: 'number' },
    { name: 'sortOrder', label: 'Shot number', type: 'number' },
    { name: 'title', label: 'Shot title', span: 24 },
    { name: 'sceneIds', label: 'Scene IDs (comma separated)' },
    { name: 'characterIds', label: 'Character IDs (comma separated)' },
    { name: 'propIds', label: 'Prop IDs (comma separated)' },
    { name: 'poseIds', label: 'Pose IDs (comma separated)' },
    { name: 'expressionIds', label: 'Expression IDs (comma separated)' },
    { name: 'effectIds', label: 'Effect IDs (comma separated)' },
    { name: 'sketchIds', label: 'Sketch IDs (comma separated)' },
    { name: 'shotSize', label: 'Shot size', placeholder: 'Close-up/wide/medium, etc.' },
    { name: 'cameraAngle', label: 'Camera angle', placeholder: 'Eye level/high angle/third person, etc.' },
    { name: 'focalLength', label: 'Focal length', placeholder: '50mm, etc.' },
    { name: 'colorTone', label: 'Color tone' },
    { name: 'lighting', label: 'Lighting', placeholder: 'Backlight/top light, etc.' },
    { name: 'exposureBlur', label: 'Exposure and bokeh', placeholder: 'Long exposure/shallow depth of field' },
    { name: 'imagePrompt', label: 'Picture description', type: 'textarea', span: 24 },
    { name: 'cameraMovement', label: 'Camera move', placeholder: 'Push/pull/pan/tilt, aerial, 360 roll, etc.' },
    { name: 'shootingTechnique', label: 'Shooting technique', placeholder: 'Dolly zoom/time-lapse, etc.' },
    { name: 'videoPrompt', label: 'Action description', type: 'textarea', span: 24 },
    { name: 'finalImageId', label: 'Final storyboard image ID', type: 'number' },
    { name: 'finalVideoId', label: 'Final video ID', type: 'number' },
    { name: 'finalAudioId', label: 'Final dubbing ID', type: 'number' },
    { name: 'remark', label: 'Remarks', type: 'textarea', span: 24 }
  ]
};

export default function Page({ scope }: { scope?: EmbeddedScope } = {}) {
  return <CrudPage config={scopedConfig(config, scope)} />;
}
