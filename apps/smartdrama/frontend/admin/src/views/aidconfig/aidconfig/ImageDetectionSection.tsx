import { useEffect, useRef, useState } from 'react';
import { Button, Form, Input, InputNumber, Radio, Select, Space, Spin, Switch, Tag, message } from 'antd';
import { ExperimentOutlined, ReloadOutlined, SaveOutlined } from '@ant-design/icons';
import PageCard from '@/components/PageCard';
import {
  getImageDetectionConfig,
  saveImageDetectionConfig,
  testImageDetection,
  type ImageDetectionConfig,
  type ImageDetectionTestResult
} from '@/api/aidconfig/imageDetection';

function normalize(raw: Record<string, string>): ImageDetectionConfig {
  return {
    enabled: raw.enabled === 'true',
    provider: 'tencent_ci',
    credentialSource: raw.credentialSource === 'DEDICATED' ? 'DEDICATED' : raw.credentialSource === 'MEDIA_COS' ? 'MEDIA_COS' : 'COS_STORAGE',
    region: raw.region || '',
    bucketName: raw.bucketName || '',
    secretId: raw.secretId || '',
    secretKey: raw.secretKey || '',
    cosImageAccessMode: raw.cosImageAccessMode === 'PUBLIC_URL' ? 'PUBLIC_URL' : 'COS_OBJECT',
    connectTimeoutMs: Number(raw.connectTimeoutMs || 3000),
    readTimeoutMs: Number(raw.readTimeoutMs || 15000),
    maxCallsPerUserMinute: Number(raw.maxCallsPerUserMinute || 10),
    uploadMode: raw.uploadMode || 'local'
  };
}

