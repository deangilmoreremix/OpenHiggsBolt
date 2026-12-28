import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Button, Card, Form, Input, Modal, Space, Table } from 'antd';
import { EyeOutlined, ReloadOutlined } from '@ant-design/icons';
import PageHeader from '@/components/PageHeader';
import Pagination from '@/components/Pagination';
import { listCanvasAudits, type CanvasAuditRow } from '@/api/canvas';
import { displayText, displayTime, readPage } from '../common';
import Identifier from '../Identifier';
import '../style.less';

export default function CanvasAuditPage() {
  const [form] = Form.useForm();
  const [query, setQuery] = useState<Record<string, unknown>>({ pageNum: 1, pageSize: 20 });
  const [rows, setRows] = useState<CanvasAuditRow[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [detail, setDetail] = useState<string | null>(null);
  const loadSequence = useRef(0);

  const load = useCallback(async (force = false) => {
    const sequence = ++loadSequence.current;
    setLoading(true);
    try {
      const response = await listCanvasAudits(query, force);
      if (sequence !== loadSequence.current) return;
      const page = readPage<CanvasAuditRow>(response);
      setRows(page.rows);
      setTotal(page.total);
    } finally {
      if (sequence === loadSequence.current) setLoading(false);
    }
  }, [query]);

  useEffect(() => {
    load();
  }, [load]);

  const columns = [
    { title: 'Record ID', dataIndex: 'id', width: 110, render: (value: unknown) => <Identifier value={value} /> },
    {
      title: 'Operator', dataIndex: 'operatorName', width: 170,
      render: (value: unknown, row: CanvasAuditRow) => (
        <div><div>{displayText(value)}</div><span className="help-text">{displayText(row.operator)}</span></div>
      )
    },
    { title: 'Action', dataIndex: 'action', width: 190, render: (value: unknown) => <Identifier value={value} /> },
    { title: 'Target type', dataIndex: 'targetType', width: 120, render: displayText },
    { title: 'Target ID', dataIndex: 'targetId', width: 140, render: (value: unknown) => <Identifier value={value} /> },
    { title: 'Target user ID', dataIndex: 'targetUserId', width: 140, render: (value: unknown) => <Identifier value={value} /> },
    {
      title: 'Operation details', dataIndex: 'detail', width: 360,
      render: (value: unknown) => {
        const text = displayText(value);
        if (text === '-') return text;
        return (
          <Space size={8}>
            <span className="canvas-audit-detail">{text}</span>
            <Button type="link" size="small" icon={<EyeOutlined />} onClick={() => setDetail(text)}>View</Button>
          </Space>
        );
      }
    },
    { title: 'Operation time', dataIndex: 'createTime', width: 170, render: displayTime }
  ];

  return (
    <div className="canvas-admin-page">
      <PageHeader title="Free canvas operation audit" desc="Query admin operation records for collaboration config, entitlements and session management" />
      <Card bordered={false} className="page-card">
        <Form
          form={form}
          layout="inline"
          onFinish={(values) => setQuery((current) => ({ ...current, ...values, pageNum: 1 }))}
        >
          <Form.Item name="operator" label="Operator account"><Input allowClear placeholder="Enter the operator account" /></Form.Item>
          <Form.Item name="targetUserId" label="Target user ID"><Input allowClear placeholder="Enter a user ID" /></Form.Item>
          <Form.Item name="action" label="Action"><Input allowClear placeholder="Enter the action code" /></Form.Item>
          <Form.Item>
            <Space>
              <Button type="primary" htmlType="submit">Search</Button>
              <Button onClick={() => { form.resetFields(); setQuery({ pageNum: 1, pageSize: query.pageSize }); }}>Reset</Button>
            </Space>
          </Form.Item>
        </Form>
      </Card>
      <Card bordered={false} className="page-card">
        <div className="canvas-toolbar">
          <div className="canvas-toolbar__hint">Audit records are read-only; click long content to view in full.</div>
          <Button icon={<ReloadOutlined />} onClick={() => load(true)} loading={loading}>Refresh</Button>
        </div>
        <Table
          rowKey="id"
          loading={loading}
          dataSource={rows}
          columns={columns as any}
          pagination={false}
          scroll={{ x: 'max-content' }}
        />
        <Pagination
          total={total}
          page={Number(query.pageNum)}
          limit={Number(query.pageSize)}
          onChange={(pageNum, pageSize) => setQuery((current) => ({ ...current, pageNum, pageSize }))}
        />
      </Card>
      <Modal
        title="Audit details"
        open={detail !== null}
        footer={<Button type="primary" onClick={() => setDetail(null)}>Close</Button>}
        onCancel={() => setDetail(null)}
        destroyOnClose
      >
        <pre className="readonly-preview">{detail}</pre>
      </Modal>
    </div>
  );
}
