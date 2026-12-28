import React, { useEffect, useState } from 'react';
import {
  Button, Card, Col, DatePicker, Form, Input, Modal, Popconfirm, Radio, Row,
  Select, Space, Table, Tag, Tooltip, message
} from 'antd';
import {
  DeleteOutlined, DownloadOutlined, EditOutlined, PlusOutlined,
  ReloadOutlined, SearchOutlined, AppstoreOutlined,
  SafetyCertificateOutlined, EyeInvisibleOutlined, ThunderboltOutlined,
  ClockCircleOutlined, FileTextOutlined, SettingOutlined
} from '@ant-design/icons';
import { listConfig, getConfig, addConfig, updateConfig, delConfig, refreshCache } from '@/api/system/config';
import { download } from '@/utils/request';
import { useDict } from '@/hooks/useDict';
import Auth from '@/components/Auth';
import PageHeader from '@/components/PageHeader';
import StatCard from '@/components/StatCard';
import { parseTime } from '@/utils/ruoyi';

// 与后端 SC7 同源：key 含这些模式时视为敏感配置，前端列表不展示明文
function isSensitiveKey(key?: string): boolean {
  if (!key) return false;
  const k = key.toLowerCase();
  return k.includes('password')
    || k.includes('secret')
    || k.includes('apikey')
    || k.includes('api_key')
    || k.includes('token')
    || k.includes('accesskey');
}

