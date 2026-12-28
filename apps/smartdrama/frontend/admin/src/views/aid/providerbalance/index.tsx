import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Alert, Button, Card, Col, Descriptions, Drawer, Empty, Form, Image, Input,
  InputNumber, Modal, Popconfirm, Row, Select, Space, Statistic, Switch, Table, Tabs, Tag,
  Typography, message
} from 'antd'
import {
  BellOutlined, ClockCircleOutlined, DeleteOutlined, EditOutlined,
  ExclamationCircleOutlined, HistoryOutlined, MailOutlined, MobileOutlined, PlusOutlined,
  ReloadOutlined, SafetyCertificateOutlined, SendOutlined, SettingOutlined, ThunderboltOutlined,
  WalletOutlined, WechatOutlined
} from '@ant-design/icons'
import PageHeader from '@/components/PageHeader'
import { resolveProviderLogo } from '@/utils/builtinImages'
import Auth from '@/components/Auth'
import { useAuth } from '@/hooks/useAuth'
import {
  acknowledgeBalanceIncident, addBalanceRecipient, addBalanceRule, BalanceOverview,
  BalanceProvider, BalanceRecipient, BalanceSettings, checkBalanceProvider,
  createWechatRecipientQr, deleteBalanceRecipient, deleteBalanceRule, getBalanceOverview,
  getWechatRecipientQrStatus, listBalanceDeliveries, listBalanceIncidents,
  listBalanceProviders, listBalanceRecipients, listBalanceRules, resumeOfficialBalance, saveBalanceProvider, saveBalanceSettings,
  setBalanceProviderNotifications, testBalanceRecipient, toggleBalanceRule, updateBalanceRecipient, updateBalanceRule
} from '@/api/aid/providerBalance'
import type { ProviderErrorRule } from '@/api/aid/errorrule'
import './style.less'

const { Text, Title } = Typography
const CHANNEL_META: Record<string, { label: string; icon: React.ReactNode; color: string }> = {
  EMAIL: { label: 'Email', icon: <MailOutlined />, color: '#165dff' },
  SMS: { label: 'SMS', icon: <MobileOutlined />, color: '#00b42a' },
  WECHAT: { label: 'WeChat Official Account', icon: <WechatOutlined />, color: '#07c160' }
}

function numberText(value?: number, unit?: string) {
  if (value === undefined || value === null) return 'Not queryable'
  return `${Number(value).toLocaleString(undefined, { maximumFractionDigits: 8 })}${unit ? ` ${unit === 'QUOTA' ? 'Billing quota' : unit}` : ''}`
}

const BALANCE_SOURCE_LABEL: Record<string, string> = {
  API: 'Official API',
  API_UNLIMITED: 'Official API · unlimited',
  SIMULATED: 'Estimated from usage',
  ERROR_RULE: 'Upstream rejection',
  FORECAST: 'Historical depletion forecast'
}

const DELIVERY_STATUS: Record<string, { label: string; color: string }> = {
  SUCCESS: { label: 'Channel accepted', color: 'success' },
  FAILED: { label: 'Send failed', color: 'error' },
  UNKNOWN: { label: 'Result to verify', color: 'warning' },
  SENDING: { label: 'Registered; result to be confirmed', color: 'processing' }
}

function statusTag(status?: string) {
  if (status === 'CRITICAL') return <Tag color="error">Critically low</Tag>
  if (status === 'WARNING') return <Tag color="warning">Balance warning</Tag>
  return status === 'NORMAL' ? <Tag color="success">Active</Tag> : <Tag>To be checked</Tag>
}

