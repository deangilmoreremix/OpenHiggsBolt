import React, { useEffect, useState } from 'react';
import { Button, Card, DatePicker, Form, Input, Modal, Select, Space, Table, Tag, message } from 'antd';
import { ClearOutlined, DeleteOutlined, DownloadOutlined, SearchOutlined, UnlockOutlined } from '@ant-design/icons';
import { list as listLogininfor, delLogininfor, cleanLogininfor, unlockLogininfor } from '@/api/monitor/logininfor';
import { download } from '@/utils/request';
import { useDict } from '@/hooks/useDict';
import DictTag from '@/components/DictTag';
import Auth from '@/components/Auth';
import PageHeader from '@/components/PageHeader';
import { parseTime } from '@/utils/ruoyi';

export default function LogininforPage() {
  const [form] = Form.useForm();
  const [loading, setLoading] = useState(false);
  const [list, setList] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [query, setQuery] = useState<any>({ pageNum: 1, pageSize: 10, orderByColumn: 'loginTime', isAsc: 'desc' });
  const [dateRange, setDateRange] = useState<any>(null);
  const [selectedKeys, setSelectedKeys] = useState<React.Key[]>([]);

  const dicts = useDict('sys_common_status');
  const statusDict = dicts['sys_common_status'] || [];

  const loadList = async () => {
    setLoading(true);
    try {
      const params: any = { ...query };
      if (dateRange?.length === 2) {
        params.params = { beginTime: dateRange[0]?.format('YYYY-MM-DD 00:00:00'), endTime: dateRange[1]?.format('YYYY-MM-DD 23:59:59') };
      }
      const res: any = await listLogininfor(params);
      setList(res.rows || []);
      setTotal(res.total || 0);
    } finally { setLoading(false); }
  };
  useEffect(() => { loadList(); }, [query]);

  const handleTable = (_p: any, _f: any, sorter: any) => {
    const next: any = { ...query };
    if (sorter.order) {
      next.orderByColumn = sorter.field;
      next.isAsc = sorter.order === 'ascend' ? 'asc' : 'desc';
    }
    setQuery(next);
  };

  const handleDelete = (row?: any) => {
    const ids = row?.infoId || selectedKeys.join(',');
    if (!ids) return;
    Modal.confirm({ title: 'Notice', content: `Delete the record with access no. "${ids}"?`, okType: 'danger',
      onOk: async () => { await delLogininfor(ids); message.success('Deleted successfully'); setSelectedKeys([]); loadList(); } });
  };
  const handleClean = () => {
    Modal.confirm({ title: 'Clear all login logs?', okType: 'danger',
      onOk: async () => { await cleanLogininfor(); message.success('Cleared'); loadList(); } });
  };
  const handleUnlock = (row: any) => {
    Modal.confirm({ title: 'Notice', content: `Unlock the login status of user "${row.userName}"?`,
      onOk: async () => { await unlockLogininfor(row.userName); message.success('Unlocked'); loadList(); } });
  };

  return (
    <div className="crud-page">
      <PageHeader title="Login logs" desc="Records user logins; supports unlocking accounts, deleting and clearing logs" />
      <Card className="page-card" bordered={false}>
        <Form form={form} layout="inline" onFinish={(v) => setQuery({ ...query, ...v, pageNum: 1 })} style={{ rowGap: 8 }}>
          <Form.Item name="ipaddr" label="Login URL"><Input allowClear style={{ width: 200 }} /></Form.Item>
          <Form.Item name="userName" label="User name"><Input allowClear style={{ width: 200 }} /></Form.Item>
          <Form.Item name="status" label="Status"><Select allowClear style={{ width: 140 }} options={statusDict.map((d: any) => ({ label: d.label, value: d.value }))} /></Form.Item>
          <Form.Item label="Login time"><DatePicker.RangePicker showTime value={dateRange} onChange={setDateRange as any} /></Form.Item>
          <Form.Item><Space>
            <Button type="primary" icon={<SearchOutlined />} htmlType="submit">Search</Button>
            <Button onClick={() => { form.resetFields(); setDateRange(null); setQuery({ pageNum: 1, pageSize: 10 }); }}>Reset</Button>
          </Space></Form.Item>
        </Form>
      </Card>
      <Card className="page-card" bordered={false} style={{ marginTop: 16 }}>
        <div className="crud-page__toolbar">
          <Space>
            <Auth permission="monitor:logininfor:remove"><Button danger disabled={!selectedKeys.length} icon={<DeleteOutlined />} onClick={() => handleDelete()}>Batch delete</Button></Auth>
            <Auth permission="monitor:logininfor:remove"><Button danger icon={<ClearOutlined />} onClick={handleClean}>Clear</Button></Auth>
            <Auth permission="monitor:logininfor:unlock">
              <Button disabled={selectedKeys.length !== 1} icon={<UnlockOutlined />} onClick={() => {
                const row = list.find((r: any) => r.infoId === selectedKeys[0]);
                if (row) handleUnlock(row);
              }}>Unlock</Button>
            </Auth>
            <Auth permission="monitor:logininfor:export"><Button icon={<DownloadOutlined />} onClick={() => download('/monitor/logininfor/export', query, `logininfor_${Date.now()}.xlsx`)}>Export</Button></Auth>
          </Space>
          <div className="crud-page__stats">
            {selectedKeys.length > 0 && <Tag color="blue">Selected  {selectedKeys.length}</Tag>}
            <span>Total  {total}  items</span>
          </div>
        </div>
        <Table rowKey="infoId" size="small" loading={loading} dataSource={list} scroll={{ x: 1300 }}
          rowSelection={{ selectedRowKeys: selectedKeys, onChange: setSelectedKeys }}
          pagination={{ current: query.pageNum, pageSize: query.pageSize, total, showSizeChanger: true, showTotal: (t) => `Total ${t} items`, onChange: (p, s) => setQuery({ ...query, pageNum: p, pageSize: s }) }}
          onChange={handleTable}
          columns={[
            { title: 'Access no.', dataIndex: 'infoId', width: 100 },
            { title: 'User name', dataIndex: 'userName', width: 140 },
            { title: 'Login URL', dataIndex: 'ipaddr', width: 140 },
            { title: 'Login location', dataIndex: 'loginLocation', width: 180, ellipsis: true },
            { title: 'Browser', dataIndex: 'browser', width: 140 },
            { title: 'Operating system', dataIndex: 'os', width: 140 },
            { title: 'Login status', dataIndex: 'status', width: 110, render: (v: any) => <DictTag options={statusDict} value={v} /> },
            { title: 'Message', dataIndex: 'msg', ellipsis: true },
            { title: 'Login date', dataIndex: 'loginTime', width: 180, sorter: true, defaultSortOrder: 'descend' as const, render: (v: string) => parseTime(v) }
          ]}
        />
      </Card>
    </div>
  );
}
