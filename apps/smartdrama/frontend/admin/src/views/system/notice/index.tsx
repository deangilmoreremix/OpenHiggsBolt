import React, { useEffect, useState } from 'react';
import { Button, Card, Col, Form, Input, Modal, Popconfirm, Radio, Row, Select, Space, Table, Tag, message } from 'antd';
import { DeleteOutlined, EditOutlined, PlusOutlined, SearchOutlined } from '@ant-design/icons';
import { listNotice, getNotice, addNotice, updateNotice, delNotice } from '@/api/system/notice';
import { useDict } from '@/hooks/useDict';
import DictTag from '@/components/DictTag';
import Auth from '@/components/Auth';
import PageHeader from '@/components/PageHeader';
import RichTextEditor from '@/components/RichTextEditor';
import { parseTime } from '@/utils/ruoyi';

export default function NoticePage() {
  const [queryForm] = Form.useForm();
  const [editForm] = Form.useForm();
  const [loading, setLoading] = useState(false);
  const [list, setList] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [query, setQuery] = useState<any>({ pageNum: 1, pageSize: 10 });
  const [selectedKeys, setSelectedKeys] = useState<React.Key[]>([]);
  const [dlg, setDlg] = useState<{ open: boolean; title: string; data?: any }>({ open: false, title: '' });
  const [saving, setSaving] = useState(false);

  const dicts = useDict('sys_notice_type', 'sys_notice_status');
  const typeDict = dicts['sys_notice_type'] || [];
  const statusDict = dicts['sys_notice_status'] || [];

  const loadList = async () => {
    setLoading(true);
    try { const res: any = await listNotice(query); setList(res.rows || []); setTotal(res.total || 0); }
    finally { setLoading(false); }
  };
  useEffect(() => { loadList(); }, [query]);

  const openAdd = () => {
    editForm.resetFields();
    editForm.setFieldsValue({ status: '0' });
    setDlg({ open: true, title: 'Add announcement' });
  };
  const openEdit = async (row: any) => {
    editForm.resetFields();
    const res: any = await getNotice(row.noticeId);
    editForm.setFieldsValue(res.data || res);
    setDlg({ open: true, title: 'Edit announcement', data: res.data || res });
  };
  const handleSave = async () => {
    const values = await editForm.validateFields();
    setSaving(true);
    try {
      if (dlg.data?.noticeId) { await updateNotice({ ...dlg.data, ...values }); message.success('Updated successfully'); }
      else { await addNotice(values); message.success('Added successfully'); }
      setDlg({ open: false, title: '' });
      loadList();
    } finally { setSaving(false); }
  };
  const handleDelete = (row?: any) => {
    const ids = row?.noticeId || selectedKeys.join(',');
    if (!ids) return;
    Modal.confirm({
      title: 'Notice', content: `Delete the item with announcement no. "${ids}"?`, okType: 'danger',
      onOk: async () => { await delNotice(ids); message.success('Deleted successfully'); setSelectedKeys([]); loadList(); }
    });
  };

  return (
    <div className="crud-page">
      <PageHeader title="System announcement" desc="Publish system announcements and notices with rich text" />
      <Card className="page-card" bordered={false}>
        <Form form={queryForm} layout="inline" onFinish={(v) => setQuery({ ...query, ...v, pageNum: 1 })} style={{ rowGap: 8 }}>
          <Form.Item name="noticeTitle" label="Announcement title"><Input allowClear style={{ width: 200 }} /></Form.Item>
          <Form.Item name="createBy" label="Operator"><Input allowClear style={{ width: 160 }} /></Form.Item>
          <Form.Item name="noticeType" label="Type"><Select allowClear style={{ width: 140 }} options={typeDict.map((d: any) => ({ label: d.label, value: d.value }))} /></Form.Item>
          <Form.Item><Space>
            <Button type="primary" icon={<SearchOutlined />} htmlType="submit">Search</Button>
            <Button onClick={() => { queryForm.resetFields(); setQuery({ pageNum: 1, pageSize: 10 }); }}>Reset</Button>
          </Space></Form.Item>
        </Form>
      </Card>
      <Card className="page-card" bordered={false}>
        <div className="crud-page__toolbar">
          <Space>
            <Auth permission="system:notice:add"><Button type="primary" icon={<PlusOutlined />} onClick={openAdd}>Add</Button></Auth>
            <Auth permission="system:notice:remove"><Button danger disabled={!selectedKeys.length} icon={<DeleteOutlined />} onClick={() => handleDelete()}>Batch delete</Button></Auth>
          </Space>
          <div className="crud-page__stats">
            {selectedKeys.length > 0 && <Tag color="blue">Selected  {selectedKeys.length}</Tag>}
            <span>Total  {total}  items</span>
          </div>
        </div>
        <Table rowKey="noticeId" size="middle" loading={loading} dataSource={list}
          rowSelection={{ selectedRowKeys: selectedKeys, onChange: setSelectedKeys }}
          pagination={{ current: query.pageNum, pageSize: query.pageSize, total, showSizeChanger: true, showTotal: (t) => `Total ${t} items`, onChange: (p, s) => setQuery({ ...query, pageNum: p, pageSize: s }) }}
          columns={[
            { title: 'Seq', dataIndex: 'noticeId', width: 100 },
            { title: 'Announcement title', dataIndex: 'noticeTitle', ellipsis: true },
            { title: 'Announcement type', dataIndex: 'noticeType', width: 120, render: (v: string) => <DictTag options={typeDict} value={v} /> },
            { title: 'Status', dataIndex: 'status', width: 110, render: (v: string) => <DictTag options={statusDict} value={v} /> },
            { title: 'Creator', dataIndex: 'createBy', width: 120 },
            { title: 'Created at', dataIndex: 'createTime', width: 160, render: (v: string) => parseTime(v, 'YYYY-MM-DD') },
            { title: 'Actions', key: 'ops', width: 140, fixed: 'right' as const, render: (_: any, r: any) => (
              <Space size={0}>
                <Auth permission="system:notice:edit"><Button type="link" size="small" icon={<EditOutlined />} onClick={() => openEdit(r)}>Edit</Button></Auth>
                <Auth permission="system:notice:remove"><Popconfirm title="Confirm delete?" onConfirm={() => handleDelete(r)}><Button type="link" size="small" danger icon={<DeleteOutlined />}>Delete</Button></Popconfirm></Auth>
              </Space>
            ) }
          ]}
        />
      </Card>

      <Modal open={dlg.open} title={dlg.title} onCancel={() => setDlg({ open: false, title: '' })} onOk={handleSave} confirmLoading={saving} width={820} destroyOnClose maskClosable={false}>
        <Form form={editForm} layout="vertical" style={{ marginTop: 8 }}>
          <Row gutter={16}>
            <Col span={12}><Form.Item name="noticeTitle" label="Announcement title" rules={[{ required: true, max: 50 }]}><Input /></Form.Item></Col>
            <Col span={12}><Form.Item name="noticeType" label="Announcement type" rules={[{ required: true }]}><Select options={typeDict.map((d: any) => ({ label: d.label, value: d.value }))} /></Form.Item></Col>
            <Col span={24}><Form.Item name="status" label="Status"><Radio.Group optionType="button" buttonStyle="solid">{statusDict.map((d: any) => <Radio key={d.value} value={d.value}>{d.label}</Radio>)}</Radio.Group></Form.Item></Col>
            <Col span={24}>
              <Form.Item name="noticeContent" label="Announcement content" rules={[{ required: true, message: 'Enter announcement content' }]}>
                <RichTextEditor placeholder="Enter announcement content; rich text supported" height={300} />
              </Form.Item>
            </Col>
          </Row>
        </Form>
      </Modal>
    </div>
  );
}
