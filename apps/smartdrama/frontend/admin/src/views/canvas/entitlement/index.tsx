import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Button,
  Card,
  DatePicker,
  Form,
  Input,
  InputNumber,
  Modal,
  Select,
  Space,
  Switch,
  Table,
  Tabs,
  Tag,
  message
} from 'antd';
import { PlusOutlined, ReloadOutlined, SaveOutlined, StopOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import Auth from '@/components/Auth';
import PageHeader from '@/components/PageHeader';
import Pagination from '@/components/Pagination';
import {
  addEntitlementOverride,
  getDefaultEntitlements,
  listEntitlementOverrides,
  revokeEntitlementOverride,
  updateDefaultEntitlements,
  type CanvasEntitlementItem,
  type CanvasEntitlementOverrideRow,
  type EntitlementOverrideMode
} from '@/api/canvas';
import { useAuth } from '@/hooks/useAuth';
import { displayText, displayTime, readPage } from '../common';
import Identifier from '../Identifier';
import '../style.less';

const modeMeta: Record<EntitlementOverrideMode, { label: string; color: string }> = {
  ADD: { label: 'Append', color: 'blue' },
  OVERRIDE: { label: 'Override', color: 'gold' },
  DENY: { label: 'Forbid', color: 'red' }
};

function readEntitlementItems(response: any): CanvasEntitlementItem[] {
  const data = response?.data;
  if (Array.isArray(data)) return data;
  return Array.isArray(data?.items) ? data.items : [];
}

export default function CanvasEntitlementPage() {
  const { hasPermi } = useAuth();
  const canEdit = hasPermi('aid:canvas:entitlement:edit');
  const [overrideForm] = Form.useForm();
  const [revokeForm] = Form.useForm();
  const [searchForm] = Form.useForm();
  const [defaults, setDefaults] = useState<CanvasEntitlementItem[]>([]);
  const [defaultLoading, setDefaultLoading] = useState(false);
  const [defaultSaving, setDefaultSaving] = useState(false);
  const [overrideRows, setOverrideRows] = useState<CanvasEntitlementOverrideRow[]>([]);
  const [overrideTotal, setOverrideTotal] = useState(0);
  const [overrideLoading, setOverrideLoading] = useState(false);
  const [overrideSubmitting, setOverrideSubmitting] = useState(false);
  const [overrideOpen, setOverrideOpen] = useState(false);
  const [revokeTarget, setRevokeTarget] = useState<CanvasEntitlementOverrideRow | null>(null);
  const [query, setQuery] = useState<Record<string, unknown>>({ pageNum: 1, pageSize: 20 });
  const defaultLoadSequence = useRef(0);
  const overrideLoadSequence = useRef(0);
  const defaultSavingRef = useRef(false);
  const overrideSubmittingRef = useRef(false);
  const selectedEntitlementCode = Form.useWatch('entitlementCode', overrideForm);

  const loadDefaults = useCallback(async (force = false) => {
    const sequence = ++defaultLoadSequence.current;
    setDefaultLoading(true);
    try {
      const response = await getDefaultEntitlements(force);
      if (sequence !== defaultLoadSequence.current) return;
      setDefaults(readEntitlementItems(response));
    } finally {
      if (sequence === defaultLoadSequence.current) setDefaultLoading(false);
    }
  }, []);

  const loadOverrides = useCallback(async (force = false) => {
    const sequence = ++overrideLoadSequence.current;
    setOverrideLoading(true);
    try {
      const response = await listEntitlementOverrides(query, force);
      if (sequence !== overrideLoadSequence.current) return;
      const page = readPage<CanvasEntitlementOverrideRow>(response);
      setOverrideRows(page.rows);
      setOverrideTotal(page.total);
    } finally {
      if (sequence === overrideLoadSequence.current) setOverrideLoading(false);
    }
  }, [query]);

  useEffect(() => {
    loadDefaults();
  }, [loadDefaults]);

  useEffect(() => {
    loadOverrides();
  }, [loadOverrides]);

  const entitlementOptions = useMemo(
    () => defaults.map((item) => ({ label: `${item.name || item.entitlementCode} (${item.entitlementCode})`, value: item.entitlementCode })),
    [defaults]
  );
  const selectedEntitlement = useMemo(
    () => defaults.find((item) => item.entitlementCode === selectedEntitlementCode),
    [defaults, selectedEntitlementCode]
  );
  const overrideModeOptions = useMemo(() => {
    const type = String(selectedEntitlement?.valueType || '').toUpperCase();
    const options = [
      { value: 'OVERRIDE', label: modeMeta.OVERRIDE.label },
      { value: 'DENY', label: modeMeta.DENY.label }
    ];
    if (type === 'INTEGER' || type === 'NUMBER') {
      options.unshift({ value: 'ADD', label: modeMeta.ADD.label });
    }
    return options;
  }, [selectedEntitlement]);

  const updateDefault = (code: string, patch: Partial<CanvasEntitlementItem>) => {
    setDefaults((items) => items.map((item) => item.entitlementCode === code ? { ...item, ...patch } : item));
  };

  const saveDefaults = async () => {
    if (defaultSavingRef.current) return;
    const invalid = defaults.find((item) => {
      const type = String(item.valueType).toUpperCase();
      if (type === 'BOOLEAN') return ![true, false, 1, 0, 'true', 'false', '1', '0'].includes(item.value as any);
      if (type === 'INTEGER') return !Number.isInteger(Number(item.value)) || Number(item.value) < 0;
      return item.value === null || item.value === undefined || String(item.value).trim() === '';
    });
    if (invalid) {
      message.error(`Check the default value of “${invalid.name || invalid.entitlementCode}”`);
      return;
    }
    defaultSavingRef.current = true;
    setDefaultSaving(true);
    try {
      await updateDefaultEntitlements(defaults);
      message.success('Default entitlements saved');
      await loadDefaults(true);
    } finally {
      defaultSavingRef.current = false;
      setDefaultSaving(false);
    }
  };

  const openAdd = () => {
    overrideForm.resetFields();
    overrideForm.setFieldsValue({ mode: 'OVERRIDE' });
    setOverrideOpen(true);
  };

  const submitOverride = async () => {
    if (overrideSubmittingRef.current) return;
    overrideSubmittingRef.current = true;
    setOverrideSubmitting(true);
    try {
      const values = await overrideForm.validateFields();
      const payload = {
        ...values,
        startTime: values.startTime ? dayjs(values.startTime).format('YYYY-MM-DD HH:mm:ss') : undefined,
        endTime: values.endTime ? dayjs(values.endTime).format('YYYY-MM-DD HH:mm:ss') : undefined,
        value: values.mode === 'DENY' ? undefined : values.value
      };
      await addEntitlementOverride(payload);
      message.success('User special grant created');
      setOverrideOpen(false);
      if (Number(query.pageNum) === 1) await loadOverrides(true);
      else setQuery((current) => ({ ...current, pageNum: 1 }));
    } finally {
      overrideSubmittingRef.current = false;
      setOverrideSubmitting(false);
    }
  };

  const submitRevoke = async () => {
    if (!revokeTarget) return;
    if (overrideSubmittingRef.current) return;
    overrideSubmittingRef.current = true;
    setOverrideSubmitting(true);
    try {
      const values = await revokeForm.validateFields();
      await revokeEntitlementOverride({ id: revokeTarget.id, reason: values.reason });
      message.success('Special grant revoked');
      setRevokeTarget(null);
      revokeForm.resetFields();
      await loadOverrides(true);
    } finally {
      overrideSubmittingRef.current = false;
      setOverrideSubmitting(false);
    }
  };

  const defaultColumns = [
    {
      title: 'Entitlement', dataIndex: 'name', width: 280,
      render: (_: unknown, row: CanvasEntitlementItem) => (
        <div>
          <div className="canvas-entitlement-name">{row.name || row.entitlementCode}</div>
          <div className="canvas-entitlement-desc">{row.description || 'No description'}</div>
        </div>
      )
    },
    {
      title: 'Entitlement code', dataIndex: 'entitlementCode', width: 240,
      render: (value: string) => <Identifier value={value} />
    },
    {
      title: 'Value type', dataIndex: 'valueType', width: 110,
      render: (value: string) => <Tag>{displayText(value)}</Tag>
    },
    {
      title: 'Enabled', dataIndex: 'enabled', width: 100,
      render: (value: boolean, row: CanvasEntitlementItem) => (
        <Switch
          checked={Boolean(value)}
          disabled={!canEdit}
          aria-label={`${row.name || row.entitlementCode}Enabled state`}
          onChange={(checked) => updateDefault(row.entitlementCode, { enabled: checked })}
        />
      )
    },
    {
      title: 'Default value', dataIndex: 'value', width: 260,
      render: (value: unknown, row: CanvasEntitlementItem) => {
        if (String(row.valueType).toUpperCase() === 'BOOLEAN') {
          const checked = value === true || value === 1 || String(value).toLowerCase() === 'true';
          return (
            <Switch
              checked={checked}
              disabled={!canEdit || !row.enabled}
              checkedChildren="Allowed"
              unCheckedChildren="Not allowed"
              aria-label={`${row.name || row.entitlementCode}Default value`}
              onChange={(next) => updateDefault(row.entitlementCode, { value: next })}
            />
          );
        }
        if (String(row.valueType).toUpperCase() === 'INTEGER') {
          return (
            <InputNumber
              value={value === null || value === undefined || value === '' ? null : Number(value)}
              min={0}
              precision={0}
              disabled={!canEdit || !row.enabled}
              aria-label={`${row.name || row.entitlementCode}Default value`}
              style={{ width: '100%' }}
              onChange={(next) => updateDefault(row.entitlementCode, { value: next })}
            />
          );
        }
        return (
          <Input
            value={value === null || value === undefined ? '' : String(value)}
            disabled={!canEdit || !row.enabled}
            aria-label={`${row.name || row.entitlementCode}Default value`}
            onChange={(event) => updateDefault(row.entitlementCode, { value: event.target.value })}
          />
        );
      }
    }
  ];

  const overrideColumns = [
    { title: 'Grant ID', dataIndex: 'id', width: 110, render: (value: unknown) => <Identifier value={value} /> },
    {
      title: 'User', dataIndex: 'userName', width: 170,
      render: (value: unknown, row: CanvasEntitlementOverrideRow) => (
        <div><div>{displayText(value)}</div><Identifier value={row.userId} /></div>
      )
    },
    { title: 'Entitlement code', dataIndex: 'entitlementCode', width: 220, render: (value: unknown) => <Identifier value={value} /> },
    {
      title: 'Mode', dataIndex: 'mode', width: 90,
      render: (value: EntitlementOverrideMode) => <Tag color={modeMeta[value]?.color}>{modeMeta[value]?.label || value}</Tag>
    },
    { title: 'Granted value', dataIndex: 'value', width: 120, render: displayText },
    { title: 'Effective time', dataIndex: 'startTime', width: 170, render: displayTime },
    { title: 'Expiry time', dataIndex: 'endTime', width: 170, render: displayTime },
    {
      title: 'Status', dataIndex: 'status', width: 100,
      render: (value: unknown) => {
        const status = String(value ?? '');
        const color = status.toUpperCase() === 'ACTIVE' ? 'green' : 'default';
        return <Tag color={color}>{displayText(value)}</Tag>;
      }
    },
    { title: 'Grant reason', dataIndex: 'reason', width: 220, ellipsis: true },
    { title: 'Created at', dataIndex: 'createTime', width: 170, render: displayTime },
    {
      title: 'Actions', key: 'actions', fixed: 'right' as const, width: 100,
      render: (_: unknown, row: CanvasEntitlementOverrideRow) => (
        <Auth permission="aid:canvas:entitlement:edit">
          <Button
            type="link"
            danger
            size="small"
            icon={<StopOutlined />}
            disabled={String(row.status).toUpperCase() === 'REVOKED'}
            onClick={() => {
              revokeForm.resetFields();
              setRevokeTarget(row);
            }}
          >
            Revoke
          </Button>
        </Auth>
      )
    }
  ];

  const defaultPanel = (
    <Card bordered={false} className="page-card">
      <div className="canvas-toolbar">
        <div className="canvas-toolbar__hint">Default entitlements apply to users without special grants; specific project operations still require project role checks.</div>
        <Space>
          <Button icon={<ReloadOutlined />} onClick={() => loadDefaults(true)} loading={defaultLoading}>Refresh</Button>
          <Auth permission="aid:canvas:entitlement:edit">
            <Button
              type="primary"
              icon={<SaveOutlined />}
              onClick={saveDefaults}
              loading={defaultSaving}
              disabled={defaultLoading || defaults.length === 0}
            >
              Save default entitlements
            </Button>
          </Auth>
        </Space>
      </div>
      <Table
        rowKey="entitlementCode"
        loading={defaultLoading}
        dataSource={defaults}
        columns={defaultColumns as any}
        pagination={false}
        scroll={{ x: 'max-content' }}
      />
    </Card>
  );

  const overridePanel = (
    <>
      <Card bordered={false} className="page-card">
        <Form
          form={searchForm}
          layout="inline"
          onFinish={(values) => setQuery((current) => ({ ...current, ...values, pageNum: 1 }))}
        >
          <Form.Item name="userId" label="User ID"><Input allowClear placeholder="Enter a user ID" /></Form.Item>
          <Form.Item name="entitlementCode" label="Entitlement code">
            <Select allowClear showSearch options={entitlementOptions} style={{ width: 260 }} placeholder="Select an entitlement" />
          </Form.Item>
          <Form.Item name="status" label="Status">
            <Select allowClear style={{ width: 130 }} options={[
              { label: 'Active', value: 'ACTIVE' },
              { label: 'Not effective', value: 'PENDING' },
              { label: 'Expired', value: 'EXPIRED' },
              { label: 'Revoked', value: 'REVOKED' }
            ]} />
          </Form.Item>
          <Form.Item>
            <Space>
              <Button type="primary" htmlType="submit">Search</Button>
              <Button onClick={() => { searchForm.resetFields(); setQuery({ pageNum: 1, pageSize: query.pageSize }); }}>Reset</Button>
            </Space>
          </Form.Item>
        </Form>
      </Card>
      <Card bordered={false} className="page-card">
        <div className="canvas-toolbar">
          <div className="canvas-toolbar__hint">Special grants support append, override and deny; a full audit record is kept after revoking.</div>
          <Space>
            <Button icon={<ReloadOutlined />} onClick={() => loadOverrides(true)} loading={overrideLoading}>Refresh</Button>
            <Auth permission="aid:canvas:entitlement:edit">
              <Button
                type="primary"
                icon={<PlusOutlined />}
                onClick={openAdd}
                disabled={defaultLoading || defaults.length === 0}
              >
                New special grant
              </Button>
            </Auth>
          </Space>
        </div>
        <Table
          rowKey="id"
          loading={overrideLoading}
          dataSource={overrideRows}
          columns={overrideColumns as any}
          pagination={false}
          scroll={{ x: 'max-content' }}
        />
        <Pagination
          total={overrideTotal}
          page={Number(query.pageNum)}
          limit={Number(query.pageSize)}
          onChange={(pageNum, pageSize) => setQuery((current) => ({ ...current, pageNum, pageSize }))}
        />
      </Card>
    </>
  );

  return (
    <div className="canvas-admin-page">
      <PageHeader title="Free canvas entitlements" desc="Maintain default capability and user exceptions; entitlements do not replace project member roles and server permission checks" />
      <Alert
        className="canvas-readonly-alert"
        type="warning"
        showIcon
        message="Special grants cannot exceed system safety limits; project roles still decide what a user can do in a project."
      />
      <Tabs items={[
        { key: 'default', label: 'Default entitlements', children: defaultPanel },
        { key: 'override', label: 'User special grants', children: overridePanel }
      ]} />

      <Modal
        title="New user special grant"
        open={overrideOpen}
        width={680}
        confirmLoading={overrideSubmitting}
        maskClosable={false}
        destroyOnClose
        onCancel={() => setOverrideOpen(false)}
        onOk={submitOverride}
      >
        <Form form={overrideForm} layout="vertical" className="canvas-form-grid canvas-form-grid--two">
          <Form.Item name="userId" label="User ID" rules={[{ required: true, message: 'Enter a user ID' }]}>
            <Input inputMode="numeric" placeholder="Enter the user ID to grant" />
          </Form.Item>
          <Form.Item name="entitlementCode" label="Entitlement code" rules={[{ required: true, message: 'Select an entitlement' }]}>
            <Select
              showSearch
              options={entitlementOptions}
              placeholder="Select an entitlement"
              onChange={(code) => {
                overrideForm.setFieldValue('value', undefined);
                const definition = defaults.find((item) => item.entitlementCode === code);
                const type = String(definition?.valueType || '').toUpperCase();
                if (!['INTEGER', 'NUMBER'].includes(type) && overrideForm.getFieldValue('mode') === 'ADD') {
                  overrideForm.setFieldValue('mode', 'OVERRIDE');
                }
              }}
            />
          </Form.Item>
          <Form.Item name="mode" label="Grant mode" rules={[{ required: true, message: 'Select a grant mode' }]}>
            <Select options={overrideModeOptions} />
          </Form.Item>
          <Form.Item noStyle shouldUpdate={(previous, current) => previous.mode !== current.mode || previous.entitlementCode !== current.entitlementCode}>
            {({ getFieldValue }) => {
              if (getFieldValue('mode') === 'DENY') return <div />;
              const valueType = String(selectedEntitlement?.valueType || '').toUpperCase();
              return (
                <Form.Item name="value" label="Granted value" rules={[{ required: true, message: 'Enter the granted value' }]}>
                  {valueType === 'BOOLEAN' ? (
                    <Select options={[{ label: 'Allowed', value: true }, { label: 'Not allowed', value: false }]} />
                  ) : ['INTEGER', 'NUMBER'].includes(valueType) ? (
                    <InputNumber min={0} precision={0} style={{ width: '100%' }} />
                  ) : (
                    <Input placeholder="Enter the granted value" />
                  )}
                </Form.Item>
              );
            }}
          </Form.Item>
          <Form.Item
            name="startTime"
            label="Effective time"
            tooltip="Empty takes effect immediately after server acceptance."
          >
            <DatePicker showTime style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item
            name="endTime"
            label="Expiry time"
            dependencies={['startTime']}
            rules={[
              ({ getFieldValue }) => ({
                validator(_, value) {
                  const start = getFieldValue('startTime');
                  if (!value || !start || dayjs(value).isAfter(dayjs(start))) return Promise.resolve();
                  return Promise.reject(new Error('Expiry must be later than effective time'));
                }
              })
            ]}
          >
            <DatePicker showTime style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item name="reason" label="Grant reason" className="canvas-form-span-full" rules={[{ required: true, whitespace: true, max: 500, message: 'Enter the grant reason' }]}>
            <Input.TextArea rows={3} maxLength={500} showCount placeholder="State the basis for later audit" />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title="Revoke special grant"
        open={Boolean(revokeTarget)}
        okText="Confirm revoke"
        okButtonProps={{ danger: true }}
        confirmLoading={overrideSubmitting}
        maskClosable={false}
        destroyOnClose
        onCancel={() => setRevokeTarget(null)}
        onOk={submitRevoke}
      >
        <Alert
          type="warning"
          showIcon
          message={`Will revoke grant ${revokeTarget?.entitlementCode || ''}; history is kept.`}
          style={{ marginBottom: 16 }}
        />
        <Form form={revokeForm} layout="vertical">
          <Form.Item name="reason" label="Revocation reason" rules={[{ required: true, whitespace: true, max: 500, message: 'Enter the revocation reason' }]}>
            <Input.TextArea rows={3} maxLength={500} showCount autoFocus />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
}
