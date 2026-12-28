import React, { useState } from 'react';
import { Input, InputNumber, Select, Switch } from 'antd';
import { EyeInvisibleOutlined, EyeOutlined } from '@ant-design/icons';

import AgentModelField from './AgentModelField';
import ShotDensityField from './ShotDensityField';
import ProjectGenConfigField from './ProjectGenConfigField';
import WxpayCertField from './WxpayCertField';
import UploadTypeLimitsField from './UploadTypeLimitsField';
import JsonArrayField from './JsonArrayField';
import ImageUpload from '@/components/ImageUpload';
import { BUILTIN_CAPTCHA_BACKGROUNDS } from '@/utils/builtinImages';
import JsonObjectEditor from '@/views/aid/aimanage/JsonObjectEditor';
import {
  CATEGORY_SELECT_OPTIONS,
  SELECT_FIELD_OPTIONS,
  isAgentModelJson,
  isBooleanLike,
  isJsonLike,
  isLongText,
  isNumericField,
  isSensitive
} from './maps';

interface Props {
  name: string;
  value: string;
  onChange: (v: string) => void;
  models?: any[];
  category?: string;
  savedSecret?: boolean;
}

/**
 * 根据配置项名称 / 值智能选择合适的编辑控件
 */
export default function ValueField({ name, value, onChange, models, category, savedSecret }: Props) {
  const [showSecret, setShowSecret] = useState(false);

  if (category === 'realtime' && name === 'allowed_origins') {
    return <div style={{ width: '100%' }}>
      <Input.TextArea aria-label="Allowed website origins" value={value || ''}
        onChange={(event) => onChange(event.target.value)} autoSize={{ minRows: 3, maxRows: 8 }}
        placeholder="One origin per line, with protocol, domain and port; no page path" />
      <div style={{ marginTop: 8, color: 'var(--ant-color-text-secondary, #64748b)' }}>
        Applies to new connections within 5 seconds after saving, no restart. Only explicit origins; no wildcards.
        Empty allows same origin only; existing connections still need login, ticket and business permission checks.
      </div>
    </div>;
  }

  // 0. 分类内专属控件（优先级最高）
  if (category === 'account_security' && name === 'cancel_re_registration_enabled') {
    const checked = value === 'true';
    return (
      <div style={{ width: '100%' }}>
        <div className="switch-wrap">
          <Switch checked={checked} onChange={(enabled) => onChange(enabled ? 'true' : 'false')} />
          <span className="switch-text">{checked ? 'On' : 'Off'}</span>
        </div>
        <div style={{ marginTop: 6, color: '#64748b', fontSize: 12, lineHeight: '20px' }}>
          When on, the original phone, email or WeChat cannot register again during the restriction period; when off, a deleted account can re-register immediately.
        </div>
      </div>
    );
  }
  if (category === 'account_security' && name === 'cancel_re_registration_days') {
    return (
      <div style={{ width: '100%' }}>
        <InputNumber
          value={value === '' || value === null || value === undefined ? undefined : Number(value)}
          onChange={(days) => onChange(days == null ? '' : String(days))}
          min={1}
          max={3650}
          precision={0}
          addonAfter="days"
          style={{ width: '100%' }}
        />
        <div style={{ marginTop: 6, color: '#64748b', fontSize: 12, lineHeight: '20px' }}>
          1–3650 days allowed; applies only when the restriction switch above is on; default 15 days.
        </div>
      </div>
    );
  }
  // 0.0 微信支付证书字段：privateKey（应用私钥/apiclient_key.pem）、serialNo（证书序列号/apiclient_cert.pem）
  //     支持上传证书文件并解析内容/序列号，仅解析存库、不落盘。
  if (category === 'wxpay' && (name === 'privateKey' || name === 'serialNo' || name === 'publicKey')) {
    return <WxpayCertField name={name} value={value} onChange={onChange} />;
  }
  // 0.0.0 分镜镜头数下限锚点：storyboard / shot_density_floor —— 用「每镜字数+上浮比例」表单替代裸 JSON，带三档预览
  if (category === 'storyboard' && name === 'shot_density_floor') {
    return <ShotDensityField value={value} onChange={onChange} />;
  }
  // 0.0.1 项目生成配置兜底：project_gen_config / sceneCode —— 双模式（经济/性能）表单
  if (category === 'project_gen_config') {
    return (
      <ProjectGenConfigField
        name={name}
        value={value}
        onChange={onChange}
      />
    );
  }
  // 基础配置中的交流二维码统一走图片上传，上传成功后保存对象存储地址。
  if (category === 'basic' && name === 'exchange_image_url') {
    return (
      <ImageUpload
        value={value}
        onChange={(v) => onChange(v)}
        maxCount={1}
        maxSize={5}
        accept="image/*"
      />
    );
  }
  // SEO 关键词以逗号持久化，后台用标签逐个维护，支持回车、中文逗号和英文逗号分隔。
  if (category === 'basic' && name === 'site_keywords') {
    const keywords = value
      ? value
          .split(/[,，]/)
          .map((item) => item.trim())
          .filter(Boolean)
      : [];
    return (
      <Select
        mode="tags"
        value={keywords}
        tokenSeparators={[',', ', ']}
        placeholder="Type a keyword and press Enter, e.g. AI comics"
        maxTagCount="responsive"
        style={{ width: '100%' }}
        onChange={(items) =>
          onChange(
            Array.from(new Set((items as string[]).map((item) => item.trim()).filter(Boolean))).join(',')
          )
        }
      />
    );
  }
  if (category === 'basic' && name === 'site_description') {
    return (
      <Input.TextArea
        value={value}
        onChange={(e) => onChange(e.target.value)}
        rows={4}
        maxLength={300}
        showCount
        placeholder="Summarize the platform positioning and core capabilities, 80–160 characters recommended"
      />
    );
  }
  // 短信宝由本平台维护完整短信内容，{code} 会在发送前替换为实际验证码。
  if (category === 'sms' && name === 'smsBaoContentTemplate') {
    return (
      <div style={{ width: '100%' }}>
        <Input.TextArea
          value={value}
          onChange={(e) => onChange(e.target.value)}
          rows={3}
          maxLength={300}
          showCount
          placeholder="e.g. [SmartDrama] Your verification code is {code}"
        />
        <div style={{ marginTop: 6, color: '#64748b', fontSize: 12 }}>
          Content must include  <code>{'{code}'}</code>; write the signature directly at the start of the template.
        </div>
      </div>
    );
  }
  // 0.1 captcha 背景图：走后台管理上传接口（按 aid_config oss.uploadMode 动态分发 local/oss），
  //     自动回填地址（本地模式回填 /profile/... ，OSS 模式回填远程 URL），逗号分隔多图
  if (category === 'captcha' && name === 'background_urls') {
    return (
      <div>
        <ImageUpload
          value={value === BUILTIN_CAPTCHA_BACKGROUNDS.join(',') ? '' : value}
          onChange={(v) => onChange(v)}
          maxCount={10}
          maxSize={5}
          accept="image/*"
        />
        <div style={{ marginTop: 8, color: '#64748b', fontSize: 12 }}>The built-in backgrounds below are used when empty; uploaded custom backgrounds take priority.</div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 8 }}>
          {BUILTIN_CAPTCHA_BACKGROUNDS.map((src, index) => <img key={src} src={src} alt={`Built-in captcha background ${index + 1}`} width={84} height={52} style={{ objectFit: 'cover', borderRadius: 4 }} />)}
        </div>
      </div>
    );
  }
  // 0.2 分类型上传限制（oss.uploadTypeLimits）：JSON 数组，用表单（类型名+扩展名标签+大小MB）维护，运营无需手写 JSON
  if (category === 'oss' && name === 'uploadTypeLimits') {
    return <UploadTypeLimitsField value={value} onChange={onChange} />;
  }
  // 0.2.1 微信公众号关注后自动回复：多行文本，留空则关注后不回复
  if (category === 'wxLogin' && name === 'wxLoginSubscribeReply') {
    return (
      <div style={{ width: '100%' }}>
        <Input.TextArea
          value={value}
          onChange={(e) => onChange(e.target.value)}
          rows={4}
          maxLength={600}
          showCount
          placeholder="Text auto-replied after a user follows the official account; no reply if empty"
        />
        <div style={{ marginTop: 6, color: '#64748b', fontSize: 12, lineHeight: '20px' }}>
          Sent as a passive reply by the callback when a user follows the official account (subscribe event); line breaks allowed; click “Sync configuration” after saving.
        </div>
      </div>
    );
  }
  // 0.3 图片URL域名白名单（oss.imageUrlWhitelist）：逗号分隔，用标签式输入更直观
  if (category === 'oss' && name === 'imageUrlWhitelist') {
    const arr = value ? value.split(',').map((s) => s.trim()).filter(Boolean) : [];
    return (
      <Select
        mode="tags"
        value={arr}
        tokenSeparators={[',', ', ']}
        notFoundContent={null}
        placeholder="Enter trusted image domain prefixes, separated by Enter or comma, e.g. https://cdn.xxx.com"
        style={{ width: '100%' }}
        onChange={(vals) => onChange((vals as string[]).map((s) => s.trim()).filter(Boolean).join(','))}
      />
    );
  }

  if (category === 'oss' && name === 'resourceAccessDomain') {
    return (
      <div style={{ width: '100%' }}>
        <Input
          aria-label="Resource access URL"
          value={value}
          onChange={(e) => onChange(e.target.value.trim())}
          placeholder="https://cdn.example.com"
        />
        <div style={{ marginTop: 6, color: '#64748b', fontSize: 12, lineHeight: '20px' }}>
          Must be entered manually, then click “Sync configuration” after saving. Enter the protocol and domain reachable by browsers and the server; include non-default ports (e.g. https://media.example.com:8443). Do not include /profile, object paths or query parameters. The database still stores relative paths; before saving, local uploaded files are verified as readable via this URL.
        </div>
      </div>
    );
  }

  if (category === 'oss' && name === 'modelSignedUrlExpireHours') {
    return (
      <div style={{ width: '100%' }}>
        <InputNumber
          value={value ? Number(value) : 72}
          min={1}
          max={168}
          precision={0}
          addonAfter="hours"
          style={{ width: '100%' }}
          onChange={(v) => onChange(v == null ? '' : String(v))}
        />
        <div style={{ marginTop: 6, color: '#64748b', fontSize: 12, lineHeight: '20px' }}>
          Read only when a task gets a concurrency slot and is about to be submitted to the external model. COS, OSS and Qiniu generate temporary signed links; with an OSS internal endpoint, signing uses the same-region public endpoint. 72 hours recommended, max 168.
        </div>
      </div>
    );
  }

  // 模型官方原价换算为积分的系统基础倍率。字段说明固定在页面，避免依赖数据库备注展示。
  if (category === 'media' && name === 'ai_billing_global_multiplier') {
    return (
      <div style={{ width: '100%' }}>
        <InputNumber
          value={value === '' || value === null || value === undefined ? undefined : Number(value)}
          onChange={(v) => onChange(v == null ? '' : String(v))}
          min={0.01}
          max={100000}
          precision={4}
          controls={false}
          addonAfter="credits/CNY"
          style={{ width: '100%' }}
        />
        <div style={{ marginTop: 6, color: '#64748b', fontSize: 12, lineHeight: '20px' }}>
          Final credits = SKU official price (CNY) × model base multiplier × model multiplier; official account amount = credits ÷ this multiplier.
        </div>
      </div>
    );
  }

  // 0.3 分类内下拉（如 captcha.type）
  if (category && CATEGORY_SELECT_OPTIONS[category]?.[name]) {
    return (
      <Select
        value={value}
        options={CATEGORY_SELECT_OPTIONS[category][name]}
        onChange={(v) => onChange(v)}
        placeholder="Please select"
        style={{ width: '100%' }}
      />
    );
  }

  // 1. 下拉选择
  if (SELECT_FIELD_OPTIONS[name]) {
    return (
      <Select
        value={value}
        options={SELECT_FIELD_OPTIONS[name]}
        onChange={(v) => onChange(v)}
        placeholder="Please select"
        style={{ width: '100%' }}
      />
    );
  }

  // 2. 布尔开关
  if (isBooleanLike(value)) {
    const checked = value === 'true';
    return (
      <div className="switch-wrap">
        <Switch checked={checked} onChange={(c) => onChange(c ? 'true' : 'false')} />
        <span className="switch-text">{checked ? 'On' : 'Off'}</span>
      </div>
    );
  }

  // 3. agent_model 字段：专用下拉 + 可选默认参数
  if (isAgentModelJson(name)) {
    return <AgentModelField name={name} value={value} onChange={onChange} models={models || []} />;
  }

  // 4. 其它 JSON 结构：普通对象用可视化键值编辑，数组用可视化列表编辑，均无需手写 JSON
  if (isJsonLike(value)) {
    if (isPlainObjectValue(value)) {
      return (
        <JsonObjectEditor
          value={value}
          onChange={(jsonStr) => onChange(jsonStr ?? '')}
          emptyText="No parameters; click to add"
        />
      );
    }
    return <JsonArrayField value={value} onChange={onChange} />;
  }

  // 4. 敏感字段（密码框）
  if (isSensitive(name)) {
    return (
      <Input
        value={savedSecret ? '' : value}
        onChange={(e) => onChange(e.target.value)}
        type={showSecret ? 'text' : 'password'}
        placeholder={savedSecret ? 'Configured; enter a new value to replace' : 'Enter a configuration value'}
        suffix={
          <span
            style={{ cursor: 'pointer', color: '#94a3b8' }}
            onClick={() => setShowSecret((s) => !s)}
          >
            {showSecret ? <EyeInvisibleOutlined /> : <EyeOutlined />}
          </span>
        }
      />
    );
  }

  // 5. 数字
  if (isNumericField(category, name)) {
    return (
      <InputNumber
        value={value === '' || value === null || value === undefined ? undefined : Number(value)}
        onChange={(v) => onChange(v == null ? '' : String(v))}
        placeholder="Enter a number"
        controls={false}
        style={{ width: '100%' }}
      />
    );
  }

  // 6. 长文本
  if (isLongText(value)) {
    return (
      <Input.TextArea
        value={value}
        onChange={(e) => onChange(e.target.value)}
        rows={4}
        placeholder="Enter a configuration value"
      />
    );
  }

  // 7. 普通文本
  return (
    <Input
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder="Enter a configuration value"
      allowClear
    />
  );
}

/** 判断值是否为可用键值编辑器可视化编辑的普通 JSON 对象（空串视为空对象） */
function isPlainObjectValue(v: string): boolean {
  const s = (v ?? '').trim();
  if (!s) return true;
  try {
    const parsed = JSON.parse(s);
    return parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed);
  } catch {
    return false;
  }
}
