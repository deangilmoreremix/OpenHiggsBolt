import React, { useEffect, useState } from 'react';
import { Alert, Button, Col, Form, Input, InputNumber, Row, Select, Space, Spin, Switch, message } from 'antd';
import { ReloadOutlined, SaveOutlined } from '@ant-design/icons';
import PageCard from '@/components/PageCard';
import SectionTitle from '@/components/SectionTitle';
import { getMediaProcessConfig, getStorageConfig, saveMediaProcessConfig } from '@/api/aidconfig/aidconfig';
import { getTencentMediaCos } from '@/api/aidconfig/tencentMedia';
import './MediaProcessSection.less';

const PROCESS_OPTIONS = [
  { label: 'Tencent Cloud MPS', value: 'tencent-mps' },
  { label: 'Alibaba Cloud IMS', value: 'aliyun-ims' },
  { label: 'Local FFmpeg', value: 'local-ffmpeg' }
];
const STORAGE_ALLOWED_MODES: Record<string, string[]> = {
  oss: ['aliyun-ims', 'local-ffmpeg'],
  local: ['local-ffmpeg'],
  qiniu: ['local-ffmpeg']
};
const STORAGE_NAMES: Record<string, string> = {
  cos: 'Tencent Cloud COS',
  oss: 'Alibaba Cloud OSS',
  local: 'Local storage',
  qiniu: 'Qiniu Kodo'
};
const TENCENT_REGIONS = [
  'ap-bangkok', 'ap-beijing', 'ap-chengdu', 'ap-chongqing', 'ap-guangzhou', 'ap-hongkong',
  'ap-jakarta', 'ap-nanjing', 'ap-seoul', 'ap-shanghai', 'ap-singapore', 'ap-tokyo',
  'eu-frankfurt', 'na-ashburn', 'na-siliconvalley', 'sa-saopaulo'
].map((value) => ({ label: value, value }));
const ALIYUN_REGIONS = ['cn-shanghai', 'cn-hangzhou', 'cn-beijing', 'cn-shenzhen', 'ap-southeast-1', 'us-west-1'].map((value) => ({ label: value, value }));
const RESOLUTIONS = ['SD', 'HD', 'FHD', '2K', '4K'].map((value) => ({ label: value, value }));
const ALL_CODECS = [
  { label: 'H.264 (most compatible)', value: 'H.264' },
  { label: 'H.265', value: 'H.265' },
  { label: 'AV1', value: 'AV1' }
];
const PRICE_FIELDS = [
  { suffix: 'Sd', legacy: 'SD', label: 'SD' },
  { suffix: 'Hd', legacy: 'HD', label: 'HD' },
  { suffix: 'Fhd', legacy: 'FHD', label: 'FHD' },
  { suffix: '2k', legacy: '2K', label: '2K' },
  { suffix: '4k', legacy: '4K', label: '4K' }
];

function toBool(value: unknown) {
  return typeof value === 'boolean' ? value : String(value).toLowerCase() === 'true';
}

function toNum(value: unknown, fallback?: number) {
  const parsed = Number(value);
  return value === '' || value === null || value === undefined || Number.isNaN(parsed) ? fallback : parsed;
}

function PriceFields({ prefix }: { prefix: 'tencent' | 'aliyun' }) {
  return (
    <Form.Item label="Processing unit price" extra="Only media processing cost is computed; object storage, requests and traffic are not included in system billing">
      <Row gutter={[12, 12]} style={{ maxWidth: 620 }}>
        {PRICE_FIELDS.map(({ suffix, label }) => (
          <Col span={12} key={suffix}>
            <Space>
              <span className="media-process-section__tier-label">{label}</span>
              <Form.Item name={`${prefix}Price${suffix}`} noStyle rules={[{ required: true, message: `Enter ${label}unit price` }]}>
                <InputNumber min={0} step={0.001} style={{ width: 160 }} addonAfter="CNY/min" />
              </Form.Item>
            </Space>
          </Col>
        ))}
      </Row>
    </Form.Item>
  );
}

