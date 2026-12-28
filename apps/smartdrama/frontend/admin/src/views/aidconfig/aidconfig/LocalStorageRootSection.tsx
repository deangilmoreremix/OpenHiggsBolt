import React, { useEffect, useRef, useState } from 'react';
import { Alert, Button, Input, Modal, Space, Typography, message } from 'antd';
import { request } from '@/utils/request';
import { getToken } from '@/utils/auth';
import { useAuth } from '@/hooks/useAuth';

type RootState = { configuredRoot: string; activeRoot: string | null; publicRoot: string; privateRoot: string; restartRequired: boolean; configurationDigest: string; migratedFiles: number };
const reads = new Map<string, Promise<any>>();
function readRoot() {
  const key = getToken() || '';
  const running = reads.get(key); if (running) return running;
  const promise = request({ url: '/aidconfig/local-storage', method: 'get' }).finally(() => { if (reads.get(key) === promise) reads.delete(key); });
  reads.set(key, promise); return promise;
}
export default function LocalStorageRootSection() {
  const [state, setState] = useState<RootState | null>(null), [root, setRoot] = useState(''), [loading, setLoading] = useState(false), [error, setError] = useState('');
  const flight = useRef(false), auth = useAuth();
  const load = async () => {
    setError('');
    try { const response = await readRoot(); setState(response.data); setRoot(response.data.configuredRoot || ''); }
    catch { setError('Failed to read local storage directory. Please retry.'); }
  };
  useEffect(() => { let current = true; void readRoot().then(response => { if (current) { setState(response.data); setRoot(response.data.configuredRoot || ''); } }).catch(() => { if (current) setError('Failed to read local storage directory. Please retry.'); }); return () => { current = false; }; }, []);
  const save = () => {
    if (!state || flight.current || !auth.hasPermi('aidconfig:aidconfig:edit')) return;
    const selectedRoot = root.trim(), digest = state.configurationDigest;
    Modal.confirm({ title: 'Save unified local data directory?', content: 'The directory is validated before saving. On next restart files are migrated and verified one by one, and the new directory is enabled only on success; original files are kept. Restart the service in a controlled way when idle.', okText: 'Validate and save', cancelText: 'Cancel', onOk: async () => {
      if (flight.current) return; flight.current = true; setLoading(true);
      try { const response = await request({ url: '/aidconfig/local-storage', method: 'post', data: { root: selectedRoot, expectedDigest: digest } }); setState(response.data); message.success('Directory saved; takes effect globally after a successful migration on restart.'); }
      finally { flight.current = false; setLoading(false); }
    } });
  };
  return <section aria-label="Unified local data directory" style={{ padding: 16, marginBottom: 16, border: '1px solid var(--ant-color-border, #ddd)', borderRadius: 8 }}>
    <Typography.Title level={5}>Unified local data directory</Typography.Title>
    <Typography.Paragraph>System disks and mounted data disks are supported; enter an absolute server path. Uploads, prompt files, Skill packages, conversation archives and local outputs all use this directory. Public files go to public, private data to private; cloud buckets and the program install directory are configured separately.</Typography.Paragraph>
    {error && <Alert type="error" message={error} action={<Button onClick={() => void load()}>Retry</Button>} />}
    {state && <><Typography.Paragraph>Current public directory: <Typography.Text code>{state.publicRoot}</Typography.Text><br />Current private directory: <Typography.Text code>{state.privateRoot}</Typography.Text></Typography.Paragraph>
      {state.restartRequired && <Alert type="warning" showIcon message="New directory not yet in effect" description="Restart the service when idle; the new directory is enabled after successful migration and verification, and original files are kept." />}
      <Space.Compact style={{ width: '100%', marginTop: 12 }}><Input aria-label="Unified local data directory" value={root} onChange={event => setRoot(event.target.value)} placeholder="e.g. /data/aid or D:/aid-data" disabled={loading || !auth.hasPermi('aidconfig:aidconfig:edit')} /><Button type="primary" onClick={save} loading={loading} disabled={!root.trim() || !auth.hasPermi('aidconfig:aidconfig:edit')}>Validate and save directory</Button></Space.Compact>
    </>}
  </section>;
}
