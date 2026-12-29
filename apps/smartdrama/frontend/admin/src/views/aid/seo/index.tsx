import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Alert, Badge, Button, Card, Checkbox, Col, Descriptions, Drawer, Empty, Form, Input,
  InputNumber, List, Modal, Popconfirm, Row, Select, Space, Statistic, Switch, Table,
  Tabs, Tag, Tooltip, Typography, message
} from 'antd'
import {
  ApiOutlined, CheckCircleOutlined, ClockCircleOutlined, CloudUploadOutlined, CopyOutlined,
  DeleteOutlined, DownloadOutlined, EditOutlined, ExclamationCircleOutlined, ExportOutlined,
  FileSearchOutlined, FileTextOutlined, GlobalOutlined, HistoryOutlined, LinkOutlined,
  PlusOutlined, ReloadOutlined, RobotOutlined, SafetyCertificateOutlined, SaveOutlined,
  SearchOutlined, SettingOutlined, SyncOutlined
} from '@ant-design/icons'
import PageHeader from '@/components/PageHeader'
import Auth from '@/components/Auth'
import {
  addSeoPage, archiveSeoPage, confirmManualSeoPages, getSeoOverview, getSeoSettings,
  listSeoLogs, listSeoPages, saveSeoSettings, scanSeoPages, SeoLog, SeoOverview, SeoPage,
  SeoPageQuery, SeoPageSave, SeoSettings, SeoSettingsSave, submitSeoPages, updateSeoPage
} from '@/api/aid/seo'
import './style.less'

const { Link, Paragraph, Text, Title } = Typography
const BAIDU_MANUAL_URL = 'https://ziyuan.baidu.com/linksubmit/url'
const BAIDU_SITEMAP_URL = 'https://ziyuan.baidu.com/linksubmit/index'

const STATUS_META: Record<string, { label: string; color: string }> = {
  PENDING: { label: 'To submit', color: 'processing' },
  PROCESSING: { label: 'Submitting', color: 'processing' },
  ACCEPTED: { label: 'Accepted by API', color: 'success' },
  RETRY: { label: 'Waiting to retry', color: 'warning' },
  INVALID: { label: 'Invalid link', color: 'error' },
  BLOCKED: { label: 'Blocked by configuration', color: 'error' }
}

function resultData<T>(response: any, fallback: T): T {
  return response?.data ?? fallback
}

function statusTag(status?: string) {
  if (!status) return <Tag>Not submitted</Tag>
  const meta = STATUS_META[status] || { label: status, color: 'default' }
  return <Tag color={meta.color}>{meta.label}</Tag>
}

async function copyText(value?: string, success = 'Copied') {
  if (!value) return
  if (navigator.clipboard && window.isSecureContext) {
    await navigator.clipboard.writeText(value)
  } else {
    const input = document.createElement('textarea')
    input.value = value
    input.style.position = 'fixed'
    input.style.opacity = '0'
    document.body.appendChild(input)
    input.select()
    document.execCommand('copy')
    input.remove()
  }
  message.success(success)
}

function openExternal(url?: string) {
  if (url) window.open(url, '_blank', 'noopener,noreferrer')
}

function downloadUrls(urls: string[]) {
  const blob = new Blob([`${urls.join('\n')}\n`], { type: 'text/plain;charset=utf-8' })
  const href = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = href
  anchor.download = 'urls.txt'
  anchor.click()
  URL.revokeObjectURL(href)
}

