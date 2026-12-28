import React, { useEffect, useState } from 'react';
import {
  Button,
  Collapse,
  Form,
  Input,
  InputNumber,
  Select,
  Space,
  Spin,
  Switch,
  Tag,
  Upload,
  message
} from 'antd';
import type { UploadFile } from 'antd';
import {
  ExperimentOutlined,
  ReloadOutlined,
  SaveOutlined,
  UploadOutlined
} from '@ant-design/icons';
import PageCard from '@/components/PageCard';
import {
  getImageModerationConfig,
  saveImageModerationConfig,
  testImageModeration,
  type ImageModerationConfig,
  type ModerationResult
} from '@/api/system/configTest';

/**
 * 图片内容安全审查 - 内嵌区块。
 *
 * 路径迁移说明：图片审查作为「配置信息」(/manager/aidconfig) 页面的内嵌区块统一管理，
 * 不再单独建 C 菜单；所有读写/测试接口均在 /aidconfig/imgmoderation/* 下，沿用 aidconfig:aidconfig:edit 权限。
 *
 * 注：moderationStage 为预留配置项，当前审查时机由各上传入口按场景固定
 * （本地写盘走上传前审、云存储走上传后审），暂不在 UI 暴露，避免管理员误以为可全局切换。
 */

/** suggestion → 展示色 */
function suggestionColor(s?: string | null): string {
  const v = (s || '').toLowerCase();
  if (v === 'pass') return 'green';
  if (v === 'review') return 'orange';
  if (v === 'block') return 'red';
  return 'default';
}

/** 需要规整为布尔的配置项（后端以字符串 "true"/"false" 返回） */
const BOOLEAN_KEYS: Array<keyof ImageModerationConfig> = [
  'enabled',
  'prioritizeFileUrl',
  'blockOnSuggestionReview',
  'failOpenOnError',
  'logPassed'
];

/** 把任意值转为布尔：兼容布尔本身与字符串 "true"/"false" */
function toBool(v: unknown): boolean {
  if (typeof v === 'boolean') return v;
  if (typeof v === 'string') return v.trim().toLowerCase() === 'true';
  return Boolean(v);
}

/**
 * 规整后端返回的配置：后端 GET 返回 Map<String,String>，布尔/数值项均为字符串。
 * 不做转换直接回填会让 Switch 把字符串 "false" 当真值显示为开启，导致「关不掉」。
 */
function normalizeConfig(
  raw?: Partial<Record<keyof ImageModerationConfig, unknown>> | null
): Partial<ImageModerationConfig> {
  const src = (raw || {}) as Record<string, unknown>;
  const result: Record<string, unknown> = { ...src };
  for (const key of BOOLEAN_KEYS) {
    if (src[key] !== undefined && src[key] !== null) {
      result[key] = toBool(src[key]);
    }
  }
  if (src.logRetentionDays !== undefined && src.logRetentionDays !== null) {
    const n = Number(src.logRetentionDays);
    if (!Number.isNaN(n)) result.logRetentionDays = n;
  }
  return result as Partial<ImageModerationConfig>;
}

