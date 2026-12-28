import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Button, Form, Space, Spin, Switch, message } from 'antd';
import { ReloadOutlined, SaveOutlined } from '@ant-design/icons';
import PageCard from '@/components/PageCard';
import { getTencentMediaService, saveTencentMediaService } from '@/api/aidconfig/tencentMedia';

type Service = 'portrait' | 'voice' | 'subtitle';
const DETAILS: Record<Service, { title: string; description: string; modes: string }> = {
  portrait: { title: 'Video portrait segmentation', description: 'CI reads video from the COS bucket and writes results back to COS.', modes: 'Mask, Foreground portrait, Combination portrait background compositing' },
  voice: { title: 'Voice / background separation', description: 'CI reads audio/video from the COS bucket and saves results as audio per model capability.', modes: 'Voice, background, voice and background' },
  subtitle: { title: 'Subtitle removal (MPS)', description: 'Tencent Cloud media processing accepts controlled URL or COS input and writes results to the processing COS.', modes: 'Smart subtitle removal, box-select subtitle removal' }
};

export default function TencentMediaServiceSection({ service }: { service: Service }) {
  const [form] = Form.useForm<{ enabled: boolean }>();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const pending = useRef(false);
  const detail = DETAILS[service];

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const response: any = await getTencentMediaService(service);
      form.setFieldsValue({ enabled: response.data?.enabled !== 'false' });
    } catch { message.error(`${detail.title}Failed to read configuration`); }
    finally { setLoading(false); }
  }, [detail.title, form, service]);

  useEffect(() => { void load(); }, [load]);

  const save = async () => {
    if (pending.current) return;
    pending.current = true;
    setSaving(true);
    try {
      const { enabled } = await form.validateFields();
      await saveTencentMediaService(service, enabled);
      message.success('Service switches saved');
      await load();
    } catch (error: any) {
      if (!error?.errorFields) message.error('Save failed');
    } finally {
      pending.current = false;
      setSaving(false);
    }
  };

  if (loading) return <Spin />;
  return <PageCard title={detail.title}>
    <Alert type="info" showIcon message={detail.description} description={`Available modes: ${detail.modes}. Model capability and price are still maintained in model management.`} style={{ marginBottom: 16 }} />
    <Form form={form} layout="vertical">
      <Form.Item name="enabled" label={`Enable ${detail.title}`} valuePropName="checked"><Switch /></Form.Item>
      <Space>
        <Button type="primary" icon={<SaveOutlined />} loading={saving} disabled={saving} onClick={() => void save()}>Save</Button>
        <Button icon={<ReloadOutlined />} disabled={saving} onClick={() => void load()}>Refresh</Button>
      </Space>
    </Form>
    <p style={{ marginTop: 16 }}>Complete the connection check in “COS configuration” first; for real processing use the test entry of the corresponding model. Real tests incur Tencent Cloud charges.</p>
  </PageCard>;
}
