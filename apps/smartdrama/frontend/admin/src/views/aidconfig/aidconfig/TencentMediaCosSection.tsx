import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Button, Form, Input, Modal, Space, Spin, Tag, message } from 'antd';
import { ExperimentOutlined, ImportOutlined, ReloadOutlined, SaveOutlined } from '@ant-design/icons';
import PageCard from '@/components/PageCard';
import { checkTencentMediaCos, getTencentMediaCos, importSiteCos, saveTencentMediaCos, type TencentMediaCos } from '@/api/aidconfig/tencentMedia';

export default function TencentMediaCosSection() {
  const [form] = Form.useForm<TencentMediaCos>();
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<'save' | 'import' | 'check' | null>(null);
  const [config, setConfig] = useState<TencentMediaCos | null>(null);
  const [checkResult, setCheckResult] = useState<'success' | 'error' | null>(null);
  const [importPreview, setImportPreview] = useState(false);
  const pending = useRef(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const response: any = await getTencentMediaCos();
      const next = response.data as TencentMediaCos;
      form.setFieldsValue(next);
      setConfig(next);
      setImportPreview(false);
    } catch {
      message.error('Failed to read Tencent Cloud media COS configuration');
    } finally { setLoading(false); }
  }, [form]);

  useEffect(() => { void load(); }, [load]);

  const run = async (kind: 'save' | 'import' | 'check', action: () => Promise<unknown>) => {
    if (pending.current) return;
    pending.current = true;
    setBusy(kind);
    try {
      const response: any = await action();
      if (kind === 'import') {
        form.setFieldsValue({ region: response.data.region, bucketName: response.data.bucketName,
          secretId: '', secretKey: '' });
        setImportPreview(true);
        setCheckResult(null);
        message.success('Filled with a masked preview of the website COS; takes effect only after saving');
      } else if (kind === 'save') {
        setImportPreview(false);
        setCheckResult(null);
        await load();
        message.success('Processing COS configuration saved');
      } else {
        setCheckResult('success');
        await load();
        message.success('COS object write, read and cleanup check passed');
      }
    } catch {
      if (kind === 'check') { setCheckResult('error'); await load(); }
      // 请求层已展示服务端返回的具体失败原因，避免再叠加泛化提示。
    } finally {
      pending.current = false;
      setBusy(null);
    }
  };

  const save = async (confirmLegacyConflict = false) => {
    try {
      const values = await form.validateFields();
      await run('save', () => saveTencentMediaCos({ ...values, confirmLegacyConflict,
        importFromSite: importPreview }));
    } catch (error: any) {
      if (!error?.errorFields) message.error('Configuration validation failed');
    }
  };

  const confirmSave = () => {
    if (config?.legacyConflict === 'true') {
      Modal.confirm({ title: 'Confirm unified processing COS',
        content: 'Old image recognition and video processing currently use different COS buckets. After saving, both use the processing bucket on this page; check bucket permissions and in-flight tasks first.',
        okText: 'Confirm unify', cancelText: 'Cancel', onOk: () => save(true) });
      return;
    }
    void save();
  };

  const confirmImport = () => Modal.confirm({
    title: 'Use the website’s current COS configuration',
    content: config?.legacyConflict === 'true'
      ? 'Old image recognition and video processing use different COS buckets. After import both use the website’s current COS configuration; existing tasks must finish first. Make sure the target bucket has the required services enabled.'
      : 'Copies the website’s current region, bucket and credentials into the Tencent Cloud media service configuration. After saving they are maintained independently.',
    okText: 'Confirm fill',
    cancelText: 'Cancel',
    onOk: () => run('import', importSiteCos)
  });

  if (loading && !config) return <Spin />;

  return <Space direction="vertical" size={16} style={{ width: '100%' }}>
    <PageCard title="Dedicated processing COS">
      <Alert type="info" showIcon style={{ marginBottom: 16 }} message="This COS is independent of website file storage. CI tasks read input and write results in this bucket; if the website uses other storage, the server copies as needed." />
      <Space wrap style={{ marginBottom: 16 }}>
        <Tag color={config?.configured === 'true' ? 'green' : 'orange'}>{config?.configured === 'true' ? 'Configuration complete' : 'To be configured'}</Tag>
        {config?.legacy === 'true' && <Tag color="gold">Currently using old configuration; saving or importing converts it to independent configuration</Tag>}
        {config?.legacyConflict === 'true' && <Tag color="red">Old image recognition and video processing buckets differ; confirm migration target</Tag>}
        {checkResult && <Tag color={checkResult === 'success' ? 'green' : 'red'}>{checkResult === 'success' ? 'This connection check passed' : 'This connection check failed'}</Tag>}
        {config?.lastTestAt && <Tag color={config.lastTestStatus === 'SUCCESS' ? 'green' : 'red'}>
          Last COS check: {config.lastTestStatus === 'SUCCESS' ? 'Approve' : 'Failed'} · {config.lastTestAt}
        </Tag>}
      </Space>
      {importPreview && <Alert type="warning" showIcon style={{ marginBottom: 16 }}
        message="Website COS configuration not yet in effect"
        description="The page shows only region and bucket. After “Save configuration”, the server copies the website’s current credentials and verifies read/write; click “Refresh” to cancel." />}
      {config?.lastTestStatus === 'FAILED' && config.lastTestError && <Alert type="error" showIcon
        style={{ marginBottom: 16 }} message={config.lastTestError} />}
      <Form form={form} layout="vertical" requiredMark="optional">
        <Form.Item name="region" label="COS region" rules={[{ required: true, message: 'Select or enter a COS region' }, { pattern: /^[a-z0-9-]{3,64}$/, message: 'Invalid region format' }]}>
          <Input placeholder="ap-shanghai" autoComplete="off" disabled={importPreview} />
        </Form.Item>
        <Form.Item name="bucketName" label="COS bucket name" rules={[{ required: true, message: 'Enter the full bucket name' }, { pattern: /^[A-Za-z0-9-]+-[0-9]+$/, message: 'Bucket name must include the AppId' }]}>
          <Input placeholder="example-1250000000" autoComplete="off" disabled={importPreview} />
        </Form.Item>
        <Form.Item name="secretId" label="SecretId" extra="Empty or keeping the mask keeps the saved secret">
          <Input.Password autoComplete="new-password" visibilityToggle={false} disabled={importPreview} />
        </Form.Item>
        <Form.Item name="secretKey" label="SecretKey" extra="Secrets are stored on the server; the page shows only a mask">
          <Input.Password autoComplete="new-password" visibilityToggle={false} disabled={importPreview} />
        </Form.Item>
        <Form.Item name="stagingPrefix" label="Input staging directory" rules={[{ required: true, message: 'Enter a directory' }, { pattern: /^[A-Za-z0-9_/-]+\/$/, message: 'Use a relative directory inside the bucket, ending with /' }]}>
          <Input placeholder="aid-ci/staging/" />
        </Form.Item>
        <Form.Item name="outputPrefix" label="Result directory" rules={[{ required: true, message: 'Enter a directory' }, { pattern: /^[A-Za-z0-9_/-]+\/$/, message: 'Use a relative directory inside the bucket, ending with /' }]}>
          <Input placeholder="aid-ci/output/" />
        </Form.Item>
        <Space wrap>
          <Button type="primary" icon={<SaveOutlined />} loading={busy === 'save'} disabled={!!busy} onClick={confirmSave}>Save configuration</Button>
          <Button icon={<ImportOutlined />} loading={busy === 'import'} disabled={!!busy || config?.siteCosAvailable !== 'true'} onClick={confirmImport}>Use website COS configuration</Button>
          <Button icon={<ExperimentOutlined />} loading={busy === 'check'} disabled={!!busy || config?.configured !== 'true'} onClick={() => void run('check', checkTencentMediaCos)}>Check COS read/write</Button>
          <Button icon={<ReloadOutlined />} disabled={!!busy} onClick={() => void load()}>Refresh</Button>
        </Space>
      </Form>
      {config?.siteCosAvailable !== 'true' && <p style={{ marginTop: 12 }}>The website has no importable COS configuration; fill in here directly.</p>}
      <p style={{ marginTop: 12 }}>The connection check creates and deletes a small test object; passing only means COS read/write works, and each processing service still needs separate verification.</p>
    </PageCard>
  </Space>;
}
