import React, { useEffect, useState } from 'react';
import { Button, Card, DatePicker, Descriptions, Form, Input, Modal, Select, Space, Table, message } from 'antd';
import { ClearOutlined, DeleteOutlined, DownloadOutlined, EyeOutlined, SearchOutlined } from '@ant-design/icons';
import { list as listOperlog, delOperlog, cleanOperlog } from '@/api/monitor/operlog';
import { download } from '@/utils/request';
import { useDict } from '@/hooks/useDict';
import DictTag from '@/components/DictTag';
import Auth from '@/components/Auth';
import { parseTime } from '@/utils/ruoyi';

export default function OperlogPage() {
  const [form] = Form.useForm();
  const [loading, setLoading] = useState(false);
  const [list, setList] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [query, setQuery] = useState<any>({ pageNum: 1, pageSize: 10, orderByColumn: 'operTime', isAsc: 'desc' });
  const [dateRange, setDateRange] = useState<any>(null);
  const [selectedKeys, setSelectedKeys] = useState<React.Key[]>([]);
  const [detail, setDetail] = useState<any | null>(null);

  const dicts = useDict('sys_oper_type', 'sys_common_status');
  const typeDict = dicts['sys_oper_type'] || [];
  const statusDict = dicts['sys_common_status'] || [];

  const loadList = async () => {
    setLoading(true);
    try {
      const params: any = { ...query };
      if (dateRange?.length === 2) {
        params.params = {
          beginTime: dateRange[0]?.format('YYYY-MM-DD 00:00:00'),
          endTime: dateRange[1]?.format('YYYY-MM-DD 23:59:59')
        };
      }
      const res: any = await listOperlog(params);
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
    const ids = row?.operId || selectedKeys.join(',');
    if (!ids) return;
    Modal.confirm({
      title: 'Notice', content: `Delete the item with log no. "${ids}"?`, okType: 'danger',
      onOk: async () => { await delOperlog(ids); message.success('Deleted successfully'); setSelectedKeys([]); loadList(); }
    });
  };
  const handleClean = () => {
    Modal.confirm({
      title: 'Clear all operation logs?', okType: 'danger',
      onOk: async () => { await cleanOperlog(); message.success('Cleared'); loadList(); }
    });
  };

  return (
    <div className="crud-page">
      <Card className="page-card" bordered={false}>
        <Form form={form} layout="inline" onFinish={(v) => setQuery({ ...query, ...v, pageNum: 1 })} style={{ rowGap: 8 }}>
          <Form.Item name="operIp" label="Operation address"><Input allowClear style={{ width: 200 }} /></Form.Item>
          <Form.Item name="title" label="System module"><Input allowClear style={{ width: 200 }} /></Form.Item>
          <Form.Item name="operName" label="Operator"><Input allowClear style={{ width: 180 }} /></Form.Item>
          <Form.Item name="businessType" label="Type"><Select allowClear style={{ width: 140 }} options={typeDict.map((d: any) => ({ label: d.label, value: d.value }))} /></Form.Item>
          <Form.Item name="status" label="Status"><Select allowClear style={{ width: 140 }} options={statusDict.map((d: any) => ({ label: d.label, value: d.value }))} /></Form.Item>
          <Form.Item label="Operation time"><DatePicker.RangePicker showTime value={dateRange} onChange={setDateRange as any} /></Form.Item>
          <Form.Item><Space>
            <Button type="primary" icon={<SearchOutlined />} htmlType="submit">Search</Button>
            <Button onClick={() => { form.resetFields(); setDateRange(null); setQuery({ pageNum: 1, pageSize: 10 }); }}>Reset</Button>
          </Space></Form.Item>
        </Form>
      </Card>
      <Card className="page-card" bordered={false} style={{ marginTop: 16 }}>
        <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
          <Auth permission="monitor:operlog:remove"><Button danger disabled={!selectedKeys.length} icon={<DeleteOutlined />} onClick={() => handleDelete()}>Batch delete</Button></Auth>
          <Auth permission="monitor:operlog:remove"><Button danger icon={<ClearOutlined />} onClick={handleClean}>Clear</Button></Auth>
          <Auth permission="monitor:operlog:export"><Button icon={<DownloadOutlined />} onClick={() => download('/monitor/operlog/export', query, `operlog_${Date.now()}.xlsx`)}>Export</Button></Auth>
        </div>
        <Table rowKey="operId" size="small" loading={loading} dataSource={list} scroll={{ x: 1300 }}
          rowSelection={{ selectedRowKeys: selectedKeys, onChange: setSelectedKeys }}
          pagination={{ current: query.pageNum, pageSize: query.pageSize, total, showSizeChanger: true, showTotal: (t) => `Total ${t} items`, onChange: (p, s) => setQuery({ ...query, pageNum: p, pageSize: s }) }}
          onChange={handleTable}
          columns={[
            { title: 'Log no.', dataIndex: 'operId', width: 100 },
            { title: 'System module', dataIndex: 'title', width: 140, ellipsis: true },
            { title: 'Operation type', dataIndex: 'businessType', width: 110, render: (v: any) => <DictTag options={typeDict} value={v} /> },
            { title: 'Operator', dataIndex: 'operName', width: 120, sorter: true },
            { title: 'Operation address', dataIndex: 'operIp', width: 140 },
            { title: 'Operation location', dataIndex: 'operLocation', width: 180, ellipsis: true },
            { title: 'Operation status', dataIndex: 'status', width: 100, render: (v: any) => <DictTag options={statusDict} value={v} /> },
            { title: 'Operation time', dataIndex: 'operTime', width: 180, sorter: true, defaultSortOrder: 'descend' as const, render: (v: string) => parseTime(v) },
            { title: 'Time taken', dataIndex: 'costTime', width: 110, sorter: true, render: (v: number) => v != null ? `${v} ms` : '-' },
            { title: 'Actions', key: 'ops', width: 100, fixed: 'right' as const, render: (_: any, r: any) => (
              <Auth permission="monitor:operlog:query">
                <Button type="link" size="small" icon={<EyeOutlined />} onClick={() => setDetail(r)}>Details</Button>
              </Auth>
            ) }
          ]}
        />
      </Card>

      <Modal open={!!detail} title="Operation log details" onCancel={() => setDetail(null)} footer={<Button onClick={() => setDetail(null)}>Close</Button>} width={820}>
        {detail && (
          <Descriptions column={2} bordered size="small">
            <Descriptions.Item label="Module">{detail.title} / <DictTag options={typeDict} value={detail.businessType} /></Descriptions.Item>
            <Descriptions.Item label="Login info">{detail.operName} / {detail.operIp} / {detail.operLocation}</Descriptions.Item>
            <Descriptions.Item label="Request URL" span={2}>{detail.operUrl}</Descriptions.Item>
            <Descriptions.Item label="Request method">{detail.requestMethod}</Descriptions.Item>
            <Descriptions.Item label="Operation method">{detail.method}</Descriptions.Item>
            <Descriptions.Item label="Request parameters" span={2}>
              <pre style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-all', background: '#f5f7fa', padding: 8, borderRadius: 4, maxHeight: 160, overflow: 'auto', margin: 0 }}>{detail.operParam || '-'}</pre>
            </Descriptions.Item>
            <Descriptions.Item label="Response" span={2}>
              <pre style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-all', background: '#f5f7fa', padding: 8, borderRadius: 4, maxHeight: 160, overflow: 'auto', margin: 0 }}>{detail.jsonResult || '-'}</pre>
            </Descriptions.Item>
            <Descriptions.Item label="Operation status"><DictTag options={statusDict} value={detail.status} /></Descriptions.Item>
            <Descriptions.Item label="Time taken">{detail.costTime} ms</Descriptions.Item>
            <Descriptions.Item label="Operation time" span={2}>{parseTime(detail.operTime)}</Descriptions.Item>
            {String(detail.status) === '1' && <Descriptions.Item label="Exception info" span={2}>{detail.errorMsg}</Descriptions.Item>}
          </Descriptions>
        )}
      </Modal>
    </div>
  );
}
