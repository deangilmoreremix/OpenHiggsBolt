import { useState } from 'react';
import { Button, Checkbox, Input, Modal, Space, Table, Tag, Typography } from 'antd';
import type { RelayRow } from './OfficialRelayTable';

interface DisplayChange {
  modelId: string;
  expectedVersion: number;
  displayed: boolean;
}

export default function OfficialRelayDirectoryDialog({ rows, canManage, busy, onClose, onSync, onSave }: {
  rows: RelayRow[];
  canManage: boolean;
  busy: boolean;
  onClose: () => void;
  onSync: () => Promise<void>;
  onSave: (changes: DisplayChange[]) => Promise<void>;
}) {
  const [keyword, setKeyword] = useState('');
  const [draft, setDraft] = useState<Record<string, boolean>>({});
  const directory = rows.filter(row => row.authorized || row.displayed || row.selected || row.kind === 'OWN');
  const changes = directory.flatMap(row => {
    const id = row.modelId;
    if (!id || draft[id] == null || draft[id] === row.displayed) return [];
    return [{ modelId: id, expectedVersion: row.version, displayed: draft[id] }];
  });
  const term = keyword.trim().toLocaleLowerCase();
  const filtered = directory.filter(row => !term || [row.name, row.upstreamModel, row.owner]
    .some(value => value?.toLocaleLowerCase().includes(term)));
  const editable = (row: RelayRow) => row.kind !== 'OWN' && !!row.modelId && !row.selected
    && (row.authorized || row.displayed);
  const selectable = filtered.filter(row => row.authorized && editable(row));
  const checkedCount = selectable.filter(row => draft[row.modelId!] ?? row.displayed).length;

  return (
    <Modal title="Model catalog of the current key" open width={780} onCancel={busy ? undefined : onClose}
      closable={!busy} maskClosable={!busy} keyboard={!busy} footer={[
        <Button key="close" disabled={busy} onClick={onClose}>{canManage ? 'Cancel' : 'Close'}</Button>,
        canManage && <Button key="save" type="primary" loading={busy} disabled={changes.length === 0}
          onClick={() => void onSave(changes)}>Save display settings</Button>,
      ]}>
      <Space direction="vertical" style={{ width: '100%' }}>
        <Typography.Text type="secondary">
          Matched official models are shown by default. Check or uncheck, then save display settings. Models in relay use stay shown.
        </Typography.Text>
        <Space wrap>
          <Input.Search aria-label="Search key catalog" placeholder="Search models or vendors" allowClear
            value={keyword} onChange={event => setKeyword(event.target.value)} />
          {canManage && <Button disabled={busy} onClick={() => {
            setDraft({});
            void onSync();
          }}>Resync</Button>}
          {canManage && <Checkbox disabled={busy || selectable.length === 0}
            checked={selectable.length > 0 && checkedCount === selectable.length}
            indeterminate={checkedCount > 0 && checkedCount < selectable.length}
            onChange={event => {
              const displayed = event.target.checked;
              setDraft(current => ({
                ...current,
                ...Object.fromEntries(selectable.map(row => [row.modelId!, displayed])),
              }));
            }}>Select all filtered results</Checkbox>}
        </Space>
        <Table<RelayRow> size="small" rowKey={row => row.upstreamModel} dataSource={filtered} loading={busy}
          pagination={{ pageSize: 10, hideOnSinglePage: true, showSizeChanger: false }}
          columns={[
            { title: 'Model', key: 'model', render: (_, row) => <Space direction="vertical" size={0}>
              <Typography.Text strong>{row.name}</Typography.Text>
              <Typography.Text type="secondary">{row.upstreamModel}</Typography.Text>
            </Space> },
            { title: 'Vendor', key: 'owner', render: (_, row) => row.owner || 'Unmatched' },
            { title: 'Status', key: 'status', render: (_, row) => <Tag color={row.authorized ? 'green' : undefined}>
              {row.authorized && row.modelId ? 'Authorized for current key' :
                (row.authorized ? 'Original model unmatched' : 'Not authorized for current key')}
            </Tag> },
            { title: 'Show in list', key: 'displayed', render: (_, row) => {
              if (row.kind === 'OWN') return <Typography.Text type="secondary">Always shown</Typography.Text>;
              if (!row.modelId) return '—';
              const id = row.modelId;
              return <Checkbox
                aria-label={row.name + 'Show in list'}
                checked={draft[id] ?? (row.displayed || row.selected)}
                disabled={!canManage || busy || !editable(row)}
                onChange={event => {
                  const checked = event.target.checked;
                  setDraft(current => ({ ...current, [id]: checked }));
                }} />;
            } },
          ]}
        />
      </Space>
    </Modal>
  );
}