export default function SeoManagementPage() {
  const [overview, setOverview] = useState<SeoOverview>()
  const [settings, setSettings] = useState<SeoSettings>()
  const [rows, setRows] = useState<SeoPage[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(false)
  const [selected, setSelected] = useState<number[]>([])
  const [query, setQuery] = useState<SeoPageQuery>({ pageNum: 1, pageSize: 20 })
  const [editor, setEditor] = useState<SeoPage | 'new'>()
  const [logPage, setLogPage] = useState<SeoPage>()
  const refreshRef = useRef<Promise<void> | null>(null)

  const refresh = useCallback((force = false) => {
    if (refreshRef.current) return refreshRef.current
    setLoading(true)
    const run = Promise.all([
      getSeoOverview(force), getSeoSettings(force), listSeoPages(query, force)
    ]).then(([overviewResponse, settingsResponse, pageResponse]: any[]) => {
      setOverview(resultData(overviewResponse, undefined))
      setSettings(resultData(settingsResponse, undefined))
      const page = resultData(pageResponse, { total: 0, items: [] })
      setRows(page.items || [])
      setTotal(page.total || 0)
    }).finally(() => {
      refreshRef.current = null
      setLoading(false)
    })
    refreshRef.current = run
    return run
  }, [query])

  useEffect(() => { refresh() }, [refresh])

  const runScan = async () => {
    setLoading(true)
    try {
      const response: any = await scanSeoPages()
      message.success(`Scan complete, found ${resultData(response, 0)} pages`)
      await refresh(true)
    } finally { setLoading(false) }
  }

  const submit = async (ids: number[] = selected) => {
    setLoading(true)
    try {
      const response: any = await submitSeoPages(ids)
      const result = resultData(response, undefined as any)
      if (result) {
        message.success(result.message || `Processed ${result.selected || 0} links`)
      }
      setSelected([])
      await refresh(true)
    } finally { setLoading(false) }
  }

  const columns: any[] = [
    {
      title: 'Pages and full links', dataIndex: 'pageTitle', width: 430, fixed: 'left',
      render: (_: string, row: SeoPage) => (
        <div className="seo-page-cell">
          <Space size={6} wrap>
            <Text strong>{row.pageTitle}</Text>
            <Tag>{row.sourceType}</Tag>
            {!row.indexable && <Tag color="default">Noindex</Tag>}
          </Space>
          <div className="seo-full-url">
            <Tooltip title={row.canonicalUrl}><Link ellipsis onClick={() => openExternal(row.canonicalUrl)}>{row.canonicalUrl}</Link></Tooltip>
            <Tooltip title="Copy full link"><Button type="text" size="small" icon={<CopyOutlined />} onClick={() => copyText(row.canonicalUrl, 'Full link copied')} /></Tooltip>
          </div>
        </div>
      )
    },
    {
      title: 'Page keywords', dataIndex: 'metaKeywords', width: 250,
      render: (value?: string) => value ? <div className="keyword-wrap">{value.split(',').slice(0, 5).map((item) => <Tag key={item}>{item}</Tag>)}</div> : <Text type="secondary">Auto generated</Text>
    },
    {
      title: 'Baidu API', dataIndex: 'apiStatus', width: 125,
      render: (value: string | undefined, row: SeoPage) => <Tooltip title={row.lastErrorMessage}>{statusTag(value)}</Tooltip>
    },
    {
      title: 'Last processed', dataIndex: 'lastAttemptTime', width: 170,
      render: (value?: string) => value || <Text type="secondary">—</Text>
    },
    {
      title: 'Actions', width: 180, fixed: 'right',
      render: (_: unknown, row: SeoPage) => (
        <Space size={2}>
          <Auth permission="aid:seo:edit"><Button type="link" icon={<EditOutlined />} onClick={() => setEditor(row)}>Edit</Button></Auth>
          <Auth permission="aid:seo:query"><Button type="link" icon={<HistoryOutlined />} onClick={() => setLogPage(row)}>Records</Button></Auth>
          <Auth permission="aid:seo:edit">
            <Popconfirm title="Disable this page?" description="Once disabled it no longer enters the Sitemap or submission queue." onConfirm={async () => { await archiveSeoPage(row.id); message.success('Page disabled'); refresh(true) }}>
              <Button type="link" danger icon={<DeleteOutlined />}>Disabled</Button>
            </Popconfirm>
          </Auth>
        </Space>
      )
    }
  ]

  const selectedRows = useMemo(() => rows.filter((row) => selected.includes(row.id)), [rows, selected])

  return (
    <div className="seo-management-page">
      <PageHeader
        title={<><SearchOutlined />SEO Management Center</>}
        desc="Manage discoverable pages, crawl rules, sitemap and submission records in one place"
        extra={<Space wrap>
          <Button icon={<ReloadOutlined />} loading={loading} onClick={() => refresh(true)}>Refresh</Button>
          <Auth permission="aid:seo:edit"><Button icon={<SyncOutlined />} loading={loading} onClick={runScan}>Scan now</Button></Auth>
          <Auth permission="aid:seo:submit"><Button type="primary" icon={<CloudUploadOutlined />} loading={loading} onClick={() => submit([])}>Submit pending queue</Button></Auth>
        </Space>}
      />

      {!settings?.siteUrl && (
        <Alert className="seo-alert" type="warning" showIcon message="Complete basic site configuration first" description="After configuring the public site URL, the system generates canonical links, robots.txt, sitemap.xml and the Baidu submission queue." />
      )}

      <Row gutter={[14, 14]} className="seo-stats">
        <Col xs={12} xl={4}><Card bordered={false}><Statistic title="Total pages" value={overview?.totalPages || 0} prefix={<FileTextOutlined />} /></Card></Col>
        <Col xs={12} xl={5}><Card bordered={false}><Statistic title="Indexable" value={overview?.indexablePages || 0} prefix={<GlobalOutlined />} /></Card></Col>
        <Col xs={12} xl={5}><Card bordered={false}><Statistic title="To submit" value={overview?.pendingPages || 0} prefix={<ClockCircleOutlined />} valueStyle={{ color: '#1677ff' }} /></Card></Col>
        <Col xs={12} xl={5}><Card bordered={false}><Statistic title="Accepted by API" value={overview?.acceptedPages || 0} prefix={<CheckCircleOutlined />} valueStyle={{ color: '#389e0d' }} /></Card></Col>
        <Col xs={24} xl={5}><Card bordered={false}><Statistic title="Pending issues" value={overview?.retryPages || 0} prefix={<ExclamationCircleOutlined />} valueStyle={{ color: overview?.retryPages ? '#d46b08' : undefined }} /></Card></Col>
      </Row>

      <div className="seo-run-status">
        <Space size={[20, 8]} wrap>
          <Badge status={overview?.baiduReady ? 'success' : 'default'} text={overview?.baiduReady ? 'Baidu scheduled push ready' : 'Baidu scheduled push awaiting configuration'} />
          <Text type="secondary">Schedule: daily 02:20 and 14:20</Text>
          <Text type="secondary">Last scan: {overview?.lastScanTime || 'Not run yet'}</Text>
          <Text type="secondary">Last submit: {overview?.lastSubmitTime || 'Not run yet'}</Text>
          <Text type="secondary">Baidu remaining quota: {overview?.providerRemain ?? 'Unknown'}</Text>
        </Space>
      </div>

      <Card bordered={false} className="seo-main-card">
        <Tabs items={[
          {
            key: 'inventory', label: <span><FileSearchOutlined />Page list</span>,
            children: <>
              <div className="seo-toolbar">
                <Space wrap>
                  <Input.Search allowClear placeholder="Search title, URL or keywords" style={{ width: 310 }} onSearch={(keyword) => setQuery((old) => ({ ...old, keyword, pageNum: 1 }))} />
                  <Select allowClear placeholder="Submission status" style={{ width: 140 }} onChange={(submitStatus) => setQuery((old) => ({ ...old, submitStatus, pageNum: 1 }))} options={Object.entries(STATUS_META).map(([value, item]) => ({ value, label: item.label }))} />
                  <Select allowClear placeholder="Index status" style={{ width: 130 }} onChange={(indexable) => setQuery((old) => ({ ...old, indexable, pageNum: 1 }))} options={[{ value: true, label: 'Indexable' }, { value: false, label: 'Noindex' }]} />
                </Space>
                <Space wrap>
                  {!!selected.length && <Text type="secondary">Selected  {selected.length}  items</Text>}
                  <Auth permission="aid:seo:submit"><Button disabled={!selected.length} icon={<CloudUploadOutlined />} onClick={() => submit()}>Retry selected</Button></Auth>
                  <Auth permission="aid:seo:edit"><Button type="primary" icon={<PlusOutlined />} onClick={() => setEditor('new')}>Add page</Button></Auth>
                </Space>
              </div>
              <Table
                rowKey="id" loading={loading} columns={columns} dataSource={rows} scroll={{ x: 1180 }}
                rowSelection={{ selectedRowKeys: selected, onChange: (keys) => setSelected(keys.map(Number)) }}
                pagination={{ current: query.pageNum, pageSize: query.pageSize, total, showSizeChanger: true, showTotal: (value) => `Total ${value} pages`, onChange: (pageNum, pageSize) => setQuery((old) => ({ ...old, pageNum, pageSize })) }}
              />
            </>
          },
          {
            key: 'manual', label: <span><LinkOutlined />Manual submit</span>,
            children: <ManualSubmissionPanel initialRows={selectedRows} onChanged={() => refresh(true)} />
          },
          {
            key: 'crawler', label: <span><RobotOutlined />Sitemap & Robots</span>,
            children: <CrawlerPanel settings={settings} />
          },
          {
            key: 'settings', label: <span><SettingOutlined />Search display & push configuration</span>,
            children: settings ? <SettingsPanel settings={settings} onSaved={() => refresh(true)} /> : <Empty />
          }
        ]} />
      </Card>

      <PageEditor value={editor} onClose={() => setEditor(undefined)} onSaved={() => { setEditor(undefined); refresh(true) }} />
      <LogDrawer page={logPage} onClose={() => setLogPage(undefined)} />
    </div>
  )
}

function ManualSubmissionPanel({ initialRows, onChanged }: { initialRows: SeoPage[]; onChanged: () => void }) {
  const [rows, setRows] = useState<SeoPage[]>(initialRows.slice(0, 20))
  const [selected, setSelected] = useState<number[]>(initialRows.slice(0, 20).map((item) => item.id))
  const [loading, setLoading] = useState(false)

  const loadUnsubmitted = useCallback(async () => {
    setLoading(true)
    try {
      const response: any = await listSeoPages({ pageNum: 1, pageSize: 20, onlyUnsubmitted: true, indexable: true }, true)
      const page = resultData(response, { items: [] } as any)
      setRows(page.items || [])
      setSelected((page.items || []).map((item: SeoPage) => item.id))
    } finally { setLoading(false) }
  }, [])

  useEffect(() => {
    if (initialRows.length) {
      const next = initialRows.slice(0, 20)
      setRows(next)
      setSelected(next.map((item) => item.id))
    } else {
      loadUnsubmitted()
    }
  }, [initialRows, loadUnsubmitted])

  const urls = rows.filter((row) => selected.includes(row.id)).map((row) => row.canonicalUrl).slice(0, 20)
  const confirm = async () => {
    if (!selected.length) return
    setLoading(true)
    try {
      const response: any = await confirmManualSeoPages(selected.slice(0, 20))
      message.success(`Confirmed ${resultData(response, 0)} manual submission records`)
      setSelected([])
      await loadUnsubmitted()
      onChanged()
    } finally { setLoading(false) }
  }

  return (
    <div className="manual-panel">
      <Alert type="info" showIcon message="Shows valid full links not yet confirmed as submitted through any channel" description="Baidu manual submission is limited to 20 per batch. Copy or download the links and submit them in Baidu Search Resource Platform, then come back to confirm; confirming only means you did it, not that Baidu indexed them." />
      <div className="manual-actions">
        <Space wrap>
          <Button icon={<ReloadOutlined />} loading={loading} onClick={loadUnsubmitted}>Get another batch of unsubmitted links</Button>
          <Button icon={<CopyOutlined />} disabled={!urls.length} onClick={() => copyText(urls.join('\n'), `Copied ${urls.length} full links`)}>Copy selected</Button>
          <Button icon={<DownloadOutlined />} disabled={!urls.length} onClick={() => downloadUrls(urls)}>Download urls.txt</Button>
          <Button type="primary" icon={<ExportOutlined />} onClick={() => openExternal(BAIDU_MANUAL_URL)}>Open Baidu manual submission</Button>
        </Space>
        <Auth permission="aid:seo:submit"><Button icon={<CheckCircleOutlined />} disabled={!selected.length} onClick={confirm}>Confirm manually submitted</Button></Auth>
      </div>
      <List
        bordered loading={loading} dataSource={rows}
        locale={{ emptyText: 'No pages awaiting manual submission' }}
        renderItem={(row) => <List.Item className="manual-url-item" actions={[<Button key="copy" type="text" icon={<CopyOutlined />} onClick={() => copyText(row.canonicalUrl)} />, <Button key="open" type="text" icon={<ExportOutlined />} onClick={() => openExternal(row.canonicalUrl)} />]}>
          <Checkbox checked={selected.includes(row.id)} onChange={(event) => setSelected((old) => event.target.checked ? [...old, row.id].slice(0, 20) : old.filter((id) => id !== row.id))}>
            <div><Text strong>{row.pageTitle}</Text><Paragraph copyable={false} ellipsis={{ rows: 1, tooltip: row.canonicalUrl }} className="manual-url-text">{row.canonicalUrl}</Paragraph></div>
          </Checkbox>
        </List.Item>}
      />
    </div>
  )
}

function CrawlerPanel({ settings }: { settings?: SeoSettings }) {
  return (
    <Row gutter={[18, 18]}>
      <Col xs={24} xl={12}>
        <Card className="crawler-card" title={<><FileTextOutlined /> robots.txt</>} extra={<Badge status={settings?.siteUrl ? 'success' : 'default'} text={settings?.siteUrl ? 'Generated dynamically' : 'To be configured'} />}>
          <Text type="secondary">Controls directories spiders may or may not crawl; the sitemap URL is appended automatically.</Text>
          <Input.TextArea className="code-preview" readOnly autoSize={{ minRows: 10, maxRows: 16 }} value={settings?.robotsPreview || 'Configure the site URL first'} />
          <Space wrap><Button icon={<CopyOutlined />} onClick={() => copyText(settings?.robotsUrl)}>Copy access URL</Button><Button icon={<ExportOutlined />} disabled={!settings?.robotsUrl} onClick={() => openExternal(settings?.robotsUrl)}>View online</Button></Space>
        </Card>
      </Col>
      <Col xs={24} xl={12}>
        <Card className="crawler-card" title={<><GlobalOutlined /> sitemap.xml</>} extra={<Tag color="blue">Up to 50,000 entries / under 10MB</Tag>}>
          <Text type="secondary">Only canonical links that are indexable and in the Sitemap are output; submit directly to major search engines.</Text>
          <div className="sitemap-address">
            <Text type="secondary">Data file URL</Text>
            <Title level={5} copyable={{ text: settings?.sitemapUrl }}>{settings?.sitemapUrl || 'Configure the site URL first'}</Title>
          </div>
          <Alert type="warning" showIcon message="The Baidu sitemap must be registered manually in Baidu Search Resource Platform" description="This site does not operate the webmaster account automatically; copy the full XML URL above and submit it on the Sitemap page." />
          <Space wrap><Button icon={<CopyOutlined />} onClick={() => copyText(settings?.sitemapUrl)}>Copy Sitemap URL</Button><Button icon={<ExportOutlined />} disabled={!settings?.sitemapUrl} onClick={() => openExternal(settings?.sitemapUrl)}>View online</Button><Button type="primary" icon={<CloudUploadOutlined />} onClick={() => openExternal(BAIDU_SITEMAP_URL)}>Open Baidu Sitemap submission</Button></Space>
        </Card>
      </Col>
    </Row>
  )
}

function SettingsPanel({ settings, onSaved }: { settings: SeoSettings; onSaved: () => void }) {
  const [form] = Form.useForm<SeoSettingsSave>()
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    form.setFieldsValue({ ...settings, baiduToken: '', clearBaiduToken: false })
  }, [form, settings])

  const save = async () => {
    const values = await form.validateFields()
    setSaving(true)
    try {
      await saveSeoSettings(values)
      message.success('SEO configuration saved; full links and crawl files refreshed')
      form.setFieldValue('baiduToken', '')
      onSaved()
    } finally { setSaving(false) }
  }

  return (
    <Form form={form} layout="vertical" onFinish={save} className="seo-settings-form">
      <Row gutter={[20, 20]}>
        <Col xs={24} xl={12}>
          <Card title={<><GlobalOutlined /> Site & default search display</>} className="settings-card">
            <Form.Item name="siteUrl" label="Public site URL" extra="Protocol and domain only, e.g. https://www.example.com" rules={[{ required: true, message: 'Enter the public site URL' }, { type: 'url', message: 'Enter a full URL' }]}><Input placeholder="https://www.example.com" /></Form.Item>
            <Row gutter={14}>
              <Col span={12}><Form.Item name="siteName" label="Site name" rules={[{ required: true }]}><Input maxLength={80} /></Form.Item></Col>
              <Col span={12}><Form.Item name="titleSuffix" label="Page title suffix"><Input maxLength={80} placeholder="e.g. SmartDrama" /></Form.Item></Col>
            </Row>
            <Form.Item name="defaultDescription" label="Default description" extra="Used when a page has no description of its own; 80–160 characters recommended"><Input.TextArea rows={3} maxLength={300} showCount /></Form.Item>
            <Form.Item name="defaultKeywords" label="Default keywords" extra="Comma separated; each page also auto-generates keywords from its title"><Input maxLength={500} placeholder="AI video,creation tools,storyboard" /></Form.Item>
            <Form.Item name="robotsDisallow" label="Disallowed paths" extra="One site path per line; the system validates and generates robots.txt"><Input.TextArea className="code-input" rows={7} placeholder={'/admin\n/login\n/user'} /></Form.Item>
          </Card>
        </Col>
        <Col xs={24} xl={12}>
          <Card title={<><ApiOutlined /> Baidu standard indexing API</>} className="settings-card" extra={<Tag color={settings.baiduTokenConfigured ? 'success' : 'default'}>{settings.baiduTokenConfigured ? 'Key configured' : 'Key not configured'}</Tag>}>
            <Alert className="settings-tip" type="info" showIcon message="Submission is fully decoupled from content publishing" description="A fixed job scans and submits daily at 02:20 and 14:20; failures only go to the SEO log and retry queue and never mark works or business content as failed." />
            <Form.Item name="baiduEnabled" label="Enable scheduled Baidu API submission" valuePropName="checked"><Switch checkedChildren="Enabled" unCheckedChildren="Disabled" /></Form.Item>
            <Form.Item name="baiduSite" label="Baidu verified site" extra="Enter the full URL with the same origin as the public site; it is converted to Baidu’s hostname parameter on submit" rules={[{ type: 'url', message: 'Enter a full URL' }]}><Input placeholder="https://www.example.com" /></Form.Item>
            <Form.Item name="baiduToken" label={settings.baiduTokenConfigured ? 'Update access key (empty keeps it)' : 'Access key'} extra="The key is stored encrypted; neither page nor API shows the plaintext again"><Input.Password autoComplete="new-password" maxLength={128} placeholder={settings.baiduTokenConfigured ? 'Empty keeps the existing key' : 'Enter the token from Baidu Search Resource Platform'} /></Form.Item>
            {settings.baiduTokenConfigured && <Form.Item name="clearBaiduToken" valuePropName="checked"><Checkbox>Clear the saved Baidu access key</Checkbox></Form.Item>}
            <Form.Item name="submitBatchSize" label="Max per batch" rules={[{ required: true }]}><InputNumber min={1} max={2000} style={{ width: '100%' }} /></Form.Item>
            <Descriptions column={1} size="small" className="schedule-description" items={[
              { key: 'schedule', label: 'Schedule', children: 'Daily 02:20 and 14:20' },
              { key: 'protocol', label: 'Push protocol', children: 'POST · Content-Type: text/plain · one full URL per line' },
              { key: 'state', label: 'Current status', children: <Tag color={settings.baiduEnabled && settings.baiduTokenConfigured ? 'success' : 'default'}>{settings.baiduEnabled && settings.baiduTokenConfigured ? 'Runnable' : 'Awaiting configuration'}</Tag> }
            ]} />
          </Card>
        </Col>
      </Row>
      <div className="settings-save-bar"><Auth permission="aid:seo:edit"><Button size="large" type="primary" htmlType="submit" icon={<SaveOutlined />} loading={saving}>Save all SEO settings</Button></Auth></div>
    </Form>
  )
}

