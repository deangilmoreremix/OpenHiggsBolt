import React from 'react';
import { Empty } from 'antd';

const hidden = /^(storageUrl|token|accessToken|refreshToken|authToken|apiKey|secret|secretKey|password|authorization|credentials)$/i;
const labels: Record<string, string> = {
  objectId: 'Object ID',
  objectType: 'Object type',
  content: 'Frozen body',
  nodeType: 'Node type',
  title: 'Title',
  textContent: 'Full text',
  prompt: 'Prompt',
  negativePrompt: 'Negative prompt',
  parameters: 'Parameter',
  metadata: 'Extended data',
  position: 'Position',
  rotation: 'Rotation',
  scale: 'Ratio',
  transform: 'Transform',
  size: 'Size',
  width: 'Width',
  height: 'Height',
  resourceIds: 'Referenced resources',
  sourceObjectId: 'Source object',
  targetObjectId: 'Target object',
  sourceHandle: 'Source port',
  targetHandle: 'Target port',
  childObjectIds: 'Group members',
  label: 'Edge note',
  style: 'Style',
  resourceId: 'Resource ID',
  resourceUrl: 'Review resource path',
  mediaType: 'Media type',
  fileSize: 'File size',
  mimeType: 'File format',
  bundle: 'Full resource bundle',
  format: 'Format',
  rootPath: 'Entry file',
  files: 'Frozen files',
  references: 'Dependency references',
  ownerPath: 'Referencing file',
  uri: 'Original dependency ID',
  path: 'File path',
  sceneDocument: 'Full scene',
  scenes: 'Scene',
  objects: 'Object',
  camera: 'Fixed camera',
  cameraBookmarks: 'Saved camera position',
  lights: 'Lighting',
  timeline: 'Timeline',
  currentTime: 'Fixed time',
  duration: 'Total duration',
  tracks: 'Transform tracks',
  poseTracks: 'Pose tracks',
  cameraTracks: 'Camera tracks',
  actionClips: 'Action clips',
  pathClips: 'Path clips',
  keyframes: 'Keyframes',
  time: 'Time',
  value: 'Value',
  pose: 'Pose',
  modelAssets: 'Model assets',
  modelAssetId: 'Model asset ID',
  scenePackage: 'Scene package',
  scenePackages: 'Scene package collection',
  scenery: 'Scene parts',
  scenePackageResourceId: 'Scene package resource ID',
  meshPath: 'Part path',
  waypoints: 'Path points',
  follow: 'Follow constraint',
  blendIn: 'Transition duration',
  action: 'Action',
  reason: 'Reason',
  available: 'Comparable',
  sameContent: 'Body identical',
  sameScenes: 'Scene identical',
  sameCurrentResults: 'Selected result identical',
  sameResources: 'Resources identical',
  samePresentation: 'Display info identical',
  addedObjectIds: 'Added objects',
  modifiedObjectIds: 'Modified objects',
  removedObjectIds: 'Removed objects'
};
/** Read-only expandable fields retain every structural value without rendering HTML. */
export default function InspectData({ value, label = 'Fields' }: { value: any; label?: string }) {
  if (value == null) return <span className="canvas-audit-muted">Not provided</span>;
  if (typeof value !== 'object')
    return (
      <span className="canvas-audit-value">{typeof value === 'boolean' ? (value ? 'Yes' : 'No') : String(value)}</span>
    );
  const entries = Object.entries(value).filter(([key]) => !hidden.test(key));
  if (!entries.length) return <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="No fields" />;
  return (
    <div className="canvas-audit-fields">
      {entries.map(([key, child]) =>
        typeof child === 'object' && child !== null ? (
          <details key={key}>
            <summary>
              {Array.isArray(value) ? `${labels[label] || label} ${Number(key) + 1}` : labels[key] || key}{' '}
              {Array.isArray(child) ? ` (${child.length} items)` : ''}
            </summary>
            <InspectData value={child} label={key} />
          </details>
        ) : (
          <div className="canvas-audit-field" key={key}>
            <strong title={key}>
              {Array.isArray(value) ? `${labels[label] || label} ${Number(key) + 1}` : labels[key] || key}
            </strong>
            <InspectData value={child} />
          </div>
        )
      )}
    </div>
  );
}