export default function ImageDetectionSection() {
  const [form] = Form.useForm<ImageDetectionConfig>();
  const [testForm] = Form.useForm<{ objectKey?: string; imageUrl?: string }>();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const testInFlight = useRef(false);
  const [result, setResult] = useState<ImageDetectionTestResult | null>(null);
  const credentialSource = Form.useWatch('credentialSource', form);
  const cosImageAccessMode = Form.useWatch('cosImageAccessMode', form);
  const useCosObject = cosImageAccessMode !== 'PUBLIC_URL';

  const load = async () => {
    setLoading(true);
    try {
      const response: any = await getImageDetectionConfig();
      const config = normalize(response.data || {});
      form.setFieldsValue(config);
    } catch {
      message.error('Failed to read image detection configuration');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void load(); }, []);

  const save = async () => {
    try {
      const values = await form.validateFields();
      setSaving(true);
      const data = { ...values };
      if (credentialSource !== 'DEDICATED') {
        delete (data as Partial<ImageDetectionConfig>).region;
        delete (data as Partial<ImageDetectionConfig>).bucketName;
        delete (data as Partial<ImageDetectionConfig>).secretId;
        delete (data as Partial<ImageDetectionConfig>).secretKey;
      }
      await saveImageDetectionConfig(data);
      setResult(null);
      message.success('Saved. Test real recognition');
      await load();
    } catch (error: any) {
      if (!error?.errorFields) message.error('Save failed');
    } finally {
      setSaving(false);
    }
  };

  const runTest = async () => {
    if (testInFlight.current) return;
    testInFlight.current = true;
    setTesting(true);
    setResult(null);
    try {
      const values = await testForm.validateFields();
      const response: any = await testImageDetection(useCosObject
        ? { sourceType: 'COS_OBJECT', objectKey: values.objectKey?.trim() }
        : { sourceType: 'VERIFIED_URL', imageUrl: values.imageUrl?.trim() });
      setResult(response.data as ImageDetectionTestResult);
    } catch (error: any) {
      if (!error?.errorFields) message.error('Test request failed. Check network status');
    } finally {
      testInFlight.current = false;
      setTesting(false);
    }
  };

  if (loading) return <Spin />;

  return <Space direction="vertical" size={16} style={{ width: '100%' }}>
    <PageCard title="Image recognition / vision service">
      <Form form={form} layout="vertical" initialValues={{ enabled: false, credentialSource: 'COS_STORAGE', cosImageAccessMode: 'COS_OBJECT' }}>
        <Form.Item name="enabled" label="Enable image subject detection" valuePropName="checked"><Switch /></Form.Item>
        <Form.Item label="Provider"><Input value="Tencent Cloud CI AIObjectDetect" disabled /></Form.Item>
        <Form.Item name="credentialSource" label="Credential source" rules={[{ required: true }]}>
          <Select options={[{ value: 'MEDIA_COS', label: 'Tencent Cloud media service COS (recommended)' }, { value: 'COS_STORAGE', label: 'Reuse website file storage COS' }, { value: 'DEDICATED', label: 'Reuse separate CI credentials' }]} />
        </Form.Item>
        {credentialSource !== 'DEDICATED' ? <>
          <Form.Item name="region" label="COS region"><Input disabled /></Form.Item>
          <Form.Item name="bucketName" label="Bucket used for CI calls"><Input disabled /></Form.Item>
          <div>{credentialSource === 'MEDIA_COS' ? 'Reads the dedicated processing COS configuration above.' : 'Reads the COS configuration saved in website file storage.'}</div>
        </> : <>
          <Form.Item name="region" label="Region" rules={[{ required: true, message: 'Enter a region' }]}><Input placeholder="ap-guangzhou" /></Form.Item>
          <Form.Item name="bucketName" label="Bucket used for CI calls" rules={[{ required: true, message: 'Enter a bucket' }]}><Input /></Form.Item>
          <Form.Item name="secretId" label="SecretId"><Input.Password placeholder="Empty or keeping the mask leaves it unchanged" /></Form.Item>
          <Form.Item name="secretKey" label="SecretKey"><Input.Password placeholder="Empty or keeping the mask leaves it unchanged" /></Form.Item>
        </>}
        {<Form.Item name="cosImageAccessMode" label="Image fetch method">
          <Radio.Group options={[{ value: 'COS_OBJECT', label: 'Direct COS bucket' }, { value: 'PUBLIC_URL', label: 'Public access' }]} />
        </Form.Item>}
        <Form.Item name="connectTimeoutMs" label="Connect timeout (ms)" rules={[{ required: true }]}><InputNumber min={500} max={30000} style={{ width: '100%' }} /></Form.Item>
        <Form.Item name="readTimeoutMs" label="Read timeout (ms)" rules={[{ required: true }]}><InputNumber min={1000} max={120000} style={{ width: '100%' }} /></Form.Item>
        <Form.Item name="maxCallsPerUserMinute" label="Calls per user per minute" rules={[{ required: true }]}><InputNumber min={1} max={120} style={{ width: '100%' }} /></Form.Item>
        <p>The platform pays provider costs; users are not charged credits. After saving, test with a real image to confirm CI is bound to the calling bucket.</p>
        <Button type="primary" icon={<SaveOutlined />} loading={saving} onClick={save}>Save configuration</Button>
      </Form>
    </PageCard>
    <PageCard title="Test recognition">
      <p>Each click sends at most 1 Tencent Cloud recognition request and may incur 1 provider charge; user credits are not deducted. Whether timeouts or disconnects are billed depends on the Tencent Cloud bill.</p>
      <Form form={testForm} layout="vertical">
        {useCosObject ? <Form.Item name="objectKey" label="Object key of registered COS image" rules={[{ required: true, message: 'Enter the object key' }]}>
          <Input placeholder="folder/image.jpg" />
        </Form.Item> : <Form.Item name="imageUrl" label="Controlled HTTPS URL of registered image" rules={[{ required: true, message: 'Enter the image URL' }, { type: 'url', message: 'Enter a valid URL' }]}>
          <Input placeholder="https://cdn.example.com/image.jpg" />
        </Form.Item>}
        <Space><Button icon={<ExperimentOutlined />} type="primary" loading={testing} disabled={saving} onClick={runTest}>Test recognition</Button>
          <Button icon={<ReloadOutlined />} onClick={load} disabled={testing}>Refresh configuration</Button></Space>
      </Form>
      {result && <div style={{ marginTop: 16 }}>
        <Tag color={result.status === 'SUCCESS' ? 'green' : 'red'}>{result.status}</Tag>
        <div>Actual recognition requests: {result.providerCalls} ; subjects: {result.objectCount} ; duration: {result.elapsedMs} ms</div>
        {result.providerRequestId && <div>Provider request ID: {result.providerRequestId}</div>}
        {result.error && <div>Reason: {result.error}</div>}
      </div>}
    </PageCard>
  </Space>;
}
