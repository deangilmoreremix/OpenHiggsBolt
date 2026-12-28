import React, { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { Alert, Button, Card, Collapse, Empty, Select, Space, Spin, Table, Tabs } from 'antd';
import { type AuditId, type CanvasResource } from '@/api/aid/canvasAudit';
import InspectData from './InspectData';
import type { ResourceState } from './auditResources';

const ScenePreview = lazy(() => import('./ThreePreview'));
function Layout({ canvas, select }: { canvas: Record<string, any>; select: (id: string) => void }) {
  const [zoom, setZoom] = useState(1);
  const objects = canvas.objects || [];
  const nodes = objects.filter((o: any) => o.objectType !== 'EDGE' && o.objectType !== 'CONNECTION');
  const rects = nodes.map((o: any) => {
    const c = o.content || {};
    return {
      object: o,
      x: Number(c.position?.x ?? c.position?.[0] ?? 0),
      y: Number(c.position?.y ?? c.position?.[1] ?? 0),
      w: Number(c.size?.width ?? c.size?.[0] ?? 260),
      h: Number(c.size?.height ?? c.size?.[1] ?? 160)
    };
  });
  const minX = Math.min(0, ...rects.map((r: any) => r.x)) - 30,
    minY = Math.min(0, ...rects.map((r: any) => r.y)) - 30;
  const width = Math.max(600, ...rects.map((r: any) => r.x + r.w)) - minX + 30,
    height = Math.max(400, ...rects.map((r: any) => r.y + r.h)) - minY + 30;
  const byId = new Map(rects.map((r: any) => [String(r.object.objectId), r]));
  const renderRect = (r: any) => (
    <g
      key={r.object.objectId}
      tabIndex={0}
      role="button"
      aria-label={`Inspect ${r.object.content?.title || r.object.objectId}`}
      onClick={() => select(String(r.object.objectId))}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          select(String(r.object.objectId));
        }
      }}
      className={r.object.objectType === 'GROUP' ? 'snapshot-group' : 'snapshot-node'}
    >
      <rect x={r.x} y={r.y} width={r.w} height={r.h} rx={6} />
      <text x={r.x + 12} y={r.y + 24}>
        {String(r.object.content?.title || r.object.objectId)}
      </text>
      <text x={r.x + 12} y={r.y + 48}>
        {String(r.object.content?.nodeType || r.object.objectType)}
      </text>
      <title>{String(r.object.content?.textContent || r.object.content?.prompt || '')}</title>
    </g>
  );
  return (
    <>
      <Space wrap>
        <span>Full canvas (including collapsed groups and off-screen nodes)</span>
        <Button onClick={() => setZoom((z) => Math.max(0.1, z / 1.4))} aria-label="Zoom out canvas">
          Zoom out
        </Button>
        <Button onClick={() => setZoom((z) => Math.min(3, z * 1.4))} aria-label="Zoom in canvas">
          Zoom in
        </Button>
        <Button onClick={() => setZoom(1)}>Actual size</Button>
        <Button onClick={() => setZoom(Math.min(1, 900 / width, 500 / height))}>Fit full canvas</Button>
      </Space>
      <div className="canvas-audit-layout">
        <svg
          width={width * zoom}
          height={height * zoom}
          viewBox={`${minX} ${minY} ${width} ${height}`}
          role="img"
          aria-label="Frozen snapshot nodes, groups and edge layout"
        >
          {rects.filter((r: any) => r.object.objectType === 'GROUP').map(renderRect)}
          {objects
            .filter((o: any) => ['EDGE', 'CONNECTION'].includes(o.objectType))
            .map((o: any) => {
              const c = o.content || {};
              const a: any = byId.get(String(c.sourceObjectId ?? c.sourceNodeId)),
                b: any = byId.get(String(c.targetObjectId ?? c.targetNodeId));
              return a && b ? (
                <g key={o.objectId}>
                  <title>
                    {String(o.objectId)}: {String(c.label || '')}
                  </title>
                  <path
                    d={`M ${a.x + a.w} ${a.y + a.h / 2} C ${a.x + a.w + 80} ${a.y + a.h / 2}, ${b.x - 80} ${b.y + b.h / 2}, ${b.x} ${b.y + b.h / 2}`}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={2}
                  />
                </g>
              ) : null;
            })}
          {rects.filter((r: any) => r.object.objectType !== 'GROUP').map(renderRect)}
        </svg>
      </div>
    </>
  );
}

