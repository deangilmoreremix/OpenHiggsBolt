import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Button, Input, Modal, Select, Space, Switch, Tag, Tooltip, Typography, message } from 'antd';
import {
  ApiOutlined, CloudSyncOutlined, ExclamationCircleOutlined, GlobalOutlined, SaveOutlined, ThunderboltOutlined
} from '@ant-design/icons';

import {
  applyOfficialApi, fetchOfficialApi, getOfficialGateway, getUpgradeStatus, saveOfficialGateway
} from '@/api/aidconfig/upgrade';
import type { Model, Provider } from './types';

const { Text, Paragraph } = Typography;
const DEFAULT_OFFICIAL_API_BASE_URL = 'https://api.aidstudio.com.cn';

interface Props {
  /** 全量模型列表（供例外模型选择） */
  models: Model[];
  /** 厂商列表（供例外厂商选择，并为例外模型分组） */
  providers: Provider[];
}

/**
 * 官方API统一网关卡片：一键替代全部厂商网关，支持例外厂商/例外模型仍走自有网关
 */
export default function OfficialGatewayCard({ models, providers }: Props) {
  const [enabled, setEnabled] = useState(false);
  const [baseUrl, setBaseUrl] = useState(DEFAULT_OFFICIAL_API_BASE_URL);
  const [apiKey, setApiKey] = useState('');
  const [apiKeyMasked, setApiKeyMasked] = useState<string | undefined>();
  const [hasApiKey, setHasApiKey] = useState(false);
  const [excludedIds, setExcludedIds] = useState<number[]>([]);
  const [excludedProviderIds, setExcludedProviderIds] = useState<number[]>([]);
  const [remoteChanged, setRemoteChanged] = useState(false);
  const [websiteUrl, setWebsiteUrl] = useState('');
  const [saving, setSaving] = useState(false);
  const [fetching, setFetching] = useState(false);

  const loadSetting = useCallback(async () => {
    const res = await getOfficialGateway();
    const data = res.data;
    setEnabled(!!data?.enabled);
    setBaseUrl(data?.baseUrl || DEFAULT_OFFICIAL_API_BASE_URL);
    setApiKeyMasked(data?.apiKeyMasked);
    setHasApiKey(!!data?.hasApiKey);
    setExcludedIds(data?.excludedModelIds || []);
    setExcludedProviderIds(data?.excludedProviderIds || []);
    setApiKey('');
  }, []);

  useEffect(() => {
    loadSetting().catch(() => undefined);
    // 读取缓存态升级状态：官方地址变化提醒角标 + 官方API官网跳转入口（不自动拉取远端）
    getUpgradeStatus()
      .then((res) => {
        setRemoteChanged(!!res.data?.officialApi?.changed);
        setWebsiteUrl(res.data?.officialApi?.websiteUrl || '');
      })
      .catch(() => setRemoteChanged(false));
  }, [loadSetting]);

  /** 例外厂商下拉：整个厂商例外后，其下全部模型均走自有网关 */
  const providerOptions = useMemo(
    () =>
      providers.map((p) => ({
        value: p.id,
        rawLabel: `${p.providerName || ''} ${p.providerCode || ''}`.toLowerCase(),
        label: (
          <span>
            <span style={{ fontWeight: 500 }}>{p.providerName || p.providerCode}</span>
            <span style={{ color: '#94a3b8', marginLeft: 8, fontSize: 12 }}>{p.providerCode}</span>
          </span>
        )
      })),
    [providers]
  );

  /** 例外模型下拉：按厂商分组，支持按名称/编码搜索 */
  const excludeOptions = useMemo(() => {
    const providerNameMap = new Map<number, string>();
    providers.forEach((p) => providerNameMap.set(p.id, p.providerName));
    const grouped = new Map<number, Model[]>();
    models.forEach((m) => {
      if (!m.id || !m.providerId) return;
      const list = grouped.get(m.providerId) || [];
      list.push(m);
      grouped.set(m.providerId, list);
    });
    return Array.from(grouped.entries()).map(([providerId, list]) => ({
      label: providerNameMap.get(providerId) || `Vendor ${providerId}`,
      options: list.map((m) => ({
        value: m.id as number,
        rawLabel: `${m.modelName || ''} ${m.modelCode || ''}`.toLowerCase(),
        label: (
          <span>
            <span style={{ fontWeight: 500 }}>{m.modelName || m.modelCode}</span>
            <span style={{ color: '#94a3b8', marginLeft: 8, fontSize: 12 }}>{m.modelCode}</span>
            {m.modelType && (
              <Tag bordered={false} color="purple" style={{ marginLeft: 6, fontSize: 11, lineHeight: '16px' }}>
                {m.modelType}
              </Tag>
            )}
          </span>
        )
      }))
    }));
  }, [models, providers]);

  /** 保存开关/地址/Key/例外模型/例外厂商；密钥留空表示不修改 */
  const handleSave = async (nextEnabled: boolean) => {
    if (nextEnabled && !baseUrl.trim()) {
      message.warning('Enter the official gateway URL first');
      return;
    }
    setSaving(true);
    try {
      await saveOfficialGateway({
        enabled: nextEnabled,
        baseUrl: baseUrl.trim(),
        apiKey: apiKey.trim() || undefined,
        excludedModelIds: excludedIds,
        excludedProviderIds
      });
      message.success('Official gateway configuration saved');
      setEnabled(nextEnabled);
      await loadSetting();
    } finally {
      setSaving(false);
    }
  };

  /** 开关切换需二次确认，说明全局影响与例外模型规则 */
  const handleToggle = (checked: boolean) => {
    Modal.confirm({
      title: checked ? 'Enable the official unified gateway?' : 'Disable the official unified gateway?',
      icon: <ExclamationCircleOutlined />,
      content: checked
        ? 'When enabled, calls for all vendor models go through the officially operated API gateway URL and key, with no per-vendor gateway setup; the protocol follows the original vendor. Items not yet supported by the official gateway can be added to “Exception vendors” or “Exception models” below, which keep using their own vendor gateway.'
        : 'When disabled, all models go back to their vendor-configured gateway URL and key.',
      okText: checked ? 'Enabled' : 'Close',
      cancelText: 'Cancel',
      onOk: () => handleSave(checked)
    });
  };

  /** 手动获取官方最新地址：仅变化时提醒应用 */
  const handleFetchRemote = async () => {
    setFetching(true);
    try {
      const res = await fetchOfficialApi();
      const data = res.data;
      // 官网地址随手动获取同步刷新
      if (data?.websiteUrl) {
        setWebsiteUrl(data.websiteUrl);
      }
      if (!data?.remoteBaseUrl) {
        message.info('The update manifest provides no official API URL');
        return;
      }
      if (!data.changed) {
        setRemoteChanged(false);
        message.success('Official API URL unchanged');
        return;
      }
      Modal.confirm({
        title: 'The official API URL has changed',
        icon: <ExclamationCircleOutlined />,
        content: (
          <div>
            <Paragraph><Text type="secondary">Current: </Text>{data.localBaseUrl || '(not configured)'}</Paragraph>
            <Paragraph><Text type="secondary">Latest: </Text><Text strong>{data.remoteBaseUrl}</Text></Paragraph>
          </div>
        ),
        okText: 'Apply latest URL',
        cancelText: 'Not now',
        onOk: async () => {
          await applyOfficialApi();
          setRemoteChanged(false);
          message.success('Official API URL updated');
          await loadSetting();
        }
      });
    } finally {
      setFetching(false);
    }
  };

  return (
    <div className="official-gateway-card">
      <div className="official-gateway-card__head">
        <div className="official-gateway-card__brand">
          <ThunderboltOutlined className="official-gateway-card__brand-icon" />
          <div>
            <div className="official-gateway-card__title">
              Official API unified gateway
              {enabled
                ? <Tag color="green" style={{ marginLeft: 8 }}>Enabled · all vendors use the official gateway</Tag>
                : <Tag style={{ marginLeft: 8 }}>Disabled · each vendor uses its own gateway</Tag>}
              {enabled && excludedProviderIds.length > 0 && (
                <Tag color="orange">{excludedProviderIds.length}  exception vendors use their own gateway</Tag>
              )}
              {enabled && excludedIds.length > 0 && (
                <Tag color="orange">{excludedIds.length}  exception models use their own gateway</Tag>
              )}
            </div>
            <div className="official-gateway-card__desc">
              Enter the officially operated API URL and key to replace all vendor gateways at once, without individual setup; the protocol follows the original vendor.
              {websiteUrl && (
                <a
                  className="official-gateway-card__site-link"
                  href={websiteUrl}
                  target="_blank"
                  rel="noreferrer"
                >
                  <GlobalOutlined /> Visit the official API website
                </a>
              )}
            </div>
          </div>
        </div>
        <Space>
          <Tooltip title="Gets the latest official API URL from the version update manifest; you are notified only when it changes">
            <Button icon={<CloudSyncOutlined />} loading={fetching} onClick={handleFetchRemote}>
              Fetch latest URL manually
              {remoteChanged && <Tag color="gold" style={{ marginLeft: 6 }}>Update available</Tag>}
            </Button>
          </Tooltip>
          <Switch
            checked={enabled}
            checkedChildren="Official gateway"
            unCheckedChildren="Vendor-owned"
            loading={saving}
            onChange={handleToggle}
          />
        </Space>
      </div>
      <div className="official-gateway-card__form">
        <Input
          addonBefore={<><ApiOutlined /> Official gateway URL</>}
          placeholder={DEFAULT_OFFICIAL_API_BASE_URL}
          value={baseUrl}
          onChange={(e) => setBaseUrl(e.target.value)}
          allowClear
        />
        <Input.Password
          addonBefore="Official API Key"
          placeholder={hasApiKey ? `Configured (${apiKeyMasked}); leave empty to keep` : 'Enter the official API Key'}
          value={apiKey}
          onChange={(e) => setApiKey(e.target.value)}
          autoComplete="new-password"
        />
        <Button type="primary" icon={<SaveOutlined />} loading={saving} onClick={() => handleSave(enabled)}>
          Save configuration
        </Button>
      </div>
      {enabled && (
        <div className="official-gateway-card__exclude">
          <div className="official-gateway-card__exclude-label">
            Exception vendors
            <Text type="secondary" style={{ fontWeight: 400, marginLeft: 8, fontSize: 12 }}>
              When a whole vendor is excluded, all its models keep using that vendor’s gateway and key; click “Save configuration” to apply
            </Text>
          </div>
          <Select
            mode="multiple"
            allowClear
            showSearch
            value={excludedProviderIds}
            onChange={(ids) => setExcludedProviderIds(ids as number[])}
            placeholder="Select vendors that keep using their own gateway (search by name/code)"
            style={{ width: '100%' }}
            options={providerOptions}
            optionFilterProp="rawLabel"
            filterOption={(input, option: any) => String(option?.rawLabel || '').includes(input.toLowerCase())}
            maxTagCount="responsive"
          />
          <div className="official-gateway-card__exclude-label" style={{ marginTop: 12 }}>
            Exception models
            <Text type="secondary" style={{ fontWeight: 400, marginLeft: 8, fontSize: 12 }}>
              Select models not yet supported by the official gateway; they keep using their vendor’s gateway and key; click “Save configuration” to apply
            </Text>
          </div>
          <Select
            mode="multiple"
            allowClear
            showSearch
            value={excludedIds}
            onChange={(ids) => setExcludedIds(ids as number[])}
            placeholder="Select models that keep using their own vendor gateway (search by name/code)"
            style={{ width: '100%' }}
            options={excludeOptions}
            optionFilterProp="rawLabel"
            filterOption={(input, option: any) => String(option?.rawLabel || '').includes(input.toLowerCase())}
            maxTagCount="responsive"
          />
        </div>
      )}
    </div>
  );
}
