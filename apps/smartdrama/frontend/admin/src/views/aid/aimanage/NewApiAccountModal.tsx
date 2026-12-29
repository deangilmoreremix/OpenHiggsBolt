import React, { useEffect, useRef, useState } from 'react';
import { Alert, Button, Descriptions, Modal, Select, Space, Table, Tabs, Tag, message } from 'antd';
import { ReloadOutlined } from '@ant-design/icons';
import { bindNewApiToken, createNewApiToken, importNewApiModels, getNewApiAccount, getNewApiCatalog, getNewApiTokens,
  type NewApiAccount, type NewApiToken, type NewApiCatalogModel } from '@/api/aid/newapi';
import type { Provider } from './types';

interface Props { open: boolean; provider: Provider | null; onClose: () => void; onChanged: () => void }

export default function NewApiAccountModal({ open, provider, onClose, onChanged }: Props) {
  const [account, setAccount] = useState<NewApiAccount | null>(null);
  const [group, setGroup] = useState('');
  const [tokens, setTokens] = useState<NewApiToken[]>([]);
  const [tokenPage, setTokenPage] = useState(1);
  const [tokenTotal, setTokenTotal] = useState(0);
  const [models, setModels] = useState<NewApiCatalogModel[]>([]);
  const [previews, setPreviews] = useState<Record<string, {
    fingerprint: string; blockers: string[]; pricingSource?: string; pricingLabel?: string
  }>>({});
  const [selected, setSelected] = useState<React.Key[]>([]);
  const [importing, setImporting] = useState(false);
  const importFlight = useRef(false);
  const [loading, setLoading] = useState(false);
  const [binding, setBinding] = useState<number | null>(null);
  const bindingFlight = useRef(false);
  const scope = useRef(0);
  const [keyword, setKeyword] = useState('');
  const enabled = open && !!provider?.newApiSystemTokenEnabled && provider.integrationType === 'NEW_API';

  useEffect(() => {
    const current = ++scope.current;
    setAccount(null); setTokens([]); setModels([]); setPreviews({}); setSelected([]); setGroup(''); setTokenPage(1); setKeyword('');
    if (!enabled || !provider) return;
    setLoading(true);
    Promise.all([getNewApiAccount(provider.id), getNewApiTokens(provider.id)])
      .then(([a, t]) => {
        if (scope.current !== current) return;
        setAccount(a.data); setTokens(t.data.items); setTokenTotal(t.data.total);
        setGroup(a.data.groups.some((g: any) => g.name === provider.newApiGroup)
          ? provider.newApiGroup : a.data.groups[0]?.name || '');
      }).finally(() => { if (scope.current === current) setLoading(false); }).catch(() => {});
    return () => { scope.current = current + 1; };
  }, [enabled, provider]);

  const refreshCatalog = async () => {
    if (!provider || !group || loading) return;
    const current = scope.current;
    setLoading(true);
    try {
      const result = await getNewApiCatalog(provider.id, group, true);
      if (scope.current === current) {
        setModels(result.data.models); setSelected([]);
        setPreviews(Object.fromEntries(result.data.previews.map((item: any) => [item.modelId, item])));
      }
    } finally { if (scope.current === current) setLoading(false); }
  };

  const bind = async (token: NewApiToken) => {
    if (!provider || bindingFlight.current) return;
    bindingFlight.current = true; setBinding(token.id);
    try {
      await bindNewApiToken(provider.id, token.id, group);
      message.success('A call key for this group is already bound'); setModels([]); setPreviews({}); setSelected([]); onChanged();
    } finally { bindingFlight.current = false; setBinding(null); }
  };

  const changePage = async (page: number) => {
    if (!provider || loading) return;
    const current = scope.current;
    setLoading(true);
    try {
      const result = await getNewApiTokens(provider.id, page);
      if (scope.current === current) { setTokens(result.data.items); setTokenTotal(result.data.total); setTokenPage(page); }
    } finally { if (scope.current === current) setLoading(false); }
  };

  const createKey = async () => {
    if (!provider || !group || bindingFlight.current) return;
    bindingFlight.current = true; setBinding(-1);
    try {
      await createNewApiToken(provider.id, group);
      message.success('Dedicated key created and bound'); setModels([]); setPreviews({}); setSelected([]); onChanged();
    } finally { bindingFlight.current = false; setBinding(null); }
  };

  const importModels = async () => {
    if (!provider || !selected.length || importFlight.current) return;
    importFlight.current = true; setImporting(true);
    const completed: React.Key[] = [];
    let created = 0;
    let existing = 0;
    try {
      for (const id of selected) {
        const result = await importNewApiModels(provider.id, group, [{ modelId: String(id), fingerprint: previews[String(id)].fingerprint }]);
        created += result.data.created.length;
        existing += result.data.existing.length;
        completed.push(id);
      }
      message.success(`Added ${created} models, kept ${existing} existing models`);
      setSelected([]);
    } catch {
      setSelected(selected.filter(id => !completed.includes(id)));
      if (completed.length) message.warning(`Processed ${completed.length} models; the rest can be retried`);
    } finally {
      if (completed.length) onChanged();
      importFlight.current = false; setImporting(false);
    }
  };

  return <Modal open={open} title={`${provider?.providerName || 'New API'} · Account & models`} width={1000} footer={null} onCancel={onClose} destroyOnClose>
    {!enabled ? <Alert type="info" showIcon message="System access token is off" description="You can add models manually with the URL and model API Key. To read account groups and catalog, enable account authorization in the provider settings." /> : <>
      {account && <Descriptions size="small" column={3} items={[
        { key: 'user', label: 'Upstream account', children: account.username },
        { key: 'id', label: 'User ID', children: account.userId },
        { key: 'bound', label: 'Bound group', children: provider?.newApiGroup || 'Not bound yet' }
      ]} />}
      <Space style={{ margin: '16px 0' }} wrap>
        <span>Group</span>
        <Select aria-label="Upstream group" value={group || undefined} style={{ minWidth: 260 }} loading={loading}
          disabled={loading || binding !== null} options={account?.groups.map(g => ({ value: g.name, label: `${g.name}${g.description ? ` · ${g.description}` : ''}` }))}
          onChange={(value) => { setGroup(value); setModels([]); setPreviews({}); setSelected([]); }} />
        <Button icon={<ReloadOutlined />} loading={loading} disabled={!group} onClick={() => { void refreshCatalog().catch(() => {}); }}>Fetch current group models</Button>
      </Space>
      <Tabs items={[
        { key: 'tokens', label: 'Call key', children: <>
          <Alert type="info" showIcon message="Choose a usable key in this group" description="After binding, the full key is stored only on the server; the catalog checks both group permission and this key’s model restrictions." style={{ marginBottom: 12 }} />
          <Button disabled={!group || binding !== null || loading} loading={binding === -1} style={{ marginBottom: 12 }} onClick={() => { void createKey().catch(() => {}); }}>Create and bind a dedicated key for this group</Button>
          <Table<NewApiToken> rowKey="id" size="small" loading={loading} dataSource={tokens.filter(t => t.group === group)}
            pagination={{ current: tokenPage, total: tokenTotal, pageSize: 100, showSizeChanger: false, onChange: page => { void changePage(page).catch(() => {}); } }} columns={[
              { title: 'Name', dataIndex: 'name' }, { title: 'Group', dataIndex: 'group' },
              { title: 'Model permission', render: (_, t) => t.modelLimitsEnabled ? 'Specified models' : 'All group models' },
              { title: 'Status', render: (_, t) => <Tag>{t.status === 1 ? 'Enabled' : 'Unavailable'}</Tag> },
              { title: 'Actions', render: (_, t) => <Button size="small" loading={binding === t.id}
                disabled={binding !== null || t.status !== 1 || (t.expiredTime > 0 && t.expiredTime <= Date.now() / 1000) || (!t.unlimitedQuota && t.remainQuota <= 0)}
                onClick={() => { void bind(t).catch(() => {}); }}>{provider?.newApiTokenId === t.id ? 'Rebind' : 'Bind this key'}</Button> }
            ]} />
        </> },
        { key: 'models', label: `Group models${models.length ? ` (${models.length})` : ''}`, children: <>
          <Space style={{ marginBottom: 12 }}><Button type="primary" loading={importing} disabled={!selected.length || selected.length > 20 || group !== provider?.newApiGroup || !provider?.newApiTokenId} onClick={() => { void importModels().catch(() => {}); }}>Add selected models{selected.length ? ` (${selected.length})` : ''}</Button><span>Up to 20 at a time. Each new model is actually generated once by type, consuming upstream quota, and saved only on success.</span></Space>
          <Select showSearch value={keyword || undefined} allowClear placeholder="Search models" style={{ width: '100%', marginBottom: 12 }}
            options={models.map(m => ({ value: m.id, label: m.id }))} onChange={value => setKeyword(value || '')} />
          <Table<NewApiCatalogModel> size="small" rowKey="id" loading={loading} dataSource={models.filter(m => !keyword || m.id === keyword)}
            rowSelection={{ selectedRowKeys: selected, onChange: setSelected, getCheckboxProps: m => ({ disabled: !previews[m.id]?.fingerprint || !!previews[m.id]?.blockers.length || importing }) }}
            pagination={{ pageSize: 15 }} columns={[{ title: 'Upstream model', dataIndex: 'id' },
              { title: 'Available APIs', render: (_, m) => m.endpoints.map(e => <Tag key={e}>{e}</Tag>) },
              { title: 'Pricing method', render: (_, m) => previews[m.id]?.pricingLabel || (m.pricing?.billing_mode || (m.pricing ? m.pricing.quota_type === 0 ? 'Token' : 'Per call' : 'No price returned')) },
              { title: 'Add check', render: (_, m) => previews[m.id]?.blockers.length ? previews[m.id].blockers.join('; ') : <Tag color="success">Configuration complete</Tag> }
            ]} />
        </> }
      ]} />
    </>}
  </Modal>;
}