export default function ProviderBalancePage() {
  const { hasPermiOr } = useAuth()
  const canEdit = hasPermiOr(['aid:providerbalance:edit'])
  const [overview, setOverview] = useState<BalanceOverview>()
  const [providers, setProviders] = useState<BalanceProvider[]>([])
  const [recipients, setRecipients] = useState<BalanceRecipient[]>([])
  const [loading, setLoading] = useState(false)
  const [loadErrors, setLoadErrors] = useState<string[]>([])
  const [activeTab, setActiveTab] = useState('providers')
  const [notificationSaving, setNotificationSaving] = useState<number>()
  const [notificationProviderId, setNotificationProviderId] = useState<number>()
  const refreshRef = useRef<Promise<void> | null>(null)

  const refreshAll = useCallback((force = false) => {
    if (refreshRef.current) return refreshRef.current
    const run = Promise.allSettled([
      getBalanceOverview(force), listBalanceProviders(force), listBalanceRecipients(force)
    ]).then(([summary, providerList, recipientList]) => {
      const errors: string[] = []
      if (summary.status === 'fulfilled') setOverview(summary.value?.data)
      else errors.push('Monitoring overview')
      if (providerList.status === 'fulfilled') setProviders(providerList.value?.data || [])
      else errors.push('Provider list')
      if (recipientList.status === 'fulfilled') setRecipients(recipientList.value?.data || [])
      else errors.push('Reminder recipients')
      setLoadErrors(errors)
    }).finally(() => {
      refreshRef.current = null
      setLoading(false)
    })
    setLoading(true)
    refreshRef.current = run
    return run
  }, [])

  useEffect(() => { refreshAll() }, [refreshAll])

  const enabledProviders = useMemo(() => providers.filter((item) => item.enabled), [providers])
  const notificationProvider = providers.find((item) => item.providerId === notificationProviderId)
  const toggleNotifications = async (provider: BalanceProvider, enabled: boolean) => {
    setNotificationSaving(provider.providerId)
    try {
      await setBalanceProviderNotifications(provider.providerId, enabled)
      await listBalanceProviders(true).then(({ data }) => setProviders(data || []))
      message.success(enabled ? 'Provider notification on' : 'Balance monitoring for this provider paused')
    } finally {
      setNotificationSaving(undefined)
    }
  }
  const notificationSwitch = (provider: BalanceProvider) => (
    <Space size={6}>
      <BellOutlined aria-hidden="true" />
      {canEdit ? (
        <Switch size="small" aria-label={`${provider.providerName}Balance notifications`}
          checked={provider.notificationEnabled !== false} checkedChildren="On" unCheckedChildren="Off"
          loading={notificationSaving === provider.providerId} disabled={notificationSaving !== undefined}
          onChange={(enabled) => { void toggleNotifications(provider, enabled).catch(() => {}) }} />
      ) : <Text>{provider.notificationEnabled === false ? 'Off' : 'On'}</Text>}
    </Space>
  )

  return (
    <div className="provider-balance-page">
      <PageHeader
        title={<><WalletOutlined />Provider balance monitoring</>}
        desc="View official balance or estimate it from actual usage; manage provider balance alerts"
        extra={<Button icon={<ReloadOutlined />} loading={loading} onClick={() => refreshAll(true)}>Refresh status</Button>}
      />

      {loadErrors.length > 0 && (
        <Alert className="balance-master-alert" type="error" showIcon
          message={loadErrors.join(', ') + 'Load failed'} description="Refresh and retry; other data is still viewable." />
      )}

      {overview?.settings?.enabled === false && (
        <Alert
          className="balance-master-alert"
          type="info"
          showIcon
          message="Balance monitoring is currently off"
          description="Provider queries, error triggers, real-time alerts and daily balance reports do not run; existing configuration and theoretical cost ledger are kept."
        />
      )}

      <Row gutter={[14, 14]} className="balance-stats">
        <Col xs={12} lg={6}><Card bordered={false}><Statistic title="Monitored providers" value={overview?.monitoredCount ?? "—"} suffix={overview ? "/ " + overview.providerCount : undefined} prefix={<WalletOutlined />} /></Card></Col>
        <Col xs={12} lg={6}><Card bordered={false}><Statistic title="Balance risk" value={overview ? overview.warningCount + overview.criticalCount : "—"} prefix={<ExclamationCircleOutlined />} valueStyle={{ color: (overview?.criticalCount || 0) > 0 ? '#f53f3f' : '#ff7d00' }} /></Card></Col>
        <Col xs={12} lg={6}><Card bordered={false}><Statistic title="Unrecovered events" value={overview?.openIncidentCount ?? "—"} prefix={<BellOutlined />} /></Card></Col>
        <Col xs={12} lg={6}><Card bordered={false}><Statistic title="Active reminder recipients" value={overview?.recipientCount ?? "—"} prefix={<SafetyCertificateOutlined />} /></Card></Col>
      </Row>

      <Card bordered={false} className="balance-main-card">
        <Tabs
          activeKey={activeTab}
          onChange={setActiveTab}
          tabBarExtraContent={overview && <Auth permission="aid:providerbalance:edit"><GlobalSettingsButton overview={overview} onSaved={() => refreshAll(true)} /></Auth>}
          items={[
            {
              key: 'providers', label: <span><WalletOutlined />Provider monitoring</span>,
              children: <ProviderPanel providers={providers} loading={loading} moduleEnabled={!!overview?.settings?.enabled}
                notificationSwitch={notificationSwitch} onChanged={() => refreshAll(true)} />
            },
            {
              key: 'recipients', label: <span><BellOutlined />Recipients and channels</span>,
              children: <>
                <Card size="small" title="Provider notification" className="settings-section">
                  <Space wrap>
                    <Select<number> aria-label="Select provider to notify" placeholder="Select provider" showSearch optionFilterProp="label"
                      style={{ minWidth: 200 }} value={notificationProviderId} onChange={setNotificationProviderId}
                      options={providers.map((item) => ({ value: item.providerId, label: item.providerName }))} />
                    {notificationProvider && notificationSwitch(notificationProvider)}
                    <Text type="secondary">Turning off pauses balance checks, event records and notifications.</Text>
                  </Space>
                </Card>
                <RecipientPanel providers={enabledProviders} recipients={recipients} overview={overview} onChanged={() => refreshAll(true)} />
              </>
            },
            {
              key: 'incidents', label: <span><HistoryOutlined />Alerts and send records</span>,
              children: <IncidentPanel providers={providers} />
            },
            {
              key: 'rules', label: <span><ThunderboltOutlined />Balance error rules</span>,
              children: <BalanceRulePanel providers={providers} />
            }
          ]}
        />
      </Card>
    </div>
  )
}