export default function Snapshot({
  publicationId,
  canvas,
  resources,
  onPreviewReady
}: {
  publicationId: AuditId;
  canvas: Record<string, any>;
  resources: ResourceState;
  onPreviewReady?: (ready: boolean) => void;
}) {
  const [selected, setSelected] = useState<string>();
  const [sceneId, setSceneId] = useState<string>();
  const [sceneStates, setSceneStates] = useState<Record<string, boolean>>({});
  const scenes = useMemo(() => canvas.sceneDocument?.scenes || [], [canvas]);
  const scene = scenes.find((s: any) => s.id === sceneId) || scenes[0];
  const object = canvas.objects?.find((o: any) => String(o.objectId) === selected);
  const resourceRows = useMemo(() => (canvas.resources || []) as CanvasResource[], [canvas]);
  const [mediaFailed, setMediaFailed] = useState(false);
  useEffect(() => {
    setMediaFailed(false);
    setSceneStates({});
  }, [canvas]);
  useEffect(() => {
    onPreviewReady?.(!mediaFailed && resources.ready && scenes.every((s: any) => sceneStates[String(s.id)]));
  }, [scenes, sceneStates, mediaFailed, resources.ready, onPreviewReady]);
  const media = (r: CanvasResource) => {
    const url = resources.urls[String(r.resourceId)];
    if (!url) return <span>Pending load</span>;
    const type = r.mediaType || r.resourceType;
    const fail = () => {
      setMediaFailed(true);
      onPreviewReady?.(false);
    };
    if (type === 'IMAGE') return <img src={url} alt={`Review resource ${r.resourceId}`} loading="lazy" onError={fail} />;
    if (type === 'VIDEO') return <video src={url} controls preload="metadata" onError={fail} />;
    if (type === 'AUDIO') return <audio src={url} controls preload="metadata" onError={fail} />;
    return <span>{type || r.mimeType || 'File'}  · Inspect in model/scene</span>;
  };
  return (
    <div className="canvas-audit-snapshot">
      {resources.error && <Alert type="error" showIcon message={resources.error} />}{' '}
      {mediaFailed && <Alert type="error" showIcon message="Some media cannot be decoded. Check the frozen files; approval is not possible now" />}
      <Tabs
        items={[
          {
            key: 'layout',
            label: `Canvas layout and nodes (${canvas.objects?.length || 0})`,
            children: (
              <>
                <Layout canvas={canvas} select={setSelected} />
                <Select
                  aria-label="Select object to inspect"
                  style={{ width: '100%' }}
                  value={selected}
                  onChange={setSelected}
                  placeholder="Select any node, group or edge to view all body and parameters"
                  options={(canvas.objects || []).map((o: any) => ({
                    value: String(o.objectId),
                    label: `${o.content?.title || o.objectId} · ${o.objectType}`
                  }))}
                />
                {object && (
                  <Card size="small" title="All fields of frozen object">
                    <InspectData value={object} />
                  </Card>
                )}
                <Collapse
                  items={[
                    {
                      key: 'results',
                      label: `Current selected result (${canvas.currentResults?.length || 0})`,
                      children: <InspectData value={canvas.currentResults} />
                    }
                  ]}
                />
              </>
            )
          },
          {
            key: 'media',
            label: `All resources (${resourceRows.length})`,
            children: (
              <Table
                rowKey={(r) => String(r.resourceId)}
                pagination={{ pageSize: 8 }}
                scroll={{ x: 650 }}
                dataSource={resourceRows}
                columns={[
                  { title: 'Resources', dataIndex: 'resourceId' },
                  { title: 'Type', dataIndex: 'mediaType' },
                  { title: 'Frozen file preview', render: (_, r) => <div className="canvas-audit-media">{media(r)}</div> },
                  {
                    title: 'Resource info and full dependencies',
                    render: (_, r) => (
                      <details>
                        <summary>View fields</summary>
                        <InspectData value={r} />
                      </details>
                    )
                  }
                ]}
              />
            )
          },
          {
            key: 'scene',
            label: `Full scene (${scenes.length})`,
            forceRender: true,
            children: scenes.length ? (
              <>
                <Select
                  aria-label="Select scene"
                  value={scene?.id}
                  style={{ width: '100%' }}
                  onChange={setSceneId}
                  options={scenes.map((s: any) => ({ value: s.id, label: s.name || s.id }))}
                />
                {scenes.map((current: any) => (
                  <div
                    key={`${publicationId}:${current.id}`}
                    style={{ display: current.id === scene?.id ? 'block' : 'none' }}
                  >
                    <Suspense fallback={<Spin tip="Load read-only scene viewer" />}>
                      <ScenePreview
                        scene={current}
                        visible={current.id === scene?.id}
                        resources={resourceRows}
                        files={resources}
                        onReady={(ready) =>
                          setSceneStates((previous) =>
                            previous[String(current.id)] === ready
                              ? previous
                              : { ...previous, [String(current.id)]: ready }
                          )
                        }
                      />
                    </Suspense>
                    <Collapse
                      items={[
                        {
                          key: 'all',
                          label: 'Full scene fields: objects, pose, camera, lighting, timeline, models and scene packages',
                          children: <InspectData value={current} />
                        }
                      ]}
                    />
                  </div>
                ))}
              </>
            ) : (
              <Empty description="This frozen version has no scene objects" />
            )
          }
        ]}
      />
    </div>
  );
}
