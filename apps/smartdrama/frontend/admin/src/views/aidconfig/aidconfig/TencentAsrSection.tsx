import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  Button,
  Collapse,
  Descriptions,
  Form,
  Input,
  InputNumber,
  Modal,
  Select,
  Space,
  Spin,
  Switch,
  Table,
  Upload,
  message
} from 'antd';
import type { TableColumnsType, UploadFile } from 'antd';
import { CopyOutlined, ExperimentOutlined, InboxOutlined, ReloadOutlined, SaveOutlined } from '@ant-design/icons';
import PageCard from '@/components/PageCard';
import SectionTitle from '@/components/SectionTitle';
import {
  getTencentAsrConfig,
  saveTencentAsrConfig,
  testTencentAsr,
  type TencentAsrTestCue,
  type TencentAsrTestResult
} from '@/api/aidconfig/aidconfig';
import './TencentAsrSection.less';

const REGION_OPTIONS = [
  { label: 'Guangzhou ap-guangzhou', value: 'ap-guangzhou' },
  { label: 'Shanghai ap-shanghai', value: 'ap-shanghai' },
  { label: 'Beijing ap-beijing', value: 'ap-beijing' },
  { label: 'Nanjing ap-nanjing', value: 'ap-nanjing' },
  { label: 'Chengdu ap-chengdu', value: 'ap-chengdu' },
  { label: 'Chongqing ap-chongqing', value: 'ap-chongqing' },
  { label: 'Hong Kong ap-hongkong', value: 'ap-hongkong' },
  { label: 'Singapore ap-singapore', value: 'ap-singapore' },
  { label: 'Tokyo ap-tokyo', value: 'ap-tokyo' }
];

/** 只提供支持字幕详细时间戳的腾讯云常用 16k 引擎。 */
const ENGINE_OPTIONS = [
  { label: 'Chinese-English large model 2.0 (recommended)', value: '16k_zh_en_2.0' },
  { label: 'Chinese-English large model 1.0', value: '16k_zh_en' },
  { label: 'Mandarin general', value: '16k_zh' },
  { label: 'English general', value: '16k_en' },
  { label: 'Cantonese general', value: '16k_yue' }
];

function toBool(value: unknown): boolean {
  return typeof value === 'string' ? value.trim().toLowerCase() === 'true' : Boolean(value);
}

function toNumber(value: unknown, fallback: number): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

const TEST_VIDEO_EXTENSIONS = ['mp4', 'flv', '3gp'];

function formatSeconds(value?: number): string {
  if (value === undefined || value === null || !Number.isFinite(value)) return '--';
  const minutes = Math.floor(value / 60);
  const seconds = value - minutes * 60;
  return `${String(minutes).padStart(2, '0')}:${seconds.toFixed(3).padStart(6, '0')}`;
}

function formatFileSize(value?: number): string {
  if (value === undefined || value === null || !Number.isFinite(value)) return '--';
  if (value >= 1024 * 1024) return `${(value / 1024 / 1024).toFixed(2)} MB`;
  return `${(value / 1024).toFixed(2)} KB`;
}