function GlobalSettingsButton({ overview, onSaved }: { overview: BalanceOverview; onSaved: () => void }) {
  const [open, setOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [form] = Form.useForm<BalanceSettings>()
  const settings = overview.settings

  const show = () => {
    form.setFieldsValue(settings)
    setOpen(true)
  }
  const save = async () => {
    const values = await form.validateFields()
    setSaving(true)
    try {
      await saveBalanceSettings(values)
      message.success(values.enabled ? 'Balance monitoring enabled' : 'Configuration saved; balance monitoring stays off')
      setOpen(false)
      onSaved()
    } finally { setSaving(false) }
  }

  return (
    <>
      <Space>
        <Tag color={settings.enabled ? 'success' : 'default'}>{settings.enabled ? 'Monitoring running' : 'Monitoring off'}</Tag>
        <Button type="primary" icon={<SettingOutlined />} onClick={show}>Global settings</Button>
      </Space>
      <Modal title="Provider balance monitoring · Global settings" open={open} width={760} confirmLoading={saving} onOk={save} onCancel={() => setOpen(false)} okText="Save configuration">
        <Form form={form} layout="vertical" initialValues={settings}>
          <Alert type="warning" showIcon message="When the master switch is off, no balance queries, error matching, reminders or daily reports happen." className="form-alert" />
          <Row gutter={18}>
            <Col span={12}><Form.Item name="enabled" label="Module master switch" valuePropName="checked"><Switch checkedChildren="On" unCheckedChildren="Close" /></Form.Item></Col>
            <Col span={12}><Form.Item name="defaultRepeatIntervalMinutes" label="Default repeat reminder interval (min)" rules={[{ required: true }]}><InputNumber min={5} max={10080} style={{ width: '100%' }} /></Form.Item></Col>
            <Col span={12}><Form.Item name="failureRetryMinutes" label="Retry after all sends fail (min)" rules={[{ required: true }]}><InputNumber min={1} max={1440} style={{ width: '100%' }} /></Form.Item></Col>
            <Col span={12}><Form.Item name="snapshotRetentionDays" label="Balance snapshot retention (days)" rules={[{ required: true }]}><InputNumber min={7} max={3650} style={{ width: '100%' }} /></Form.Item></Col>
            <Col span={12}><Form.Item name="deliveryRetentionDays" label="Send record retention (days)" rules={[{ required: true }]}><InputNumber min={7} max={3650} style={{ width: '100%' }} /></Form.Item></Col>
          </Row>
          <Card size="small" title={<><MailOutlined /> Daily balance email</>} className="settings-section">
            <Row gutter={18}>
              <Col span={12}><Form.Item name="dailyReportEnabled" label="Send daily balance details" valuePropName="checked"><Switch disabled={!overview.channels.EMAIL.enabled} /></Form.Item></Col>
              <Col span={12}><Form.Item name="dailyReportTime" label="Daily send time" rules={[{ required: true }, { pattern: /^([01]\d|2[0-3]):[0-5]\d$/, message: 'Format must be HH:mm' }]}><Input placeholder="09:00" /></Form.Item></Col>
            </Row>
            {!overview.channels.EMAIL.enabled && <Text type="secondary">Email service is off; the daily balance report cannot be enabled.</Text>}
          </Card>
          <Card size="small" title={<><MobileOutlined /> SMS balance alerts</>} className="settings-section">
            <Form.Item name="smsTemplateId" label="Balance alert template ID / SMSBao content template" extra="For Alibaba/Tencent Cloud enter an approved template ID; for SMSBao enter full content with {provider}, {balance}, {status} placeholders.">
              <Input disabled={!overview.channels.SMS.enabled} placeholder="e.g. SMS_123456; for SMSBao: [SmartDrama] {provider} balance {balance}" />
            </Form.Item>
          </Card>
          <Card size="small" title={<><WechatOutlined /> WeChat template message</>} className="settings-section">
            <Row gutter={18}>
              <Col span={12}><Form.Item name="wechatTemplateId" label="Template ID"><Input disabled={!overview.channels.WECHAT.enabled} placeholder="Can be added later" /></Form.Item></Col>
              <Col span={12}><Form.Item name="wechatJumpUrl" label="Click-through URL"><Input disabled={!overview.channels.WECHAT.enabled} placeholder="https://... (optional)" /></Form.Item></Col>
              <Col span={6}><Form.Item name="wechatProviderField" label="Provider field"><Input /></Form.Item></Col>
              <Col span={6}><Form.Item name="wechatBalanceField" label="Balance field"><Input /></Form.Item></Col>
              <Col span={6}><Form.Item name="wechatStatusField" label="Status field"><Input /></Form.Item></Col>
              <Col span={6}><Form.Item name="wechatTimeField" label="Time field"><Input /></Form.Item></Col>
            </Row>
          </Card>
        </Form>
      </Modal>
    </>
  )
}

function ProviderPanel({ providers, loading, moduleEnabled, notificationSwitch, onChanged }: {
  providers: BalanceProvider[]
  loading: boolean
  moduleEnabled: boolean
  notificationSwitch: (provider: BalanceProvider) => React.ReactNode
  onChanged: () => void
}) {
  const [editing, setEditing] = useState<BalanceProvider>()
  const [checking, setChecking] = useState<number>()
  const [resuming, setResuming] = useState<number>()
  const [saving, setSaving] = useState(false)
  const [form] = Form.useForm()

  const openEditor = (row: BalanceProvider) => {
    form.resetFields()
    form.setFieldsValue(row)
    setEditing(row)
  }
  const save = async () => {
    const values = await form.validateFields()
    const payload = {
      ...values,
      enabled: values.enabled ? 1 : 0,
      errorRuleEnabled: values.errorRuleEnabled ? 1 : 0
    }
    setSaving(true)
    try {
      await saveBalanceProvider(editing!.providerId, payload)
      message.success('Provider monitoring configuration saved')
      setEditing(undefined)
      onChanged()
    } finally { setSaving(false) }
  }
  const check = async (row: BalanceProvider) => {
    setChecking(row.providerId)
    try {
      const result: any = await checkBalanceProvider(row.providerId)
      if (result?.data?.officialPaused) message.warning(`${row.providerName}’s official balance API failed 3 times in a row; queries paused`)
      else if (result?.data?.queryError) message.warning(`${row.providerName}: ${result.data.queryError}`)
      else if (result?.data?.usagePending) message.info(`${row.providerName} is backfilling usage; check later`)
      else if (!row.apiSupported && result?.data?.balance == null) message.info(`${row.providerName} has no current amount set yet`)
      else message.success(`${row.providerName} balance check complete`)
      onChanged()
    } finally { setChecking(undefined) }
  }

  const resume = async (row: BalanceProvider) => {
    setResuming(row.providerId)
    try {
      await resumeOfficialBalance(row.providerId)
      message.success('Official balance queries resumed')
      onChanged()
    } finally { setResuming(undefined) }
  }

  const columns: any[] = [
    {
      title: 'Provider', width: 220, fixed: 'left',
      render: (_: any, row: BalanceProvider) => <Space><Image width={30} height={30} preview={false} src={resolveProviderLogo(row.providerCode, row.logoUrl)} fallback="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==" /><div><div className="provider-name">{row.providerName}</div><Text type="secondary">{row.providerCode}</Text></div></Space>
    },
    { title: 'Monitor', width: 90, render: (_: any, row: BalanceProvider) => <Tag color={row.enabled ? 'blue' : 'default'}>{row.enabled ? 'Selected' : 'Not selected'}</Tag> },
    { title: 'Notification', width: 85, render: (_: unknown, row: BalanceProvider) => notificationSwitch(row) },
    { title: 'Current status', width: 145, render: (_: unknown, row: BalanceProvider) => {
      if (!row.enabled) return <Text type="secondary">Not included</Text>
      if (row.officialPaused) return <Tag color="error">Official API error</Tag>
      if (row.notificationEnabled === false) return <Tag>Monitoring paused</Tag>
      if (row.currentSource === 'API_UNLIMITED') return <Tag color="success">Unlimited</Tag>
      if (row.currentSource === 'ERROR_RULE') return <Tag color="error">Rejected for insufficient upstream balance</Tag>
      if (!row.apiSupported && !row.manualBalanceConfigured) return <Tag>Amount to be entered</Tag>
      if (row.currentBalance == null) {
        return <Space direction="vertical" size={0}>
          <Tag color={row.lastError ? 'warning' : 'default'}>{row.lastError ? 'Official query failed' : row.lastCheckTime ? 'Balance not obtained' : 'To be checked'}</Tag>
          {['WARNING', 'CRITICAL'].includes(row.currentStatus || '') && <Text type="secondary">Existing alert not resolved</Text>}
        </Space>
      }
      return statusTag(row.currentStatus)
    } },
    { title: 'Current balance', width: 220, render: (_: unknown, row: BalanceProvider) => {
      if (!row.enabled) return <Text type="secondary">—</Text>
      if (row.currentSource === 'API_UNLIMITED') return <strong>Unlimited</strong>
      if (row.currentBalance != null) {
        return <Space direction="vertical" size={0}>
          <strong>{numberText(row.currentBalance, row.currency)}</strong>
          {row.currency === 'RESOURCE_UNITS' && <Text type="secondary">Total resource pack balance</Text>}
        </Space>
      }
      if (row.officialPaused || (row.apiSupported && row.lastError && row.currentSource !== 'ERROR_RULE')) {
        return <Space direction="vertical" size={0}>
          <Tag color={row.officialPaused ? 'error' : 'warning'}>
            {row.officialPaused ? 'Queries paused' : `Query failed${row.officialFailureCount ? ` · ${row.officialFailureCount}/3` : ''}`}
          </Tag><Text type="secondary">{row.lastError}</Text>
        </Space>
      }
      return <Text type="secondary">{row.apiSupported ? row.lastCheckTime ? 'Balance not obtained' : 'Not queried yet'
        : row.manualBalanceConfigured ? 'To be checked' : 'Amount not set'}</Text>
    } },
    {
      title: 'Detection source', width: 190,
      render: (_: unknown, row: BalanceProvider) => <Space wrap size={4}>
        {row.apiSupported ? <Tag color="cyan">Official API</Tag> : <Tag color="purple">Estimated from usage</Tag>}
        {row.errorRuleEnabled && <Tag color="gold">Error rules</Tag>}
      </Space>
    },
    { title: 'Threshold (critical / warning)', width: 180, render: (_: unknown, row: BalanceProvider) =>
      row.enabled ? `${numberText(row.criticalThreshold)} / ${numberText(row.warningThreshold)}` : '—' },
    { title: 'Last check', width: 185, render: (_: unknown, row: BalanceProvider) =>
      <Space direction="vertical" size={0}><Text>{row.lastCheckTime || '—'}</Text>
        {row.lastSuccessTime && <Text type="secondary">Last obtained balance {row.lastSuccessTime}</Text>}
      </Space>
    },
    {
      title: 'Actions', width: 135, fixed: 'right',
      render: (_: any, row: BalanceProvider) => <Space size={2}>
        <Auth permission="aid:providerbalance:edit"><Button type="link" size="small" icon={<EditOutlined />} onClick={() => openEditor(row)}>Configure</Button></Auth>
        {row.officialPaused
          ? <Auth permission="aid:providerbalance:edit">
              <Popconfirm title="Resume official balance queries?" description="Check provider credentials and API configuration first." okText="Restore" onConfirm={() => resume(row)}>
                <Button type="link" size="small" loading={resuming === row.providerId}>Resume queries</Button>
              </Popconfirm>
            </Auth>
          : <Auth permission="aid:providerbalance:query">
              <Button type="link" size="small" disabled={!moduleEnabled || !row.enabled || row.notificationEnabled === false}
                loading={checking === row.providerId} onClick={() => check(row)}>Check</Button>
            </Auth>}
      </Space>
    }
  ]

  return (
    <>
      <div className="panel-intro"><div><Title level={5}>Select providers to monitor</Title><Text type="secondary">Unselected providers are not queried for balance, not matched against request errors, and not included in daily reports.</Text></div></div>
      <Table rowKey="providerId" dataSource={providers} columns={columns} loading={loading} scroll={{ x: 1450 }} pagination={false} />
      <Drawer title={editing ? `Configuration · ${editing.providerName}` : 'Provider configuration'} width={640} open={!!editing} onClose={() => setEditing(undefined)} extra={<Button type="primary" loading={saving} onClick={save}>Save</Button>}>
        <Form form={form} layout="vertical">
          {editing?.apiSupported && <Alert type="info" showIcon message="Uses the official balance API automatically"
            description={<Space direction="vertical" size={4}>
              {editing.apiBalancePath && <Text code>GET {editing.apiBalancePath}</Text>}
              <Text>{editing.apiBalanceNotice || 'Query official balance in the selected unit.'}</Text>
            </Space>} className="form-alert" />}
          {editing?.officialPaused && <Alert type="error" showIcon message="Official balance queries paused"
            description="3 consecutive query failures. After checking credentials and API settings, click “Resume queries” in the provider list." className="form-alert" />}
          {editing?.thresholdsNeedReview && <Alert type="warning" showIcon message="Reconfirm thresholds in the current balance unit"
            className="form-alert" />}
          <Row gutter={18}>
            <Col span={12}><Form.Item name="enabled" label="Monitor this provider" valuePropName="checked"><Switch /></Form.Item></Col>
            <Col span={12}><Form.Item name="errorRuleEnabled" label="Upstream insufficient-balance error alerts" valuePropName="checked"><Switch /></Form.Item></Col>
          </Row>
          {editing?.apiSupported ? (
            <Form.Item name="currency" label="Balance and threshold unit" rules={[{ required: true }]}>
              <Select options={(editing.apiBalanceUnit || editing.currency).toUpperCase().split('/').map(value => ({
                value,
                label: value === 'RESOURCE_UNITS' ? 'Resource pack count' : value === 'QUOTA' ? 'Billing quota' : value
              }))} />
            </Form.Item>
          ) : (
            <Card size="small" title="Balance" className="settings-section">
              <Form.Item name="manualBalanceAmount" label="Current amount"
                extra={editing?.manualBalanceConfigured
                  ? 'Empty keeps the current baseline. After topping up or checking, enter the new amount shown by the provider.'
                  : 'Enter the provider account’s current balance; the system estimates the remaining amount from actual usage recorded afterwards and upstream unit prices.'}>
                <InputNumber min={0} max={999999999999} precision={8} addonAfter="CNY"
                  placeholder={editing?.currentBalance != null ? numberText(editing.currentBalance) : 'Enter provider account balance'}
                  style={{ width: '100%' }} />
              </Form.Item>
            </Card>
          )}
          <Card size="small" title="Thresholds and suppression" className="settings-section">
            <Row gutter={18}>
              <Col span={8}><Form.Item name="criticalThreshold" label="Critical threshold" rules={[{ required: true }]}><InputNumber min={0} precision={8} style={{ width: '100%' }} /></Form.Item></Col>
              <Col span={8}><Form.Item name="warningThreshold" label="Warning threshold" rules={[{ required: true }]}><InputNumber min={0} precision={8} style={{ width: '100%' }} /></Form.Item></Col>
              <Col span={8}><Form.Item name="recoveryThreshold" label="Recovery threshold" rules={[{ required: true }]}><InputNumber min={0} precision={8} style={{ width: '100%' }} /></Form.Item></Col>
              <Col span={8}><Form.Item name="confirmCount" label="Consecutive hits"><InputNumber min={1} max={10} style={{ width: '100%' }} /></Form.Item></Col>
              <Col span={8}><Form.Item name="queryIntervalMinutes" label="Query interval (min)"><InputNumber min={1} max={1440} style={{ width: '100%' }} /></Form.Item></Col>
              <Col span={8}><Form.Item name="repeatIntervalMinutes" label="Repeat reminder (min)"><InputNumber min={5} max={10080} style={{ width: '100%' }} /></Form.Item></Col>
            </Row>
          </Card>
        </Form>
      </Drawer>
    </>
  )
}

function RecipientPanel({ providers, recipients, overview, onChanged }: { providers: BalanceProvider[]; recipients: BalanceRecipient[]; overview?: BalanceOverview; onChanged: () => void }) {
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<BalanceRecipient>()
  const [qr, setQr] = useState<{ sceneStr: string; qrCodeUrl: string; expireSeconds: number }>()
  const [qrOpen, setQrOpen] = useState(false)
  const [qrBusy, setQrBusy] = useState(false)
  const [saving, setSaving] = useState(false)
  const [testing, setTesting] = useState<number>()
  const [form] = Form.useForm()
  const [qrForm] = Form.useForm()
  const channels = overview?.channels

  useEffect(() => {
    if (!qrOpen || !qr?.sceneStr) return
    let stopped = false
    const poll = async () => {
      try {
        const res: any = await getWechatRecipientQrStatus(qr.sceneStr)
        const status = res?.data?.status
        if (!stopped && typeof res?.data?.expireSeconds === 'number') {
          setQr((current) => current ? { ...current, expireSeconds: res.data.expireSeconds } : current)
        }
        if (!stopped && status === 'SUCCESS') {
          message.success('WeChat recipient added')
          setQrOpen(false)
          setQr(undefined)
          onChanged()
        } else if (!stopped && (status === 'FAIL' || status === 'EXPIRED')) {
          message.warning(res?.data?.message || 'QR code expired. Generate again')
          setQr(undefined)
        }
      } catch { /* 轮询失败等待下一次，不重复弹窗 */ }
    }
    poll()
    const timer = window.setInterval(poll, 2000)
    return () => { stopped = true; window.clearInterval(timer) }
  }, [qrOpen, qr?.sceneStr, onChanged])

  const providerOptions = providers.map((p) => ({ value: p.providerId, label: p.providerName }))
  const openAdd = () => { setEditing(undefined); form.resetFields(); form.setFieldsValue({ enabled: true, dailyReportEnabled: false }); setOpen(true) }
  const openEdit = (row: BalanceRecipient) => {
    setEditing(row)
    form.setFieldsValue({ ...row, targetValue: '' })
    setOpen(true)
  }
  const save = async () => {
    const values = await form.validateFields()
    const payload = { ...values, id: editing?.id, enabled: values.enabled ? 1 : 0, dailyReportEnabled: values.dailyReportEnabled ? 1 : 0 }
    setSaving(true)
    try {
      if (editing) await updateBalanceRecipient(payload); else await addBalanceRecipient(payload)
      message.success('Recipient saved')
      setOpen(false)
      onChanged()
    } finally { setSaving(false) }
  }
  const createQr = async () => {
    const values = await qrForm.validateFields()
    setQrBusy(true)
    try {
      const res: any = await createWechatRecipientQr(values)
      setQr(res?.data)
    } finally { setQrBusy(false) }
  }

  const columns: any[] = [
    { title: 'Reminder recipients', dataIndex: 'recipientName', width: 160, render: (v: string, row: BalanceRecipient) => <div><strong>{v}</strong>{row.wechatNickname && <div><Text type="secondary">WeChat nickname: {row.wechatNickname}</Text></div>}</div> },
    { title: 'Channel', dataIndex: 'channel', width: 130, render: (v: string) => <Tag color={CHANNEL_META[v]?.color} icon={CHANNEL_META[v]?.icon}>{CHANNEL_META[v]?.label || v}</Tag> },
    { title: 'Receiving address', dataIndex: 'displayValue', width: 210 },
    { title: 'Provider', dataIndex: 'providerIds', render: (ids: number[]) => <Space wrap>{ids.map((id) => <Tag key={id}>{providers.find((p) => p.providerId === id)?.providerName || `#${id}`}</Tag>)}</Space> },
    { title: 'Daily balance report', width: 100, render: (_: any, row: BalanceRecipient) => row.channel === 'EMAIL' ? <Tag color={row.dailyReportEnabled ? 'blue' : 'default'}>{row.dailyReportEnabled ? 'Receive' : 'Do not receive'}</Tag> : '-' },
    { title: 'Status', width: 90, render: (_: any, row: BalanceRecipient) => <Tag color={row.enabled ? 'success' : 'default'}>{row.enabled ? 'Active' : 'Disabled'}</Tag> },
    {
      title: 'Actions', width: 180, fixed: 'right', render: (_: any, row: BalanceRecipient) => <Space size={2}>
        {row.channel !== 'WECHAT' && <Auth permission="aid:providerbalance:edit"><Button size="small" type="link" icon={<EditOutlined />} onClick={() => openEdit(row)}>Edit</Button></Auth>}
        <Auth permission="aid:providerbalance:test"><Button size="small" type="link" icon={<SendOutlined />} loading={testing === row.id} disabled={testing != null && testing !== row.id} onClick={async () => {
          setTesting(row.id)
          try { await testBalanceRecipient(row.id); message.success('Test message sent') } finally { setTesting(undefined) }
        }}>Test</Button></Auth>
        <Auth permission="aid:providerbalance:edit"><Popconfirm title="Delete this recipient?" onConfirm={async () => { await deleteBalanceRecipient(row.id); message.success('Deleted'); onChanged() }}><Button size="small" type="link" danger icon={<DeleteOutlined />} /></Popconfirm></Auth>
      </Space>
    }
  ]

  return (
    <>
      <div className="channel-grid">
        {Object.entries(CHANNEL_META).map(([key, meta]) => {
          const cap = channels?.[key as 'EMAIL' | 'SMS' | 'WECHAT']
          return <div className={`channel-card ${cap?.enabled && cap.templateReady ? 'is-ready' : 'is-disabled'}`} key={key}><span className="channel-icon" style={{ color: meta.color }}>{meta.icon}</span><div><strong>{meta.label}</strong><div><Text type={cap?.enabled && cap.templateReady ? 'success' : 'secondary'}>{cap?.enabled ? (cap.templateReady ? 'Channel and template ready' : 'Channel on, template to be configured') : cap?.disabledReason || 'Off'}</Text></div></div></div>
        })}
      </div>
      <div className="panel-intro">
        <div><Title level={5}>Recipients are configured per channel</Title><Text type="secondary">A provider can have several recipients; combined channels send one by one and a single failure does not affect others.</Text></div>
        <Auth permission="aid:providerbalance:edit"><Space><Button icon={<WechatOutlined />} disabled={!channels?.WECHAT.enabled || providers.length === 0} onClick={() => { setQrOpen(true); setQr(undefined); qrForm.resetFields() }}>Add by WeChat scan</Button><Button type="primary" icon={<PlusOutlined />} disabled={providers.length === 0 || (!channels?.EMAIL.enabled && !channels?.SMS.enabled)} onClick={openAdd}>Add email/phone</Button></Space></Auth>
      </div>
      <Table rowKey="id" dataSource={recipients} columns={columns} scroll={{ x: 1150 }} pagination={false} locale={{ emptyText: <Empty description="No recipients yet" /> }} />
      <Modal title={editing ? 'Edit recipient' : 'Add recipient'} open={open} confirmLoading={saving} onCancel={() => setOpen(false)} onOk={save}>
        <Form form={form} layout="vertical">
          <Form.Item name="recipientName" label="Recipient name" rules={[{ required: true }]}><Input maxLength={64} /></Form.Item>
          <Form.Item name="channel" label="Notification method" rules={[{ required: true }]}><Select disabled={!!editing} options={[
            { value: 'EMAIL', label: 'Email', disabled: !channels?.EMAIL.enabled },
            { value: 'SMS', label: 'SMS', disabled: !channels?.SMS.enabled }
          ]} /></Form.Item>
          <Form.Item noStyle shouldUpdate={(a, b) => a.channel !== b.channel}>{({ getFieldValue }) => <Form.Item name="targetValue" label={getFieldValue('channel') === 'SMS' ? 'Phone number' : 'Email address'} extra={editing ? 'Empty keeps the original receiving address' : undefined} rules={editing ? [] : [{ required: true }]}><Input /></Form.Item>}</Form.Item>
          <Form.Item name="providerIds" label="Which providers’ alerts to receive" rules={[{ required: true, type: 'array', min: 1 }]}><Select mode="multiple" options={providerOptions} /></Form.Item>
          <Row gutter={18}><Col span={12}><Form.Item name="enabled" label="Enabled" valuePropName="checked"><Switch /></Form.Item></Col><Col span={12}><Form.Item noStyle shouldUpdate={(a, b) => a.channel !== b.channel}>{({ getFieldValue }) => getFieldValue('channel') === 'EMAIL' && <Form.Item name="dailyReportEnabled" label="Receive daily balance details" valuePropName="checked"><Switch /></Form.Item>}</Form.Item></Col></Row>
        </Form>
      </Modal>
      <Modal title="Add recipient by WeChat scan" open={qrOpen} footer={null} onCancel={() => { setQrOpen(false); setQr(undefined) }}>
        {!qr ? <Form form={qrForm} layout="vertical"><Alert type="info" showIcon message="The QR code is valid for 5 minutes. Scanning only adds an admin recipient; it does not create or bind a front-end user account." className="form-alert" /><Form.Item name="recipientName" label="Recipient name"><Input placeholder="e.g. finance on duty" /></Form.Item><Form.Item name="providerIds" label="Which providers’ alerts to receive" rules={[{ required: true, type: 'array', min: 1 }]}><Select mode="multiple" options={providerOptions} /></Form.Item><Button block type="primary" loading={qrBusy} onClick={createQr}>Generate QR code</Button></Form>
          : <div className="wechat-qr"><Image width={240} preview={false} src={qr.qrCodeUrl} /><Title level={5}>Scan with WeChat</Title><Text type="secondary"><ClockCircleOutlined /> QR code expires in about  {qr.expireSeconds}  s; this page finishes automatically after scanning.</Text></div>}
      </Modal>
    </>
  )
}

function IncidentPanel({ providers }: { providers: BalanceProvider[] }) {
  const [incidents, setIncidents] = useState<any[]>([])
  const [deliveries, setDeliveries] = useState<any[]>([])
  const [loading, setLoading] = useState(false)
  const [subTab, setSubTab] = useState('incidents')
  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [i, d]: any[] = await Promise.all([
        listBalanceIncidents({ pageNum: 1, pageSize: 100 }),
        listBalanceDeliveries({ pageNum: 1, pageSize: 100 })
      ])
      setIncidents(i?.data?.items || [])
      setDeliveries(d?.data?.items || [])
    } finally { setLoading(false) }
  }, [])
  useEffect(() => { load() }, [load])
  const providerName = (id: number) => providers.find((p) => p.providerId === id)?.providerName || `#${id}`
  return <Tabs activeKey={subTab} onChange={setSubTab} tabBarExtraContent={<Button icon={<ReloadOutlined />} onClick={load}>Refresh</Button>} items={[
    { key: 'incidents', label: 'Alert events', children: <Table rowKey="id" loading={loading} dataSource={incidents} pagination={false} columns={[
      { title: 'Provider', dataIndex: 'providerId', render: providerName },
      { title: 'Level', dataIndex: 'severity', render: (v: string) => statusTag(v) },
      { title: 'Trigger source', dataIndex: 'triggerSource', render: (v: string) => BALANCE_SOURCE_LABEL[v] || '—' },
      { title: 'Sampled balance / threshold', render: (_: unknown, row: any) =>
        numberText(row.balance, row.currency) + ' / ' + (row.thresholdAmount == null ? '—' : numberText(row.thresholdAmount, row.currency))
      },
      { title: 'Reason', dataIndex: 'reason', ellipsis: true },
      { title: 'Status', dataIndex: 'status', render: (v: string) => <Tag color={v === 'RESOLVED' ? 'success' : v === 'ACKED' ? 'processing' : 'error'}>{v}</Tag> },
      { title: 'First occurrence', dataIndex: 'openedAt', width: 170 },
      { title: 'Next reminder', dataIndex: 'nextNotifyAt', width: 170, render: (v: string) => v || '-' },
      { title: 'Actions', width: 120, render: (_: any, row: any) => row.status !== 'RESOLVED' && <Auth permission="aid:providerbalance:edit"><Button type="link" size="small" onClick={() => Modal.confirm({ title: 'Acknowledge and silence', content: 'Silenced for 60 minutes after acknowledging; the event still closes automatically once the balance recovers.', onOk: async () => { await acknowledgeBalanceIncident(row.id, 60); message.success('Acknowledged and silenced for 60 minutes'); load() } })}>Ack/silence</Button></Auth> }
    ] as any} /> },
    { key: 'deliveries', label: 'Send records', children: <Table rowKey="id" loading={loading} dataSource={deliveries} pagination={false} columns={[
      { title: 'Provider', dataIndex: 'providerId', render: (v: number) => v ? providerName(v) : 'Daily balance report/test' },
      { title: 'Type', dataIndex: 'deliveryType', render: (value: string) => value === 'API_OUTAGE' ? 'Official balance API error' : value },
      { title: 'Channel', dataIndex: 'channel', render: (v: string) => <Tag>{CHANNEL_META[v]?.label || v}</Tag> },
      { title: 'Recipient ID', dataIndex: 'recipientId' },
      { title: 'Result', dataIndex: 'status', render: (v: string) => <Tag color={DELIVERY_STATUS[v]?.color}>{DELIVERY_STATUS[v]?.label || v}</Tag> },
      { title: 'Failure reason', dataIndex: 'errorMessage', ellipsis: true },
      { title: 'Sent at', dataIndex: 'attemptedAt', width: 170 }
    ] as any} /> }
  ]} />
}