/** 内嵌于「字典与参数」合并页时隐藏页头，避免与整页标题叠加 */
export default function ConfigPage({ embedded = false }: { embedded?: boolean }) {
  const [queryForm] = Form.useForm();
  const [editForm] = Form.useForm();
  const [loading, setLoading] = useState(false);
  const [list, setList] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [query, setQuery] = useState<any>({ pageNum: 1, pageSize: 10 });
  const [dateRange, setDateRange] = useState<any>(null);
  const [selectedKeys, setSelectedKeys] = useState<React.Key[]>([]);
  const [dlg, setDlg] = useState<{ open: boolean; title: string; data?: any }>({ open: false, title: '' });
  const [saving, setSaving] = useState(false);
  const dicts = useDict('sys_yes_no');
  const yesNoDict = dicts['sys_yes_no'] || [];

  const loadList = async () => {
    setLoading(true);
    try {
      const params: any = { ...query };
      if (dateRange?.length === 2) {
        params.params = { beginTime: dateRange[0]?.format('YYYY-MM-DD'), endTime: dateRange[1]?.format('YYYY-MM-DD') };
      }
      const res: any = await listConfig(params);
      setList(res.rows || []);
      setTotal(res.total || 0);
    } finally { setLoading(false); }
  };
  useEffect(() => { loadList(); }, [query]);

  const openAdd = () => {
    editForm.resetFields();
    editForm.setFieldsValue({ configType: 'N' });
    setDlg({ open: true, title: 'Add parameter' });
  };
  const openEdit = async (row: any) => {
    editForm.resetFields();
    const res: any = await getConfig(row.configId);
    editForm.setFieldsValue(res.data || res);
    setDlg({ open: true, title: 'Edit parameter', data: res.data || res });
  };
  const handleSave = async () => {
    const values = await editForm.validateFields();
    setSaving(true);
    try {
      if (dlg.data?.configId) {
        await updateConfig({ ...dlg.data, ...values });
        message.success('Updated successfully');
      } else {
        await addConfig(values);
        message.success('Added successfully');
      }
      setDlg({ open: false, title: '' });
      loadList();
    } finally { setSaving(false); }
  };
  const handleDelete = (row?: any) => {
    const ids = row?.configId || selectedKeys.join(',');
    if (!ids) return;
    Modal.confirm({
      title: 'Notice', content: `Delete the item with parameter no. "${ids}"?`, okType: 'danger',
      onOk: async () => { await delConfig(ids); message.success('Deleted successfully'); setSelectedKeys([]); loadList(); }
    });
  };

  const builtinCount = list.filter((r) => r.configType === 'Y').length;
  const sensitiveCount = list.filter((r) => isSensitiveKey(r.configKey)).length;
  const customCount = list.length - builtinCount;

  // 统计卡：统一 StatCard 组件，语义色区分
  const statCards = [
    { key: 'total', label: 'Total parameters', value: total, icon: <AppstoreOutlined />, color: '#2563eb' },
    { key: 'builtin', label: 'Built-in', value: builtinCount, icon: <SafetyCertificateOutlined />, color: '#0ea5e9' },
    { key: 'custom', label: 'Business parameters', value: customCount, icon: <ThunderboltOutlined />, color: '#10b981' },
    { key: 'sensitive', label: 'Sensitive settings', value: sensitiveCount, icon: <EyeInvisibleOutlined />, color: '#f59e0b' }
  ];

  return (
    <div className="crud-page">
      <Card className="page-card" bordered={false}>
        {!embedded && (
          <PageHeader
            title={<><SettingOutlined />System parameter settings</>}
            desc="Maintain global parameters and business settings needed by the system; sensitive values are masked automatically"
          />
        )}
        {/* 统计卡 */}
        <Row gutter={[14, 14]}>
          {statCards.map((s) => (
            <Col xs={12} md={6} key={s.key}>
              <StatCard label={s.label} value={s.value} icon={s.icon} color={s.color} />
            </Col>
          ))}
        </Row>
      </Card>

      {/* 搜索区 */}
      <Card className="page-card" bordered={false} style={{ marginTop: 14 }}>
        <Form form={queryForm} layout="inline" onFinish={(v) => setQuery({ ...query, ...v, pageNum: 1 })} style={{ rowGap: 8 }}>
          <Form.Item name="configName" label="Parameter name">
            <Input allowClear style={{ width: 200 }} placeholder="Enter parameter name" prefix={<FileTextOutlined style={{ color: '#94a3b8' }} />} />
          </Form.Item>
          <Form.Item name="configKey" label="Parameter key">
            <Input allowClear style={{ width: 200 }} placeholder="Enter parameter key" />
          </Form.Item>
          <Form.Item name="configType" label="Built-in">
            <Select allowClear style={{ width: 140 }} placeholder="Please select" options={yesNoDict.map((d: any) => ({ label: d.label, value: d.value }))} />
          </Form.Item>
          <Form.Item label="Created at">
            <DatePicker.RangePicker value={dateRange} onChange={setDateRange as any} />
          </Form.Item>
          <Form.Item>
            <Space>
              <Button type="primary" icon={<SearchOutlined />} htmlType="submit">Search</Button>
              <Button icon={<ReloadOutlined />} onClick={() => { queryForm.resetFields(); setDateRange(null); setQuery({ pageNum: 1, pageSize: 10 }); }}>Reset</Button>
            </Space>
          </Form.Item>
        </Form>
      </Card>

      {/* 表格区 */}
      <Card className="page-card" bordered={false} style={{ marginTop: 14 }}>
        <div style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 10,
          marginBottom: 14,
          flexWrap: 'wrap'
        }}>
          <Space wrap>
            <Auth permission="system:config:add"><Button type="primary" icon={<PlusOutlined />} onClick={openAdd}>Add</Button></Auth>
            <Auth permission="system:config:remove"><Button danger disabled={!selectedKeys.length} icon={<DeleteOutlined />} onClick={() => handleDelete()}>Batch delete</Button></Auth>
            <Auth permission="system:config:export"><Button icon={<DownloadOutlined />} onClick={() => download('/system/config/export', query, `config_${Date.now()}.xlsx`)}>Export</Button></Auth>
            <Auth permission="system:config:remove">
              <Tooltip title="Clear and reload the backend parameter cache">
                <Button icon={<ThunderboltOutlined />} onClick={async () => { await refreshCache(); message.success('Cache refreshed'); }}>Refresh cache</Button>
              </Tooltip>
            </Auth>
          </Space>
          <div style={{ color: '#64748b', fontSize: 13, display: 'flex', alignItems: 'center', gap: 10 }}>
            {selectedKeys.length > 0 && <Tag color="blue" style={{ borderRadius: 6 }}>Selected  {selectedKeys.length}</Tag>}
            <span>Total  <b style={{ color: '#1f2937' }}>{total}</b>  items</span>
          </div>
        </div>

        <Table
          rowKey="configId"
          size="middle"
          loading={loading}
          dataSource={list}
          scroll={{ x: 1200 }}
          rowSelection={{ selectedRowKeys: selectedKeys, onChange: setSelectedKeys }}
          pagination={{ current: query.pageNum, pageSize: query.pageSize, total, showSizeChanger: true, showTotal: (t) => `Total ${t} items`, onChange: (p, s) => setQuery({ ...query, pageNum: p, pageSize: s }) }}
          columns={[
            { title: 'Parameter ID', dataIndex: 'configId', width: 100, align: 'center' as const,
              render: (v: any) => <span style={{ color: '#64748b', fontFamily: 'Consolas, Menlo, monospace' }}>#{v}</span> },
            { title: 'Parameter name', dataIndex: 'configName', width: 220, ellipsis: true,
              render: (v: string) => <span style={{ fontWeight: 500, color: '#1f2937' }}>{v}</span> },
            { title: 'Parameter key', dataIndex: 'configKey', width: 240, ellipsis: true,
              render: (v: string) => (
                <code style={{
                  background: '#f1f5f9',
                  color: '#475569',
                  padding: '2px 8px',
                  borderRadius: 6,
                  fontSize: 12,
                  fontFamily: 'Consolas, Menlo, monospace'
                }}>{v}</code>
              ) },
            { title: 'Parameter value', dataIndex: 'configValue', ellipsis: true, width: 260,
              render: (v: string, r: any) => {
                if (isSensitiveKey(r?.configKey)) {
                  return (
                    <Tag
                      icon={<EyeInvisibleOutlined />}
                      style={{
                        borderRadius: 6,
                        background: 'linear-gradient(135deg, #fef3c7 0%, #fde68a 100%)',
                        border: '1px solid #fbbf24',
                        color: '#92400e',
                        fontWeight: 500
                      }}
                    >Sensitive value hidden</Tag>
                  );
                }
                const text = String(v ?? '');
                if (!text) return <span style={{ color: '#94a3b8' }}>-</span>;
                return <span title={text} style={{ display: 'inline-block', maxWidth: '100%', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: '#334155' }}>{text}</span>;
              } },
            { title: 'Built-in', dataIndex: 'configType', width: 110, align: 'center' as const,
              render: (v: string) => {
                const hit = yesNoDict.find((d: any) => d.value === v);
                const label = hit?.label || v;
                if (v === 'Y') {
                  return (
                    <Tag
                      icon={<SafetyCertificateOutlined />}
                      style={{
                        borderRadius: 6,
                        background: '#eff6ff',
                        border: '1px solid #bfdbfe',
                        color: '#1d4ed8',
                        fontWeight: 500
                      }}
                    >{label}</Tag>
                  );
                }
                return (
                  <Tag style={{ borderRadius: 6, background: '#f1f5f9', border: '1px solid #e2e8f0', color: '#475569' }}>
                    {label}
                  </Tag>
                );
              } },
            { title: 'Remarks', dataIndex: 'remark', ellipsis: true,
              render: (v: string) => v ? <span style={{ color: '#64748b' }}>{v}</span> : <span style={{ color: '#cbd5e1' }}>-</span> },
            { title: 'Created at', dataIndex: 'createTime', width: 180,
              render: (v: string) => (
                <span style={{ color: '#64748b', fontSize: 12.5, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                  <ClockCircleOutlined style={{ color: '#cbd5e1' }} />
                  {parseTime(v)}
                </span>
              ) },
            { title: 'Actions', key: 'ops', width: 140, fixed: 'right' as const, align: 'center' as const, render: (_: any, r: any) => (
              <Space size={0}>
                <Auth permission="system:config:edit"><Button type="link" size="small" icon={<EditOutlined />} onClick={() => openEdit(r)}>Edit</Button></Auth>
                <Auth permission="system:config:remove"><Popconfirm title="Confirm delete?" onConfirm={() => handleDelete(r)}><Button type="link" size="small" danger icon={<DeleteOutlined />}>Delete</Button></Popconfirm></Auth>
              </Space>
            ) }
          ]}
        />
      </Card>

      <Modal
        open={dlg.open}
        title={<Space><SettingOutlined style={{ color: '#6366f1' }} /><span>{dlg.title}</span></Space>}
        onCancel={() => setDlg({ open: false, title: '' })}
        onOk={handleSave}
        confirmLoading={saving}
        width={600}
        destroyOnClose
        maskClosable={false}
      >
        <Form form={editForm} layout="vertical" style={{ marginTop: 8 }}>
          <Row gutter={16}>
            <Col span={24}>
              <Form.Item name="configName" label="Parameter name" rules={[{ required: true, max: 100, message: 'Enter parameter name' }]}>
                <Input placeholder="e.g. User management - initial account password" />
              </Form.Item>
            </Col>
            <Col span={24}>
              <Form.Item name="configKey" label="Parameter key" rules={[{ required: true, max: 100, message: 'Enter parameter key' }]}>
                <Input placeholder="e.g. sys.user.initPassword" />
              </Form.Item>
            </Col>
            <Col span={24}>
              <Form.Item name="configValue" label="Parameter value" rules={[{ required: true, message: 'Enter parameter value' }]}>
                <Input.TextArea autoSize={{ minRows: 3, maxRows: 8 }} placeholder="Enter parameter value" />
              </Form.Item>
            </Col>
            <Col span={24}>
              <Form.Item name="configType" label="Built-in" extra="Modify built-in parameters carefully; it may affect normal operation">
                <Radio.Group>
                  {yesNoDict.map((d: any) => <Radio key={d.value} value={d.value}>{d.label}</Radio>)}
                </Radio.Group>
              </Form.Item>
            </Col>
            <Col span={24}>
              <Form.Item name="remark" label="Remarks">
                <Input.TextArea autoSize={{ minRows: 2, maxRows: 4 }} placeholder="Enter remarks" />
              </Form.Item>
            </Col>
          </Row>
        </Form>
      </Modal>
    </div>
  );
}