/** 腾讯云语音识别专用配置区块。 */
export default function TencentAsrSection() {
  const [form] = Form.useForm();
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [testOpen, setTestOpen] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testFile, setTestFile] = useState<File | null>(null);
  const [testFileList, setTestFileList] = useState<UploadFile[]>([]);
  const [testResult, setTestResult] = useState<TencentAsrTestResult | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const response: any = await getTencentAsrConfig();
      const raw = (response?.data || {}) as Record<string, unknown>;
      form.setFieldsValue({
        enabled: toBool(raw.enabled),
        secretId: raw.secretId,
        secretKey: raw.secretKey,
        region: raw.region || 'ap-guangzhou',
        engineModelType: raw.engineModelType || '16k_zh_en_2.0',
        sentenceMaxLength: toNumber(raw.sentenceMaxLength, 10),
        speakerDiarization: toNumber(raw.speakerDiarization, 0) === 1,
        hotwordId: raw.hotwordId,
        hotwordList: raw.hotwordList,
        timeoutSeconds: toNumber(raw.timeoutSeconds, 180),
        maxAttempts: toNumber(raw.maxAttempts, 2)
      });
    } finally {
      setLoading(false);
    }
  }, [form]);

  useEffect(() => {
    load();
  }, [load]);

  const handleSave = async () => {
    const values = await form.validateFields();
    setSaving(true);
    try {
      await saveTencentAsrConfig({
        ...values,
        speakerDiarization: values.speakerDiarization ? 1 : 0
      });
      message.success('Saved successfully');
      await load();
    } finally {
      setSaving(false);
    }
  };

  const handleTestFile = (file: File) => {
    const extension = file.name.split('.').pop()?.toLowerCase() || '';
    if (!TEST_VIDEO_EXTENSIONS.includes(extension)) {
      message.error('Only MP4, FLV and 3GP videos supported');
      return Upload.LIST_IGNORE;
    }
    if (file.size > 1024 * 1024 * 1024) {
      message.error('Test video cannot exceed 1GB');
      return Upload.LIST_IGNORE;
    }
    setTestFile(file);
    setTestResult(null);
    setTestFileList([{ uid: file.name, name: file.name, size: file.size, status: 'done' }]);
    return false;
  };

  const handleTest = async () => {
    if (!testFile) {
      message.warning('Select a test video first');
      return;
    }
    setTesting(true);
    setTestResult(null);
    try {
      const response = await testTencentAsr(testFile);
      setTestResult(response.data || null);
      message.success('Recognition test complete');
    } finally {
      setTesting(false);
    }
  };

  const copyResult = async () => {
    const text = testResult?.text || '';
    if (!text) {
      message.warning('No text to copy');
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
      message.success('Recognized text copied');
    } catch {
      message.error('Copy failed. Copy manually');
    }
  };

  const cueColumns: TableColumnsType<TencentAsrTestCue> = [
    {
      title: 'Seq',
      width: 64,
      render: (_: unknown, __: TencentAsrTestCue, index: number) => index + 1
    },
    {
      title: 'Time',
      width: 190,
      render: (_: unknown, cue: TencentAsrTestCue) =>
        `${formatSeconds(cue.startSeconds)} – ${formatSeconds(cue.endSeconds)}`
    },
    {
      title: 'Speaker',
      dataIndex: 'speaker',
      width: 110,
      render: (value?: string) => value || '--'
    },
    {
      title: 'Final subtitles',
      dataIndex: 'text',
      render: (value?: string) => value || '--'
    }
  ];

  return (
    <Spin spinning={loading}>
      <PageCard
        title="Tencent Cloud speech recognition settings"
        extra={
          <Space>
            <Button icon={<ExperimentOutlined />} onClick={() => setTestOpen(true)}>
              Test recognition
            </Button>
            <Button icon={<ReloadOutlined />} onClick={load} loading={loading}>
              Refresh
            </Button>
            <Button type="primary" icon={<SaveOutlined />} onClick={handleSave} loading={saving}>
              Save configuration
            </Button>
          </Space>
        }
      >
        <Form
          className="tencent-asr-form"
          form={form}
          layout="horizontal"
          labelCol={{ flex: '150px' }}
          wrapperCol={{ flex: '1 1 0', style: { minWidth: 0 } }}
          labelAlign="right"
          style={{ width: '100%', maxWidth: 760 }}
        >
          <SectionTitle title="Auto subtitles" style={{ justifyContent: 'center' }} />
          <Form.Item
            label="Generate subtitles automatically"
            name="enabled"
            valuePropName="checked"
            extra="When on, export recognizes each storyboard video with dialogue synchronously; a recognition failure fails the export. When off, original subtitle joining is used."
          >
            <Switch checkedChildren="On" unCheckedChildren="Close" />
          </Form.Item>

          <SectionTitle title="Tencent Cloud credentials" style={{ justifyContent: 'center' }} />
          <Form.Item label="SecretId" name="secretId">
            <Input placeholder="Tencent Cloud SecretId" autoComplete="off" allowClear />
          </Form.Item>
          <Form.Item label="SecretKey" name="secretKey" extra="**** means unchanged; leaving empty does not clear the original value">
            <Input.Password placeholder="Tencent Cloud SecretKey" autoComplete="new-password" visibilityToggle={false} />
          </Form.Item>
          <Form.Item label="API region" name="region" rules={[{ required: true, message: 'Select API region' }]}>
            <Select style={{ maxWidth: 320 }} options={REGION_OPTIONS} showSearch optionFilterProp="label" />
          </Form.Item>

          <SectionTitle title="Recognition & subtitles" style={{ justifyContent: 'center' }} />
          <Form.Item label="Recognition engine" name="engineModelType" rules={[{ required: true, message: 'Select a recognition engine' }]}>
            <Select style={{ maxWidth: 320 }} options={ENGINE_OPTIONS} />
          </Form.Item>
          <Form.Item
            label="Max characters per subtitle line"
            name="sentenceMaxLength"
            rules={[{ required: true, message: 'Enter max characters per subtitle line' }]}
            extra="An upper bound, not a fixed count. At 10, each line has at most 10 characters and may be fewer at punctuation or sentence end; 6–40 allowed; commas and periods are removed in the final display."
          >
            <InputNumber min={6} max={40} precision={0} style={{ width: 180 }} addonAfter="chars" />
          </Form.Item>
          <Form.Item
            label="Speaker separation"
            name="speakerDiarization"
            valuePropName="checked"
            extra="Segments multi-speaker audio; final character names still follow matching against the storyboard dialogue."
          >
            <Switch checkedChildren="On" unCheckedChildren="Close" />
          </Form.Item>
          <Form.Item label="Hotword list ID" name="hotwordId" extra="ID of a hotword list created in the Tencent Cloud console; optional.">
            <Input allowClear placeholder="Hotword list ID" />
          </Form.Item>
          <Form.Item
            label="Temporary hotwords"
            name="hotwordList"
            extra="Format: word|weight, comma separated; temporary hotwords take priority when both are filled."
          >
            <Input.TextArea rows={3} allowClear placeholder="CharacterName|10,ProperNoun|8" />
          </Form.Item>

          <SectionTitle title="Failure handling" style={{ justifyContent: 'center' }} />
          <Form.Item label="Max wait per shot" name="timeoutSeconds" rules={[{ required: true, message: 'Enter the max wait' }]}>
            <InputNumber min={30} max={600} precision={0} style={{ width: 180 }} addonAfter="s" />
          </Form.Item>
          <Form.Item
            label="Max attempts"
            name="maxAttempts"
            rules={[{ required: true, message: 'Enter the number of attempts' }]}
            extra="Includes the first recognition; if all attempts fail the whole video export fails."
          >
            <InputNumber min={1} max={3} precision={0} style={{ width: 180 }} addonAfter="call" />
          </Form.Item>
        </Form>
      </PageCard>

      <Modal
        title="Tencent Cloud speech recognition test"
        open={testOpen}
        width={960}
        maskClosable={!testing}
        closable={!testing}
        keyboard={!testing}
        onCancel={() => setTestOpen(false)}
        footer={[
          <Button key="close" disabled={testing} onClick={() => setTestOpen(false)}>
            Close
          </Button>,
          <Button key="test" type="primary" loading={testing} disabled={!testFile} onClick={handleTest}>
            {testing ? 'Recognizing' : 'Start recognition'}
          </Button>
        ]}
      >
        <Alert
          type="info"
          showIcon
          message="Tests with the saved configuration, even with the master switch off. Testing incurs Tencent Cloud ASR fees, results are not stored, and the temporary video is deleted afterwards."
          style={{ marginBottom: 16 }}
        />

        <Upload.Dragger
          accept=".mp4,.flv,.3gp,video/mp4,video/x-flv,video/3gpp"
          maxCount={1}
          disabled={testing}
          fileList={testFileList}
          beforeUpload={(file) => handleTestFile(file as File)}
          onRemove={() => {
            setTestFile(null);
            setTestFileList([]);
            setTestResult(null);
            return true;
          }}
        >
          <p className="ant-upload-drag-icon">
            <InboxOutlined />
          </p>
          <p className="ant-upload-text">Click or drop a test video</p>
          <p className="ant-upload-hint">MP4, FLV, 3GP; file size is also limited by admin file storage settings</p>
        </Upload.Dragger>

        {testing && (
          <Alert
            type="warning"
            showIcon
            message="Video submitted; waiting for Tencent Cloud’s final result. Do not close the window."
            style={{ marginTop: 16 }}
          />
        )}

        {testResult && (
          <div className="tencent-asr-test-result">
            <SectionTitle title="Final recognition result" style={{ justifyContent: 'center' }} />
            <Descriptions
              size="small"
              column={4}
              items={[
                { key: 'file', label: 'File', children: testResult.fileName || '--' },
                { key: 'size', label: 'Size', children: formatFileSize(testResult.fileSize) },
                { key: 'duration', label: 'Duration', children: formatSeconds(testResult.durationSeconds) },
                { key: 'cues', label: 'Subtitle segments', children: testResult.cueCount ?? 0 },
                {
                  key: 'elapsed',
                  label: 'Test duration',
                  children: testResult.elapsedMs ? `${(testResult.elapsedMs / 1000).toFixed(2)} s` : '--'
                }
              ]}
            />

            <div className="tencent-asr-result-title">
              <span>Full recognized text</span>
              <Button size="small" icon={<CopyOutlined />} onClick={copyResult}>
                Copy text
              </Button>
            </div>
            <Input.TextArea value={testResult.text || ''} readOnly autoSize={{ minRows: 4, maxRows: 10 }} />

            <div className="tencent-asr-result-title">Timestamped segments</div>
            <Table<TencentAsrTestCue>
              size="small"
              pagination={false}
              rowKey={(_, index) => String(index)}
              columns={cueColumns}
              dataSource={testResult.cues || []}
              scroll={{ y: 320 }}
            />

            {testResult.rawText && (
              <Collapse
                ghost
                items={[
                  {
                    key: 'raw',
                    label: 'View Tencent Cloud raw text',
                    children: <pre className="tencent-asr-raw-result">{testResult.rawText}</pre>
                  }
                ]}
              />
            )}
          </div>
        )}
      </Modal>
    </Spin>
  );
}