export default function MediaProcessSection() {
  const [form] = Form.useForm();
  const mode = Form.useWatch('processMode', form) || 'tencent-mps';
  const enabled = Form.useWatch('enabled', form) ?? false;
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [storageMode, setStorageMode] = useState('local');
  const [mediaCosConfigured, setMediaCosConfigured] = useState(false);
  const processOptions = PROCESS_OPTIONS.filter((item) =>
    ((STORAGE_ALLOWED_MODES[storageMode] || STORAGE_ALLOWED_MODES.local).includes(item.value)
      || item.value === 'tencent-mps' && mediaCosConfigured)
  );
  const codecOptions = mode === 'tencent-mps'
    ? ALL_CODECS.slice(0, 1)
    : mode === 'aliyun-ims' ? ALL_CODECS.slice(0, 2) : ALL_CODECS;

  const load = async () => {
    setLoading(true);
    try {
      const [res, storageRes, mediaCosRes]: any[] = await Promise.all([
        getMediaProcessConfig(), getStorageConfig(), getTencentMediaCos()
      ]);
      const raw = (res?.data || {}) as Record<string, any>;
      const currentStorageMode = String(storageRes?.data?.uploadMode || 'local').toLowerCase();
      const cosConfigured = mediaCosRes?.data?.configured === 'true';
      const allowedModes = [
        ...(STORAGE_ALLOWED_MODES[currentStorageMode] || STORAGE_ALLOWED_MODES.local),
        ...(cosConfigured ? ['tencent-mps'] : [])
      ];
      const configuredMode = raw.processMode || 'tencent-mps';
      setStorageMode(currentStorageMode);
      setMediaCosConfigured(cosConfigured);
      const values: Record<string, any> = {
        ...raw,
        enabled: toBool(raw.enabled),
        processMode: allowedModes.includes(configuredMode) ? configuredMode : 'local-ffmpeg',
        tencentSecretId: raw.tencentSecretId || raw.secretId,
        tencentSecretKey: raw.tencentSecretKey || raw.secretKey,
        tencentRegion: raw.tencentRegion || raw.region || mediaCosRes?.data?.region || 'ap-guangzhou',
        tencentCallbackUrl: raw.tencentCallbackUrl || raw.callbackUrl,
        tencentMaxConcurrency: toNum(raw.tencentMaxConcurrency, 5),
        aliyunRegion: raw.aliyunRegion || 'cn-shanghai',
        aliyunMaxConcurrency: toNum(raw.aliyunMaxConcurrency, 5),
        ffmpegPath: raw.ffmpegPath || 'ffmpeg',
        ffprobePath: raw.ffprobePath || 'ffprobe',
        ffmpegTimeoutSeconds: toNum(raw.ffmpegTimeoutSeconds, 3600),
        ffmpegMaxConcurrency: toNum(raw.ffmpegMaxConcurrency, 2),
        ffmpegThreads: toNum(raw.ffmpegThreads, 0),
        localUnitPrice: toNum(raw.localUnitPrice, 0),
        outputDir: raw.outputDir || '/compose_result/',
        outputResolution: raw.outputResolution || 'FHD',
        codec: raw.codec || 'H.264',
        creditRate: toNum(raw.creditRate, 100),
        profitMultiplier: toNum(raw.profitMultiplier, 1.1)
      };
      let legacy: Record<string, any> = {};
      try { legacy = raw.pricingTiers ? JSON.parse(raw.pricingTiers) : {}; } catch { legacy = {}; }
      PRICE_FIELDS.forEach(({ suffix, legacy: legacyKey }) => {
        values[`tencentPrice${suffix}`] = toNum(raw[`tencentPrice${suffix}`], toNum(legacy[legacyKey], 0));
        values[`aliyunPrice${suffix}`] = toNum(raw[`aliyunPrice${suffix}`], 0);
      });
      form.setFieldsValue(values);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);
  useEffect(() => {
    const current = form.getFieldValue('codec');
    if (current && !codecOptions.some((item) => item.value === current)) {
      form.setFieldValue('codec', 'H.264');
    }
  }, [mode]);

  const save = async () => {
    const values = await form.validateFields();
    setSaving(true);
    try {
      await saveMediaProcessConfig(values);
      message.success('Saved successfully');
      await load();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Spin spinning={loading}>
      <PageCard title="Media processing settings" extra={<Space>
        <Button icon={<ReloadOutlined />} onClick={load}>Refresh</Button>
        <Button type="primary" icon={<SaveOutlined />} loading={saving} onClick={save}>Save configuration</Button>
      </Space>}>
        <Alert type="info" showIcon message={`Current file storage: ${STORAGE_NAMES[storageMode] || storageMode}`} description={`Tencent Cloud MPS uses the dedicated processing COS of “Tencent Cloud media service”${mediaCosConfigured ? ' (configured)' : '(not configured)'}, and the website can use other storage; Alibaba IMS reuses the website OSS, and local FFmpeg still works on its own. Results are stored back to the website’s current storage.`} style={{ marginBottom: 20 }} />
        <Form form={form} labelCol={{ flex: '165px' }} wrapperCol={{ flex: 'auto' }} labelAlign="right" style={{ maxWidth: 860 }}>
          <SectionTitle title="Common settings" style={{ justifyContent: 'center' }} />
          <Form.Item label="Enable media processing" name="enabled" valuePropName="checked" extra="When off, new full-video composition requests are rejected">
            <Switch checkedChildren="On" unCheckedChildren="Close" />
          </Form.Item>
          <Form.Item label="Media processing method" name="processMode" rules={[{ required: true, message: 'Select a processing method' }]}>
            <Select options={processOptions} style={{ maxWidth: 320 }} />
          </Form.Item>
          <Form.Item label="Final output directory" name="outputDir" rules={[{ required: true, message: 'Enter the output directory' }]} extra="Tencent MPS writes to the dedicated processing COS; after processing the permanent result is registered per the website’s current storage">
            <Input placeholder="/compose_result/" style={{ maxWidth: 360 }} />
          </Form.Item>
          <Form.Item label="Default resolution tier" name="outputResolution" rules={[{ required: true }]}><Select options={RESOLUTIONS} style={{ maxWidth: 240 }} /></Form.Item>
          <Form.Item label="Video codec" name="codec" rules={[{ required: true }]} extra="Tencent composition supports only H.264; Alibaba supports H.264/H.265; local FFmpeg offers installed encoders"><Select options={codecOptions} style={{ maxWidth: 300 }} /></Form.Item>

          {mode === 'tencent-mps' && <>
            <SectionTitle title="Tencent Cloud MPS" style={{ justifyContent: 'center' }} />
            <Form.Item label="SecretId" name="tencentSecretId" rules={[{ required: enabled, message: 'Enter SecretId' }]}><Input autoComplete="off" style={{ maxWidth: 460 }} /></Form.Item>
            <Form.Item label="SecretKey" name="tencentSecretKey" rules={[{ required: enabled, message: 'Enter SecretKey' }]} extra="**** means saved; private COS uses native bucket input/output, first authorize MPS to access COS in the Tencent Cloud console"><Input.Password autoComplete="new-password" visibilityToggle={false} style={{ maxWidth: 460 }} /></Form.Item>
            <Form.Item label="MPS region" name="tencentRegion" rules={[{ required: true }]} extra="Must match the COS region; validated automatically on save"><Select options={TENCENT_REGIONS} showSearch style={{ maxWidth: 320 }} /></Form.Item>
            <Form.Item label="Max concurrent tasks" name="tencentMaxConcurrency" rules={[{ required: true }]} extra="Stays in queue after the limit is reached"><InputNumber min={1} max={1000} /></Form.Item>
            <Form.Item label="Task callback URL" name="tencentCallbackUrl" extra="May be empty and rely on polling; a full HTTPS URL to /api/media/callback/mps is recommended"><Input placeholder="https://example.com/api/media/callback/mps" /></Form.Item>
            <PriceFields prefix="tencent" />
          </>}

          {mode === 'aliyun-ims' && <>
            <SectionTitle title="Alibaba Cloud IMS" style={{ justifyContent: 'center' }} />
            <Form.Item label="AccessKey ID" name="aliyunAccessKeyId" rules={[{ required: enabled, message: 'Enter AccessKey' }]}><Input autoComplete="off" style={{ maxWidth: 460 }} /></Form.Item>
            <Form.Item label="AccessKey Secret" name="aliyunAccessKeySecret" rules={[{ required: enabled, message: 'Enter the secret' }]} extra="Private OSS is read and written via AliyunICEDefaultRole; Timeline materials must be in the current same-region OSS; external/CDN URLs cannot be submitted directly"><Input.Password autoComplete="new-password" visibilityToggle={false} style={{ maxWidth: 460 }} /></Form.Item>
            <Form.Item label="IMS region" name="aliyunRegion" rules={[{ required: true }]} extra="Must match the OSS Endpoint region; validated automatically on save"><Select options={ALIYUN_REGIONS} showSearch style={{ maxWidth: 320 }} /></Form.Item>
            <Form.Item label="Max concurrent tasks" name="aliyunMaxConcurrency" rules={[{ required: true }]} extra="Keeps queueing after the limit, not failed"><InputNumber min={1} max={1000} /></Form.Item>
            <Form.Item label="Task callback URL" name="aliyunCallbackUrl" extra="May be empty and rely on polling; a full HTTPS URL to /api/media/callback/ims closes tasks faster"><Input placeholder="https://example.com/api/media/callback/ims" /></Form.Item>
            <PriceFields prefix="aliyun" />
          </>}

          {mode === 'local-ffmpeg' && <>
            <SectionTitle title="Local FFmpeg" style={{ justifyContent: 'center' }} />
            <Form.Item label="FFmpeg path" name="ffmpegPath" rules={[{ required: enabled, message: 'Enter the FFmpeg path' }]} extra="Enter ffmpeg if on PATH, or an absolute path"><Input style={{ maxWidth: 560 }} /></Form.Item>
            <Form.Item label="FFprobe path" name="ffprobePath" rules={[{ required: enabled, message: 'Enter the FFprobe path' }]} extra="Used to verify output and read actual duration"><Input style={{ maxWidth: 560 }} /></Form.Item>
            <Form.Item label="Temporary working directory" name="ffmpegTempDir" extra="Empty uses the Java temp directory; the runtime account needs read/write"><Input style={{ maxWidth: 560 }} /></Form.Item>
            <Form.Item label="Subtitle font file" name="ffmpegFontFile" extra="Optional; for reliable Chinese display enter the absolute font file path"><Input style={{ maxWidth: 560 }} /></Form.Item>
            <Form.Item label="Task timeout" name="ffmpegTimeoutSeconds" rules={[{ required: true }]}><InputNumber min={60} max={21600} addonAfter="s" /></Form.Item>
            <Form.Item label="Max concurrent tasks" name="ffmpegMaxConcurrency" rules={[{ required: true }]} extra="Set according to CPU, memory and disk throughput"><InputNumber min={1} max={1000} /></Form.Item>
            <Form.Item label="Encoding threads" name="ffmpegThreads" rules={[{ required: true }]} extra="0 lets FFmpeg choose automatically"><InputNumber min={0} max={256} /></Form.Item>
            <Form.Item label="Platform compute fee" name="localUnitPrice" rules={[{ required: true }]} extra="Default 0; set only when charging for local compute"><InputNumber min={0} step={0.001} addonAfter="CNY/min" /></Form.Item>
          </>}

          <SectionTitle title="Settlement parameters" style={{ justifyContent: 'center' }} />
          <Form.Item label="Credit exchange rate" name="creditRate" rules={[{ required: true }]} extra="Credits per CNY 1 of media processing cost"><InputNumber min={1} max={100000} addonBefore="CNY 1 =" addonAfter="credits" /></Form.Item>
          <Form.Item label="Profit multiplier" name="profitMultiplier" rules={[{ required: true }]} extra="1.0 is cost price, 1.1 means a 10% markup"><InputNumber min={0} max={100} step={0.1} /></Form.Item>
        </Form>
      </PageCard>
    </Spin>
  );
}
