import React, { useEffect, useMemo, useState } from 'react';
import { Button, Card, Form, Input, Popconfirm, Select, Space, Switch, Table, Tabs, Tag, message } from 'antd';
import { DeleteOutlined, EditOutlined, PlusOutlined, SearchOutlined } from '@ant-design/icons';
import {
  listVoiceTag, getVoiceTag, addVoiceTag, updateVoiceTag, delVoiceTag
} from '@/api/aid/voicelibrary';
import Auth from '@/components/Auth';
import { Modal } from 'antd';

const TAG_TYPES = [
  { label: 'Role type', value: 'character_type', icon: '👤', color: 'default' },
  { label: 'Use cases', value: 'voice_style', icon: '🎬', color: 'orange' },
  { label: 'Pitch', value: 'tone', icon: '🎵', color: 'green' }
];

export default function VoiceTagPage() {
  const [activeType, setActiveType] = useState('character_type');
  const [loading, setLoading] = useState(false);
  const [list, setList] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [query, setQuery] = useState<any>({ pageNum: 1, pageSize: 10 });
  const [selectedKeys, setSelectedKeys] = useState<React.Key[]>([]);
  const [searchForm] = Form.useForm();
  const [dlg, setDlg] = useState<{ open: boolean; title: string; data?: any }>({ open: false, title: '' });
  const [editForm] = Form.useForm();
  const [saving, setSaving] = useState(false);

  const activeTypeInfo = TAG_TYPES.find((t) => t.value === activeType)!;

  const loadList = async () => {
    setLoading(true);
    try {
      const res: any = await listVoiceTag({ ...query, tagType: activeType });
      setList(res.rows || res.data || []);
      setTotal(res.total || 0);
    } finally { setLoading(false); }
  };
  useEffect(() => { loadList(); }, [query, activeType]);

  const handleAdd = () => {
    editForm.resetFields();
    editForm.setFieldsValue({ tagType: activeType, status: '0', sortOrder: 0 });
    setDlg({ open: true, title: `Add ${activeTypeInfo.label} tag` });
  };
  const handleEdit = async (row: any) => {
    const res: any = await getVoiceTag(row.id);
    editForm.resetFields();
    editForm.setFieldsValue(res.data || res);
    setDlg({ open: true, title: `Edit ${activeTypeInfo.label} tag`, data: res.data || res });
  };
  const handleSave = async () => {
    const values = await editForm.validateFields();
    setSaving(true);
    try {
      if (values.id) { await updateVoiceTag(values); message.success('Updated'); }
      else { await addVoiceTag({ ...values, tagType: activeType }); message.success('Added'); }
      setDlg({ open: false, title: '' });
      loadList();
    } finally { setSaving(false); }
  };
  const handleDelete = async (ids: any) => {
    await delVoiceTag(ids);
    message.success('Deleted successfully');
    loadList();
  };
  const handleStatusSwitch = async (row: any, checked: boolean) => {
    await updateVoiceTag({ ...row, status: checked ? '0' : '1' });
    message.success(checked ? 'Enabled' : 'Disabled');
    loadList();
  };

  const columns: any[] = [
    { title: 'ID', dataIndex: 'id', width: 80 },
    { title: 'Code', dataIndex: 'tagCode', width: 180, render: (v: string) => <code style={{ background: '#f5f7fa', padding: '2px 6px', borderRadius: 4, fontSize: 12 }}>{v}</code> },
    { title: 'Name', dataIndex: 'tagName', width: 180, render: (v: string) => <Tag color={activeTypeInfo.color === 'default' ? undefined : activeTypeInfo.color}>{v}</Tag> },
    { title: 'Sort', dataIndex: 'sortOrder', width: 80 },
    { title: 'Status', dataIndex: 'status', width: 100, render: (v: string, r: any) => <Switch checked={v === '0'} onChange={(c) => handleStatusSwitch(r, c)} /> },
    { title: 'Remarks', dataIndex: 'remark', ellipsis: true },
    { title: 'Updated at', dataIndex: 'updateTime', width: 160 },
    { title: 'Actions', key: 'ops', width: 140, fixed: 'right' as const, render: (_: any, r: any) => (
      <Space size={0}>
        <Auth permission="aid:voice-tag:edit"><Button type="link" size="small" icon={<EditOutlined />} onClick={() => handleEdit(r)}>Edit</Button></Auth>
        <Auth permission="aid:voice-tag:remove"><Popconfirm title="Confirm delete?" onConfirm={() => handleDelete(r.id)}><Button type="link" size="small" danger icon={<DeleteOutlined />}>Delete</Button></Popconfirm></Auth>
      </Space>
    ) }
  ];

  return (
    <div className="crud-page">
      <Card className="page-card" bordered={false}>
        <Tabs
          activeKey={activeType}
          onChange={(k) => { setActiveType(k); setQuery({ ...query, pageNum: 1 }); searchForm.resetFields(); }}
          type="card"
          items={TAG_TYPES.map((t) => ({ key: t.value, label: <span>{t.icon} {t.label}</span> }))}
        />
        <Form form={searchForm} layout="inline" onFinish={(v) => setQuery({ ...query, ...v, pageNum: 1 })} style={{ rowGap: 8, marginTop: 8 }}>
          <Form.Item name="tagCode" label="Code"><Input allowClear placeholder="Code keyword" style={{ width: 160 }} /></Form.Item>
          <Form.Item name="tagName" label="Name"><Input allowClear placeholder="Name keyword" style={{ width: 180 }} /></Form.Item>
          <Form.Item name="status" label="Status"><Select allowClear style={{ width: 110 }} options={[{ label: 'Enabled', value: '0' }, { label: 'Disabled', value: '1' }]} /></Form.Item>
          <Form.Item><Space><Button type="primary" icon={<SearchOutlined />} htmlType="submit">Search</Button><Button onClick={() => { searchForm.resetFields(); setQuery({ pageNum: 1, pageSize: 10 }); }}>Reset</Button></Space></Form.Item>
        </Form>
      </Card>
      <Card className="page-card" bordered={false}>
        <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
          <Auth permission="aid:voice-tag:add"><Button type="primary" icon={<PlusOutlined />} onClick={handleAdd}>Add</Button></Auth>
          <Auth permission="aid:voice-tag:remove"><Button danger disabled={!selectedKeys.length} icon={<DeleteOutlined />} onClick={() => handleDelete(selectedKeys.join(','))}>Batch delete</Button></Auth>
        </div>
        <Table rowKey="id" size="small" loading={loading} dataSource={list} columns={columns} scroll={{ x: 1000 }}
          rowSelection={{ selectedRowKeys: selectedKeys, onChange: setSelectedKeys }}
          pagination={{ current: query.pageNum, pageSize: query.pageSize, total, showSizeChanger: true, showTotal: (t) => `Total ${t} items`, onChange: (p, s) => setQuery({ ...query, pageNum: p, pageSize: s }) }}
        />
      </Card>
      <Modal open={dlg.open} title={dlg.title} onCancel={() => setDlg({ open: false, title: '' })} onOk={handleSave} confirmLoading={saving} width={560} destroyOnClose>
        <Form form={editForm} layout="vertical" style={{ marginTop: 8 }}>
          <Form.Item name="id" hidden><Input /></Form.Item>
          <Form.Item name="tagCode" label="Code" rules={[{ required: true }]}><Input placeholder="e.g. young_female" /></Form.Item>
          <Form.Item name="tagName" label="Name" rules={[{ required: true }]}><Input placeholder="e.g. Girl voice" /></Form.Item>
          <Form.Item name="sortOrder" label="Sort"><Input type="number" /></Form.Item>
          <Form.Item name="status" label="Status"><Select options={[{ label: 'Enabled', value: '0' }, { label: 'Disabled', value: '1' }]} /></Form.Item>
          <Form.Item name="remark" label="Remarks"><Input.TextArea rows={2} /></Form.Item>
        </Form>
      </Modal>
    </div>
  );
}