function PageEditor({ value, onClose, onSaved }: { value?: SeoPage | 'new'; onClose: () => void; onSaved: () => void }) {
  const [form] = Form.useForm<SeoPageSave>()
  const [saving, setSaving] = useState(false)
  const current = value && value !== 'new' ? value : undefined

  useEffect(() => {
    if (!value) return
    form.setFieldsValue(current ? { ...current } : { sourceType: 'MANUAL', pagePath: '/', indexable: true, sitemapEnabled: true, status: '0' })
  }, [current, form, value])

  const save = async () => {
    const fields = await form.validateFields()
    setSaving(true)
    try {
      if (current) await updateSeoPage({ ...fields, id: current.id })
      else await addSeoPage(fields)
      message.success(current ? 'Page SEO updated' : 'Page added to SEO list')
      onSaved()
    } finally { setSaving(false) }
  }

  return <Modal title={current ? 'Edit page SEO' : 'Add indexable page'} open={!!value} width={760} onCancel={onClose} onOk={save} confirmLoading={saving} okText="Save page">
    <Form form={form} layout="vertical">
      <Row gutter={14}>
        <Col span={16}><Form.Item name="pagePath" label="Page path" extra="Start with /, no domain, query or anchor" rules={[{ required: true }, { pattern: /^\/(?!.*[?#\\]).*/, message: 'Enter a valid site path' }]}><Input placeholder="/article/example" /></Form.Item></Col>
        <Col span={8}><Form.Item name="sourceType" label="Source type"><Select options={[{ value: 'MANUAL', label: 'Admin maintained' }, { value: 'STATIC', label: 'Static page' }]} /></Form.Item></Col>
      </Row>
      <Form.Item name="pageTitle" label="Page title" extra="The site suffix is appended automatically on save per global rules" rules={[{ required: true }]}><Input maxLength={120} showCount /></Form.Item>
      <Form.Item name="metaDescription" label="Page description"><Input.TextArea rows={3} maxLength={300} showCount /></Form.Item>
      <Form.Item name="metaKeywords" label="Page keywords" extra="Empty generates from page title and global keywords"><Input maxLength={500} placeholder="keyword1,keyword2" /></Form.Item>
      <Form.Item name="ogImageUrl" label="Share image URL"><Input placeholder="https://..." /></Form.Item>
      <Space size={32}><Form.Item name="indexable" valuePropName="checked"><Switch checkedChildren="Indexable" unCheckedChildren="Noindex" /></Form.Item><Form.Item name="sitemapEnabled" valuePropName="checked"><Switch checkedChildren="Include in Sitemap" unCheckedChildren="Exclude from Sitemap" /></Form.Item></Space>
    </Form>
  </Modal>
}

function LogDrawer({ page, onClose }: { page?: SeoPage; onClose: () => void }) {
  const [rows, setRows] = useState<SeoLog[]>([])
  const [loading, setLoading] = useState(false)
  useEffect(() => {
    if (!page) return
    setLoading(true)
    listSeoLogs(page.id, 100, true).then((response: any) => setRows(resultData(response, []))).finally(() => setLoading(false))
  }, [page])
  return <Drawer title={page ? `Submission records · ${page.pageTitle}` : 'Submission records'} width={720} open={!!page} onClose={onClose}>
    <Alert className="log-alert" type="info" showIcon message="“Accepted by API” only means the Baidu submission API accepted the link, not that it is indexed or ranked." />
    <Table rowKey="id" loading={loading} dataSource={rows} pagination={false} size="small" columns={[
      { title: 'Time', dataIndex: 'createTime', width: 165 },
      { title: 'Channel', dataIndex: 'channel', width: 90, render: (value) => <Tag>{value === 'API' ? 'API' : 'Manual'}</Tag> },
      { title: 'Result', dataIndex: 'submitStatus', width: 120, render: statusTag },
      { title: 'Description', render: (_, row) => <div>
        <Text>{row.httpStatus && row.errorMessage === String(row.httpStatus)
          ? 'Historical records saved only the status code; Baidu’s specific rejection reason cannot be restored. After updating the server, an admin should retry and check the new record.'
          : row.errorMessage || row.responseSummary || '—'}</Text>
        {row.httpStatus && <div><Text type="secondary">HTTP {row.httpStatus} · {row.batchNo}</Text></div>}
        {row.errorCode && <div><Text type="secondary">Error ID: {row.errorCode}</Text></div>}
        {row.errorMessage && row.responseSummary && <div><Text type="secondary">{row.responseSummary}</Text></div>}
      </div> }
    ]} />
  </Drawer>
}