export default function ImageModerationSection() {
  const [form] = Form.useForm<ImageModerationConfig>();
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  // 测试区状态
  const [testForm] = Form.useForm<{ fileUrl?: string }>();
  const [fileList, setFileList] = useState<UploadFile[]>([]);
  const [pickedFile, setPickedFile] = useState<File | null>(null);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<ModerationResult | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const res = await getImageModerationConfig();
      // 后端 GET 返回的是 Map<String,String>，布尔/数值项均为字符串（如 enabled="false"）。
      // 直接灌给 Switch 的 checked 时，字符串 "false" 在 JS 中为「真值」，会导致开关恒显示为开启、
      // 关闭后保存又被回显为开启。这里统一把字符串规整为真正的布尔/数字再回填表单。
      form.setFieldsValue(normalizeConfig(res.data));
    } catch {
      /* 拦截器已提示 */
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleSave = async () => {
    const values = await form.validateFields();
    setSaving(true);
    try {
      await saveImageModerationConfig(values);
      message.success('Saved successfully');
      await load();
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async () => {
    const { fileUrl } = testForm.getFieldsValue();
    if (!pickedFile && !fileUrl?.trim()) {
      message.warning('Upload an image or enter an image URL');
      return;
    }
    // 测试用当前未保存的表单值（含密钥），叠加 fileUrl
    const cfg = form.getFieldsValue();
    const payload: Record<string, any> = { ...cfg };
    if (fileUrl?.trim()) payload.fileUrl = fileUrl.trim();

    setTesting(true);
    setTestResult(null);
    try {
      const res = await testImageModeration(pickedFile, payload);
      setTestResult(res.data);
      if (res.data?.error) {
        message.error(res.data?.errorMessage || 'Moderation call failed');
      } else {
        message.success('Moderation complete');
      }
    } catch (e: any) {
      message.error(e?.message || 'Test request failed');
    } finally {
      setTesting(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <Spin spinning={loading}>
        <PageCard
          title="Image content moderation settings"
          extra={
            <Space>
              <Button icon={<ReloadOutlined />} onClick={load} loading={loading}>
                Refresh
              </Button>
              <Button
                type="primary"
                icon={<SaveOutlined />}
                onClick={handleSave}
                loading={saving}
              >
                Save configuration
              </Button>
            </Space>
          }
        >
          <Form
            form={form}
            layout="horizontal"
            labelCol={{ flex: '160px' }}
            wrapperCol={{ flex: 'auto' }}
            labelAlign="right"
            style={{ maxWidth: 720 }}
            initialValues={{
              enabled: false,
              provider: 'tencent',
              tencentRegion: 'ap-shanghai',
              prioritizeFileUrl: true,
              moderationStage: 'AFTER_UPLOAD',
              blockOnSuggestionReview: true,
              failOpenOnError: false,
              logPassed: false,
              logRetentionDays: 90
            }}
          >
            <Form.Item label="Moderation master switch" name="enabled" valuePropName="checked">
              <Switch checkedChildren="On" unCheckedChildren="Close" />
            </Form.Item>
            <Form.Item label="Provider" name="provider">
              <Select
                options={[{ label: 'Tencent Cloud', value: 'tencent' }]}
                style={{ maxWidth: 280 }}
              />
            </Form.Item>
            <Form.Item label="SecretId" name="tencentSecretId">
              <Input placeholder="Tencent Cloud SecretId" autoComplete="off" />
            </Form.Item>
            <Form.Item
              label="SecretKey"
              name="tencentSecretKey"
              extra="**** means unchanged; leaving empty does not clear the original value"
            >
              <Input.Password
                placeholder="Tencent Cloud SecretKey"
                autoComplete="new-password"
                visibilityToggle={false}
              />
            </Form.Item>
            <Form.Item label="Tencent Cloud region" name="tencentRegion">
              <Select
                style={{ maxWidth: 280 }}
                options={[
                  { label: 'Shanghai ap-shanghai', value: 'ap-shanghai' },
                  { label: 'Guangzhou ap-guangzhou', value: 'ap-guangzhou' },
                  { label: 'Beijing ap-beijing', value: 'ap-beijing' },
                  { label: 'Nanjing ap-nanjing', value: 'ap-nanjing' },
                  { label: 'Singapore ap-singapore', value: 'ap-singapore' }
                ]}
              />
            </Form.Item>
            <Form.Item
              label="Block when suspected"
              name="blockOnSuggestionReview"
              valuePropName="checked"
              extra="Whether to block suspected violations"
            >
              <Switch checkedChildren="Block" unCheckedChildren="Allow" />
            </Form.Item>
            <Form.Item
              label="Allow on error"
              name="failOpenOnError"
              valuePropName="checked"
              extra="Whether to allow when the moderation service errors; blocked by default"
            >
              <Switch checkedChildren="Allow" unCheckedChildren="Block" />
            </Form.Item>
            <Form.Item
              label="Prefer image URL"
              name="prioritizeFileUrl"
              valuePropName="checked"
              extra="With COS, prefer letting the moderation service fetch the image"
            >
              <Switch checkedChildren="Yes" unCheckedChildren="No" />
            </Form.Item>
            <Form.Item
              label="Log passed checks"
              name="logPassed"
              valuePropName="checked"
              extra="Also log passing images"
            >
              <Switch checkedChildren="Records" unCheckedChildren="Do not log" />
            </Form.Item>
            <Form.Item label="Log retention days" name="logRetentionDays">
              <InputNumber min={1} max={3650} style={{ width: 160 }} />
            </Form.Item>
            <Form.Item label="Moderation timing" name="moderationStage" hidden>
              <Input />
            </Form.Item>
          </Form>
        </PageCard>
      </Spin>

      <PageCard
        title="Moderation test"
        extra={
          <Button
            type="primary"
            ghost
            icon={<ExperimentOutlined />}
            onClick={handleTest}
            loading={testing}
          >
            Test moderation
          </Button>
        }
      >
        <div className="help-text" style={{ marginBottom: 12 }}>
          Upload an image or enter an image URL to run a check with the current (unsaved) configuration above. Results are not stored.
        </div>
        <Form form={testForm} layout="vertical" style={{ maxWidth: 560 }}>
          <Form.Item label="Upload image">
            <Upload
              accept="image/*"
              listType="picture"
              maxCount={1}
              fileList={fileList}
              beforeUpload={(file) => {
                setPickedFile(file as File);
                setFileList([
                  {
                    uid: '-1',
                    name: file.name,
                    status: 'done'
                  }
                ]);
                // 拦截自动上传
                return false;
              }}
              onRemove={() => {
                setPickedFile(null);
                setFileList([]);
                return true;
              }}
            >
              <Button icon={<UploadOutlined />}>Choose image</Button>
            </Upload>
          </Form.Item>
          <Form.Item
            label="or enter an image URL"
            name="fileUrl"
            extra="Choose one of upload or URL; an uploaded file takes priority"
          >
            <Input placeholder="https://example.com/image.jpg" allowClear />
          </Form.Item>
        </Form>

        {testResult && (
          <div style={{ marginTop: 8 }}>
            <Space size={16} wrap style={{ marginBottom: 12 }}>
              <span>
                Suggested action:{' '}
                <Tag color={suggestionColor(testResult.suggestion)}>
                  {testResult.suggestion || '--'}
                </Tag>
              </span>
              <span>
                Matched labels: <Tag bordered={false}>{testResult.label || '--'}</Tag>
                {testResult.subLabel ? (
                  <Tag bordered={false}>{testResult.subLabel}</Tag>
                ) : null}
              </span>
              <span>
                Score:{' '}
                <Tag bordered={false} color="blue">
                  {testResult.score ?? '--'}
                </Tag>
              </span>
              {testResult.requestId && (
                <span className="help-text">
                  RequestId: {testResult.requestId}
                </span>
              )}
            </Space>
            {testResult.error && testResult.errorMessage && (
              <div style={{ color: '#ff4d4f', marginBottom: 12 }}>
                Error: {testResult.errorMessage}
              </div>
            )}
            {testResult.rawJson && (
              <Collapse
                ghost
                items={[
                  {
                    key: 'raw',
                    label: (
                      <span style={{ fontWeight: 500 }}>Raw moderation result (rawJson)</span>
                    ),
                    children: (
                      <pre className="readonly-preview" style={{ maxHeight: 360 }}>
                        {(() => {
                          try {
                            return JSON.stringify(JSON.parse(testResult.rawJson!), null, 2);
                          } catch {
                            return testResult.rawJson;
                          }
                        })()}
                      </pre>
                    )
                  }
                ]}
              />
            )}
          </div>
        )}
      </PageCard>
    </div>
  );
}