function BalanceRulePanel({ providers }: { providers: BalanceProvider[] }) {
  const [rules, setRules] = useState<ProviderErrorRule[]>([])
  const [loading, setLoading] = useState(false)
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<ProviderErrorRule>()
  const [saving, setSaving] = useState(false)
  const [toggling, setToggling] = useState<number>()
  const [form] = Form.useForm()
  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res: any = await listBalanceRules({ pageNum: 1, pageSize: 200 })
      setRules(res?.data?.items || [])
    } finally { setLoading(false) }
  }, [])
  useEffect(() => { load() }, [load])
  const edit = (row?: ProviderErrorRule) => {
    setEditing(row)
    form.setFieldsValue(row || { matchType: 'KEYWORD', priority: 20, enabled: 1, caseSensitive: 0 })
    setOpen(true)
  }
  const save = async () => {
    const values = await form.validateFields()
    const payload: ProviderErrorRule = { ...editing, ...values, errorCode: 'PROVIDER_BALANCE_INSUFFICIENT', isBuiltin: editing?.isBuiltin || 0 }
    setSaving(true)
    try {
      if (editing?.id) await updateBalanceRule(payload); else await addBalanceRule(payload)
      message.success('Insufficient balance rule saved')
      setOpen(false)
      load()
    } finally { setSaving(false) }
  }
  return <>
    <Alert type="info" showIcon message="Only explicit insufficient balance errors mapped to PROVIDER_BALANCE_INSUFFICIENT trigger alerts. Rate limits, concurrency quota and generic quota errors are not misreported." className="form-alert" />
    <div className="panel-intro"><div><Title level={5}>Provider insufficient balance error matching</Title><Text type="secondary">Error codes and texts of different providers can be maintained independently here.</Text></div><Auth permission="aid:providerbalance:edit"><Button type="primary" icon={<PlusOutlined />} onClick={() => edit()}>New balance rule</Button></Auth></div>
    <Table rowKey="id" loading={loading} dataSource={rules} pagination={false} columns={[
      { title: 'Rule name', dataIndex: 'ruleName' },
      { title: 'Provider', dataIndex: 'providerCode', render: (v: string) => providers.find((p) => p.providerCode === v)?.providerName || v || 'Global' },
      { title: 'Match method', dataIndex: 'matchType', width: 130 },
      { title: 'Match content', dataIndex: 'matchPattern', ellipsis: true },
      { title: 'Priority', dataIndex: 'priority', width: 90 },
      { title: 'Enabled', dataIndex: 'enabled', width: 80, render: (v: number, row: ProviderErrorRule) => <Auth permission="aid:providerbalance:edit"><Switch size="small" checked={v === 1} loading={toggling === row.id} disabled={toggling != null && toggling !== row.id} onChange={async (checked) => { setToggling(row.id); try { await toggleBalanceRule(row.id!, checked ? 1 : 0); load() } finally { setToggling(undefined) } }} /></Auth> },
      { title: 'Actions', width: 140, render: (_: any, row: ProviderErrorRule) => <Auth permission="aid:providerbalance:edit"><Space><Button type="link" size="small" onClick={() => edit(row)}>Edit</Button><Popconfirm title="Confirm delete?" disabled={row.isBuiltin === 1} onConfirm={async () => { await deleteBalanceRule(row.id!); load() }}><Button type="link" size="small" danger disabled={row.isBuiltin === 1}>Delete</Button></Popconfirm></Space></Auth> }
    ] as any} />
    <Modal title={editing?.id ? 'Edit insufficient balance rule' : 'New insufficient balance rule'} open={open} confirmLoading={saving} onCancel={() => setOpen(false)} onOk={save}>
      <Form form={form} layout="vertical">
        <Form.Item name="ruleName" label="Rule name" rules={[{ required: true }]}><Input /></Form.Item>
        <Form.Item name="providerCode" label="Provider" rules={[{ required: true }]}><Select showSearch options={providers.map((p) => ({ value: p.providerCode, label: `${p.providerName} (${p.providerCode})` }))} /></Form.Item>
        <Row gutter={18}><Col span={10}><Form.Item name="matchType" label="Match method" rules={[{ required: true }]}><Select options={['HTTP_STATUS', 'CODE', 'KEYWORD', 'REGEX', 'JSON_PATH'].map((v) => ({ value: v, label: v }))} /></Form.Item></Col><Col span={14}><Form.Item name="matchPattern" label="Match content" rules={[{ required: true }]}><Input placeholder="Separate multiple keywords with commas" /></Form.Item></Col></Row>
        <Form.Item noStyle shouldUpdate={(a, b) => a.matchType !== b.matchType}>{({ getFieldValue }) => getFieldValue('matchType') === 'JSON_PATH' && <Form.Item name="matchField" label="JSON path" rules={[{ required: true }]}><Input placeholder="$.error.code" /></Form.Item>}</Form.Item>
        <Row gutter={18}><Col span={12}><Form.Item name="priority" label="Priority"><InputNumber min={1} max={9999} style={{ width: '100%' }} /></Form.Item></Col><Col span={12}><Form.Item name="enabled" label="Enabled"><Select options={[{ value: 1, label: 'Enabled' }, { value: 0, label: 'Disabled' }]} /></Form.Item></Col></Row>
        <Form.Item name="remark" label="Remarks"><Input.TextArea maxLength={500} showCount /></Form.Item>
      </Form>
    </Modal>
  </>
}
