import React, { useEffect, useRef, useState } from 'react';
import { Alert, Button, Modal, Popconfirm, Table, Tag, message } from 'antd';
import { request } from '@/utils/request';
import { sharedReadRequest, invalidateSharedReads } from '@/utils/sharedReadRequest';

interface Entry { id: number; status: string; affectedModels: number; createTime: string; createBy: string }
const load = () => sharedReadRequest('/aid/aidmodel/migrations', undefined, true);

export default function ModelMigrationHistory({ open, onClose, onComplete }: { open: boolean; onClose: () => void; onComplete: () => void }) {
  const [rows, setRows] = useState<Entry[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const flight = useRef(false);
  useEffect(() => {
    let active = true;
    if (!open) return;
    setBusy(true); setError('');
    load().then((result) => { if (active) setRows(result.data || []); }).catch(() => { if (active) setError('Failed to read migration history'); }).finally(() => { if (active) setBusy(false); });
    return () => { active = false; };
  }, [open]);
  const rollback = async (id: number) => {
    if (flight.current) return;
    flight.current = true; setBusy(true); setError('');
    try {
      await request({ url: `/aid/aidmodel/migrations/${id}/rollback`, method: 'post' });
      invalidateSharedReads('/aid/');
      const result = await load(); setRows(result.data || []); onComplete(); message.success('Restored the pre-migration model configuration');
    } catch (error: any) { setError(error?.message || 'Restore incomplete. Check configuration changes since migration'); }
    finally { flight.current = false; setBusy(false); }
  };
  return <Modal open={open} title="Model migration history" width={850} footer={null} onCancel={() => { if (!flight.current) onClose(); }}>
    <Alert type="info" showIcon message="Restore only affects the models and business configuration in this migration and keeps all tasks and bills. If configuration was edited after migration, direct restore is refused." style={{ marginBottom: 12 }} />
    {error && <Alert type="error" message={error} />}
    <Table size="small" rowKey="id" dataSource={rows} loading={busy} columns={[
      { title: 'No.', dataIndex: 'id' }, { title: 'Migrated at', dataIndex: 'createTime' }, { title: 'Operator', dataIndex: 'createBy' },
      { title: 'Model records', dataIndex: 'affectedModels' }, { title: 'Status', dataIndex: 'status', render: (status: string) => <Tag color={status === 'APPLIED' ? 'blue' : undefined}>{status === 'APPLIED' ? 'Applied' : 'Restored'}</Tag> },
      { title: 'Actions', render: (_: unknown, row: Entry) => row.status === 'APPLIED' && <Popconfirm title="Restore configuration from before this migration?" description="The system first checks that the configuration still matches its state right after migration." onConfirm={() => rollback(row.id)}><Button size="small" disabled={busy}>Restore configuration</Button></Popconfirm> }
    ]} />
  </Modal>;
}
