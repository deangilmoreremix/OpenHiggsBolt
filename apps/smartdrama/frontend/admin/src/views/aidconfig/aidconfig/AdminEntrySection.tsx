import React, { useEffect, useMemo, useState } from 'react';
import { Alert, Button, Card, Form, Input, InputNumber, Space, Switch, Tag, Tooltip, message } from 'antd';
import {
  CopyOutlined, ExportOutlined, ReloadOutlined, SafetyCertificateOutlined, SaveOutlined, SyncOutlined
} from '@ant-design/icons';

import { listAidconfig, updateAidconfig, addAidconfig } from '@/api/aidconfig/aidconfig';
import { resolveAppUrl } from '@/utils/ruoyi';
import './style.less';

const CATEGORY = 'admin_entry';
const KEY_ENABLED = 'enabled';
const KEY_CODE = 'access_code';
const KEY_RATE = 'rate_limit_per_min';
const CODE_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';

interface CfgItem {
  id?: number;
  configName: string;
  configValue: string;
}

/** 生成 12 位（大小写字母 + 数字）随机访问码 */
function genCode(): string {
  if (!window.crypto?.getRandomValues) {
    throw new Error('This browser does not support secure random numbers');
  }
  let s = '';
  const arr = new Uint32Array(12);
  window.crypto.getRandomValues(arr);
  for (let i = 0; i < arr.length; i++) s += CODE_CHARS[arr[i] % CODE_CHARS.length];
  return s;
}

/**
 * 后台登录入口安全配置（需求：可配置的随机登录路径）。
 * 开启后只有 {@code 站点/<访问码>} 能进入登录页，其它页面登录后正常访问；与后端 aid_config(admin_entry) 联动。
 */
export default function AdminEntrySection() {
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [enabled, setEnabled] = useState(false);
  const [code, setCode] = useState('');
  const [rateLimit, setRateLimit] = useState<number>(10);
  const [items, setItems] = useState<Record<string, CfgItem>>({});

  const load = async () => {
    setLoading(true);
    try {
      const res: any = await listAidconfig({ pageNum: 1, pageSize: 1000, category: CATEGORY });
      const rows: any[] = (res.rows || res.data || []).filter((r: any) => r.category === CATEGORY);
      const map: Record<string, CfgItem> = {};
      rows.forEach((r) => { map[r.configName] = { id: r.id, configName: r.configName, configValue: r.configValue }; });
      setItems(map);
      setEnabled(['true', 'Y', '1'].includes(String(map[KEY_ENABLED]?.configValue || '').trim()));
      setCode(map[KEY_CODE]?.configValue || '');
      const rl = parseInt(String(map[KEY_RATE]?.configValue ?? '').trim(), 10);
      setRateLimit(Number.isFinite(rl) ? rl : 10);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const loginUrl = useMemo(() => {
    const origin = window.location.origin;
    return `${origin}${resolveAppUrl(enabled && code ? `/${code}` : '/')}`;
  }, [enabled, code]);

  /** 持久化单个配置项（存在则更新，否则新增） */
  const persist = async (name: string, value: string, dict: string, order: number) => {
    const it = items[name];
    if (it?.id) {
      await updateAidconfig({ id: it.id, configValue: value });
    } else {
      await addAidconfig({ category: CATEGORY, configName: name, configValue: value, configDict: dict, delFlag: '0', orderNum: order });
    }
  };

  const handleSave = async () => {
    if (enabled && (!code || code.length < 8)) {
      message.warning('Generate an access code (at least 8 chars) before enabling');
      return;
    }
    setSaving(true);
    try {
      await persist(KEY_ENABLED, enabled ? 'true' : 'false', 'Enable random login entry (true/false)', 1);
      await persist(KEY_CODE, code || '', 'Admin login access code (at least 8 letters and digits)', 2);
      await persist(KEY_RATE, String(rateLimit ?? 10), 'Attempts per IP per minute (<=0 = unlimited)', 3);
      message.success('Saved; login entry takes effect immediately (no restart)');
      await load();
    } finally {
      setSaving(false);
    }
  };

  const handleGenerate = () => {
    try {
      setCode(genCode());
      message.info('New access code generated; remember to click “Save”');
    } catch (error) {
      message.error(error instanceof Error ? error.message : 'Failed to generate access code');
    }
  };

  const handleCopy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      message.success('Copied');
    } catch {
      message.warning('Auto copy not supported here; select and copy manually');
    }
  };

  return (
    <div className="config-section">
      <Card
        bordered={false}
        className="page-card"
        title={<Space><SafetyCertificateOutlined className="config-section__icon" />Admin login entry security</Space>}
        extra={
          <Space>
            <Button icon={<ReloadOutlined />} loading={loading} onClick={load}>Refresh</Button>
            <Button type="primary" icon={<SaveOutlined />} loading={saving} onClick={handleSave}>Save</Button>
          </Space>
        }
      >
        <Alert
          type="info"
          showIcon
          style={{ marginBottom: 16 }}
          message="When on, the admin login page is only reachable via “site URL + access code”; visiting /login or the site root directly returns 404, improving security. Pages after login are unaffected."
        />

        <Form layout="horizontal" labelCol={{ flex: '150px' }} wrapperCol={{ flex: 'auto' }} labelAlign="right">
          <Form.Item label="Enable random entry">
            <Space>
              <Switch checked={enabled} onChange={setEnabled} checkedChildren="On" unCheckedChildren="Off" />
              {enabled
                ? <Tag color="green">On (login only via /access code)</Tag>
                : <Tag>Off (default entry /login)</Tag>}
            </Space>
          </Form.Item>

          <Form.Item label="Access code">
            <Space wrap>
              <Input
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/[^A-Za-z0-9]/g, '').slice(0, 32))}
                placeholder="Click to the right to generate a 12-char random code"
                style={{ width: 260, fontFamily: 'Consolas, Menlo, monospace', letterSpacing: 1 }}
                maxLength={32}
              />
              <Button icon={<SyncOutlined />} onClick={handleGenerate}>Generate random code</Button>
              {code && (
                <Tooltip title="Copy access code">
                  <Button icon={<CopyOutlined />} onClick={() => handleCopy(code)} />
                </Tooltip>
              )}
            </Space>
          </Form.Item>

          <Form.Item
            label="Attempts per IP per minute"
            extra="Shared by login and access code checks; 0 = unlimited. Default 10."
          >
            <InputNumber
              value={rateLimit}
              onChange={(v) => setRateLimit(Number(v ?? 0))}
              min={0}
              max={1000}
              style={{ width: 160 }}
              addonAfter="per minute"
            />
          </Form.Item>

          <Form.Item label="Login URL" style={{ marginBottom: 0 }}>
            <Space wrap>
              <Input
                readOnly
                value={loginUrl}
                style={{ width: 420, color: enabled && code ? '#16a34a' : undefined }}
              />
              <Tooltip title="Copy login URL">
                <Button icon={<CopyOutlined />} onClick={() => handleCopy(loginUrl)}>Copy link</Button>
              </Tooltip>
              <Tooltip title="Open in new tab">
                <Button icon={<ExportOutlined />} onClick={() => window.open(loginUrl, '_blank')} />
              </Tooltip>
            </Space>
          </Form.Item>
        </Form>

        {enabled && (
          <Alert
            type="warning"
            showIcon
            style={{ marginTop: 16 }}
            message="Keep the login URL above safe; if lost, look it up in the database aid_config(category=admin_entry, config_name=access_code), or regenerate and save here."
          />
        )}
      </Card>
    </div>
  );
}
