import React from 'react';
import { Alert, Image, Space, Typography } from 'antd';

import type { RuntimeAgentRun } from '@/api/aid/legacyRuntimePlanAgent';

function isResolvedMediaUrl(value: string) {
  return /^https?:\/\//i.test(value);
}

/** Render only the typed task projection whose @MediaUrl field is resolved by the server. */
export default function RuntimeRunMedia({ run }: { run: RuntimeAgentRun }) {
  const mediaUrl = run.task?.ossUrl;
  if (!mediaUrl) return null;
  const mediaType = run.task?.mediaType || run.outputKind;
  if (!isResolvedMediaUrl(mediaUrl)) {
    return <Alert type="warning" showIcon style={{ marginTop: 18 }} message="Media URL not resolved yet"
      description={<Space direction="vertical" size={4}>
        <Typography.Text>The server still returns an object path; this page does not guess or join a storage domain.</Typography.Text>
        <Typography.Text code copyable>{mediaUrl}</Typography.Text>
      </Space>} />;
  }
  return <Space direction="vertical" size={10} style={{ width: '100%', marginTop: 18 }}>
    <Typography.Title level={5} style={{ margin: 0 }}>Media output</Typography.Title>
    {mediaType === 'IMAGE' && <Image src={mediaUrl} alt="Run output" style={{ maxWidth: '100%', maxHeight: 460 }} />}
    {mediaType === 'VIDEO' && <video src={mediaUrl} controls preload="metadata"
      style={{ display: 'block', width: '100%', maxHeight: 520, background: '#0f172a' }} />}
    {mediaType === 'AUDIO' && <audio src={mediaUrl} controls preload="metadata" style={{ width: '100%' }} />}
    <Typography.Link href={mediaUrl} target="_blank" rel="noreferrer">Open output in new window</Typography.Link>
  </Space>;
}
