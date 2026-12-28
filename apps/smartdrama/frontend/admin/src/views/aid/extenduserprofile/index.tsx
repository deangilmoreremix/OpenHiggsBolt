import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert, Avatar, Button, Card, Col, Descriptions, Drawer, Empty, Form, Input, InputNumber,
  Modal, Radio, Row, Select, Space, Table, Tabs, Tag, Tooltip, Typography, message
} from 'antd';
import {
  DollarOutlined, EditOutlined, EyeOutlined, KeyOutlined, LockOutlined,
  PlusOutlined, ReloadOutlined, SearchOutlined, ShoppingOutlined, UnlockOutlined,
  UserOutlined, DeleteOutlined, WalletOutlined
} from '@ant-design/icons';

import {
  listExtenduserprofile, updateExtenduserprofile, adjustBalance,
  changeUserBanStatus, createExtenduserprofile, deleteUser,
  type AdminUserCreateResult, type UserProfileVo, type UserProfileQuery
} from '@/api/aid/extenduserprofile';
import { listThridsocial } from '@/api/aid/thridsocial';
import { listBalancelog } from '@/api/aid/balancelog';
import { resetUserPwd } from '@/api/system/user';
import { useDict } from '@/hooks/useDict';
import { useAuth } from '@/hooks/useAuth';
import DictTag from '@/components/DictTag';
import StatCard from '@/components/StatCard';
import { parseTime } from '@/utils/ruoyi';
import './style.less';

const PERM_EDIT = 'aid:extenduserprofile:edit';
const PERM_REMOVE = 'aid:extenduserprofile:remove';
const PERM_ADD = 'aid:extenduserprofile:add';

/** 余额变动类型中文映射（与后端 changeType 对齐） */
const CHANGE_TYPE_MAP: Record<string, { label: string; color: string }> = {
  recharge: { label: 'Top-up', color: 'green' },
  consume: { label: 'Spend', color: 'red' },
  freeze: { label: 'Freeze', color: 'orange' },
  unfreeze: { label: 'Unfreeze', color: 'blue' },
  settle_unfreeze: { label: 'Settlement refund', color: 'blue' },
  settle_refund: { label: 'Difference refund', color: 'blue' },
  settle_extra: { label: 'Extra deduction', color: 'red' },
  admin_adjust: { label: 'Admin adjustment', color: 'purple' }
};

/** 三方平台中文映射 */
const PLATFORM_MAP: Record<string, string> = {
  wechat: 'WeChat',
  wx: 'WeChat',
  weixin: 'WeChat',
  wxmp: 'WeChat Official Account',
  wxapp: 'WeChat Mini Program',
  alipay: 'Alipay',
  qq: 'QQ',
  apple: 'Apple',
  phone: 'Phone number'
};

export default function UserManagePage() {
  const { hasPermi } = useAuth();
  const canEdit = hasPermi(PERM_EDIT);
  const canRemove = hasPermi(PERM_REMOVE);
  const canAdd = hasPermi(PERM_ADD);

  const dicts = useDict('sys_normal_disable', 'sys_user_sex');
  const statusDict = dicts['sys_normal_disable'] || [];
  const sexDict = dicts['sys_user_sex'] || [];

  const [searchForm] = Form.useForm();
  const [rows, setRows] = useState<UserProfileVo[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [query, setQuery] = useState<UserProfileQuery>({ pageNum: 1, pageSize: 10 });

  // 新增用户与一次性登录凭据
  const [createOpen, setCreateOpen] = useState(false);
  const [createForm] = Form.useForm();
  const [createSaving, setCreateSaving] = useState(false);
  const [createdCredential, setCreatedCredential] = useState<AdminUserCreateResult | null>(null);
  const [credentialOpen, setCredentialOpen] = useState(false);

  // 详情抽屉
  const [detailOpen, setDetailOpen] = useState(false);
  const [current, setCurrent] = useState<UserProfileVo | null>(null);
  const [socials, setSocials] = useState<any[]>([]);
  const [balanceLogs, setBalanceLogs] = useState<any[]>([]);
  const [detailLoading, setDetailLoading] = useState(false);

  // 调整余额
  const [adjustOpen, setAdjustOpen] = useState(false);
  const [adjustForm] = Form.useForm();
  const [adjustSaving, setAdjustSaving] = useState(false);
  const [adjustTarget, setAdjustTarget] = useState<UserProfileVo | null>(null);

  // 重置密码
  const [pwdOpen, setPwdOpen] = useState(false);
  const [pwdForm] = Form.useForm();
  const [pwdSaving, setPwdSaving] = useState(false);
  const [pwdTarget, setPwdTarget] = useState<UserProfileVo | null>(null);

  // 编辑备注
  const [remarkOpen, setRemarkOpen] = useState(false);
  const [remarkForm] = Form.useForm();
  const [remarkSaving, setRemarkSaving] = useState(false);
  const [remarkTarget, setRemarkTarget] = useState<UserProfileVo | null>(null);

  const loadList = async () => {
    setLoading(true);
    try {
      const res: any = await listExtenduserprofile(query);
      setRows(res.rows || res.data || []);
      setTotal(res.total || 0);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadList();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query]);

  const handleSearch = () => {
    const v = searchForm.getFieldsValue();
    setQuery({ pageNum: 1, pageSize: query.pageSize, ...v });
  };

  const handleReset = () => {
    searchForm.resetFields();
    setQuery({ pageNum: 1, pageSize: query.pageSize });
  };

  const openCreate = () => {
    createForm.resetFields();
    createForm.setFieldsValue({ accountType: 'phone' });
    setCreateOpen(true);
  };

  const submitCreate = async () => {
    const values = await createForm.validateFields();
    const account = String(values.account || '').trim();
    const payload = values.accountType === 'email'
      ? { email: account }
      : { phonenumber: account };
    setCreateSaving(true);
    try {
      const res = await createExtenduserprofile(payload);
      setCreateOpen(false);
      setCreatedCredential(res.data);
      setCredentialOpen(true);
      message.success('User added successfully');
      loadList();
    } finally {
      setCreateSaving(false);
    }
  };

  // 打开详情：加载三方账户 + 余额流水
  const openDetail = async (row: UserProfileVo) => {
    setCurrent(row);
    setDetailOpen(true);
    setDetailLoading(true);
    try {
      const [socialRes, logRes]: any = await Promise.all([
        listThridsocial({ userId: row.userId, pageNum: 1, pageSize: 50 }),
        listBalancelog({ userId: row.userId, pageNum: 1, pageSize: 50 })
      ]);
      setSocials(socialRes.rows || socialRes.data || []);
      setBalanceLogs(logRes.rows || logRes.data || []);
    } finally {
      setDetailLoading(false);
    }
  };

  // 调整余额
  const openAdjust = (row: UserProfileVo) => {
    setAdjustTarget(row);
    adjustForm.resetFields();
    adjustForm.setFieldsValue({ adjustType: 'add' });
    setAdjustOpen(true);
  };

  const submitAdjust = async () => {
    const v = await adjustForm.validateFields();
    if (!adjustTarget) return;
    setAdjustSaving(true);
    try {
      await adjustBalance({
        userId: adjustTarget.userId,
        amount: v.amount,
        adjustType: v.adjustType,
        reason: v.reason
      });
      message.success('Adjusted successfully');
      setAdjustOpen(false);
      loadList();
      // 详情抽屉打开的是同一用户时刷新
      if (detailOpen && current?.userId === adjustTarget.userId) {
        openDetail({ ...adjustTarget });
      }
    } finally {
      setAdjustSaving(false);
    }
  };

  // 封禁 / 解封（封禁会立即踢下线并阻止下次登录）
  const toggleBan = (row: UserProfileVo) => {
    const banned = row.status === '1';
    Modal.confirm({
      title: banned ? 'Confirm unban' : 'Confirm ban',
      content: banned
        ? `Unban user “${row.nickName || row.userName || row.userId}”?`
        : `Ban user “${row.nickName || row.userName || row.userId}”? They are kicked from the current session immediately and cannot log in again.`,
      okButtonProps: { danger: !banned },
      onOk: async () => {
        await changeUserBanStatus(row.userId, banned ? '0' : '1');
        message.success(banned ? 'Unbanned' : 'Banned and kicked offline');
        loadList();
        if (detailOpen && current?.userId === row.userId) {
          setCurrent({ ...row, status: banned ? '0' : '1' });
        }
      }
    });
  };

  // 删除用户（逻辑删除 + 踢下线，历史数据保留）
  const handleDelete = (row: UserProfileVo) => {
    Modal.confirm({
      title: 'Confirm delete user',
      content: `Delete user “${row.nickName || row.userName || row.userId}”? The account can no longer log in; orders, ledgers and other history are kept for audit. This cannot be undone from the UI.`,
      okButtonProps: { danger: true },
      okText: 'Delete',
      onOk: async () => {
        await deleteUser(row.userId);
        message.success('Deleted');
        if (detailOpen && current?.userId === row.userId) {
          setDetailOpen(false);
        }
        loadList();
      }
    });
  };

  // 重置密码
  const openResetPwd = (row: UserProfileVo) => {
    setPwdTarget(row);
    pwdForm.resetFields();
    setPwdOpen(true);
  };

  const submitResetPwd = async () => {
    const v = await pwdForm.validateFields();
    if (!pwdTarget) return;
    setPwdSaving(true);
    try {
      await resetUserPwd(pwdTarget.userId, v.password);
      message.success('Password reset');
      setPwdOpen(false);
    } finally {
      setPwdSaving(false);
    }
  };

  // 编辑备注
  const openRemark = (row: UserProfileVo) => {
    setRemarkTarget(row);
    remarkForm.resetFields();
    remarkForm.setFieldsValue({ remark: row.remark });
    setRemarkOpen(true);
  };

  const submitRemark = async () => {
    const v = await remarkForm.validateFields();
    if (!remarkTarget) return;
    setRemarkSaving(true);
    try {
      await updateExtenduserprofile({ id: remarkTarget.id, remark: v.remark });
      message.success('Saved successfully');
      setRemarkOpen(false);
      loadList();
    } finally {
      setRemarkSaving(false);
    }
  };

  const fmtMoney = (v?: number) =>
    v === undefined || v === null ? '0.00' : Number(v).toFixed(2);

  const columns = useMemo(
    () => [
      {
        title: 'User',
        dataIndex: 'nickName',
        width: 220,
        fixed: 'left' as const,
        render: (_: any, r: UserProfileVo) => (
          <div className="user-cell">
            <Avatar size={40} src={r.avatar} icon={<UserOutlined />} />
            <div className="user-cell__info">
              <div className="user-cell__name">{r.nickName || 'No nickname set'}</div>
              <div className="user-cell__sub">ID: {r.userId}</div>
            </div>
          </div>
        )
      },
      {
        title: 'Phone number',
        dataIndex: 'phonenumber',
        width: 130,
        render: (v: string) => v || <span className="muted">-</span>
      },
      {
        title: 'Email',
        dataIndex: 'email',
        width: 220,
        render: (v: string) => v || <span className="muted">-</span>
      },
      {
        title: 'Balance',
        dataIndex: 'balance',
        width: 110,
        render: (v: number) => <span className="money">¥{fmtMoney(v)}</span>
      },
      {
        title: 'Freeze',
        dataIndex: 'frozenBalance',
        width: 100,
        render: (v: number) => <span className="muted">¥{fmtMoney(v)}</span>
      },
      {
        title: 'Total topped up',
        dataIndex: 'totalRecharge',
        width: 110,
        render: (v: number) => `¥${fmtMoney(v)}`
      },
      {
        title: 'Membership level',
        dataIndex: 'memberLevel',
        width: 110,
        render: (v: string) =>
          v ? <Tag color="gold">{v}</Tag> : <span className="muted">Normal</span>
      },
      {
        title: 'Identity verification',
        dataIndex: 'isReal',
        width: 80,
        render: (v: string) =>
          v === 'Y' || v === '1' ? (
            <Tag color="green" bordered={false}>Verified</Tag>
          ) : (
            <Tag bordered={false}>Not verified</Tag>
          )
      },
      {
        title: 'Status',
        dataIndex: 'status',
        width: 90,
        render: (v: string) => <DictTag options={statusDict} value={v} />
      },
      {
        title: 'Registered at',
        dataIndex: 'registerTime',
        width: 160,
        render: (v: string) => parseTime(v) || '-'
      },
      {
        title: 'Actions',
        key: 'ops',
        fixed: 'right' as const,
        width: 300,
        render: (_: any, r: UserProfileVo) => (
          <Space size={0} wrap>
            <Button type="link" size="small" icon={<EyeOutlined />} onClick={() => openDetail(r)}>
              Details
            </Button>
            {canEdit && (
              <Button type="link" size="small" icon={<DollarOutlined />} onClick={() => openAdjust(r)}>
                Adjust balance
              </Button>
            )}
            {canEdit && (
              <Button
                type="link"
                size="small"
                danger={r.status !== '1'}
                icon={r.status === '1' ? <UnlockOutlined /> : <LockOutlined />}
                onClick={() => toggleBan(r)}
              >
                {r.status === '1' ? 'Unban' : 'Ban'}
              </Button>
            )}
            {canEdit && (
              <Button type="link" size="small" icon={<KeyOutlined />} onClick={() => openResetPwd(r)}>
                Reset password
              </Button>
            )}
            {canEdit && (
              <Button type="link" size="small" icon={<EditOutlined />} onClick={() => openRemark(r)}>
                Remarks
              </Button>
            )}
            {canRemove && (
              <Button type="link" size="small" danger icon={<DeleteOutlined />} onClick={() => handleDelete(r)}>
                Delete
              </Button>
            )}
          </Space>
        )
      }
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [statusDict, canEdit, canRemove]
  );

  const socialColumns = [
    {
      title: 'Platform',
      dataIndex: 'platformSource',
      width: 120,
      render: (v: string) => <Tag color="blue">{PLATFORM_MAP[v] || v || '-'}</Tag>
    },
    { title: 'OpenID', dataIndex: 'openid', ellipsis: true },
    { title: 'UnionID', dataIndex: 'unionid', ellipsis: true },
    {
      title: 'Bound at',
      dataIndex: 'createTime',
      width: 160,
      render: (v: string) => parseTime(v) || '-'
    }
  ];

  const logColumns = [
    {
      title: 'Type',
      dataIndex: 'changeType',
      width: 110,
      render: (v: string) => {
        const hit = CHANGE_TYPE_MAP[v];
        return hit ? <Tag color={hit.color} bordered={false}>{hit.label}</Tag> : <Tag>{v}</Tag>;
      }
    },
    {
      title: 'Amount',
      dataIndex: 'amount',
      width: 110,
      render: (v: number) => (
        <span className={Number(v) >= 0 ? 'money--in' : 'money--out'}>
          {Number(v) >= 0 ? '+' : ''}
          {fmtMoney(v)}
        </span>
      )
    },
    {
      title: 'Balance after change',
      dataIndex: 'afterBalance',
      width: 120,
      render: (v: number) => `¥${fmtMoney(v)}`
    },
    { title: 'Description', dataIndex: 'bizName', ellipsis: true, render: (v: string) => v || '-' },
    {
      title: 'Time',
      dataIndex: 'createTime',
      width: 160,
      render: (v: string) => parseTime(v) || '-'
    }
  ];

  const isBanned = current?.status === '1';
  const isReal = current?.isReal === 'Y' || current?.isReal === '1';

  return (
    <div className="user-manage">
      {/* 搜索区 */}
      <Card bordered={false} className="page-card user-manage__search">
        <Form form={searchForm} layout="inline" onFinish={handleSearch}>
          <Form.Item name="nickName" label="Nickname">
            <Input allowClear placeholder="User nickname" style={{ width: 160 }} />
          </Form.Item>
          <Form.Item name="phonenumber" label="Phone number">
            <Input allowClear placeholder="Phone number" style={{ width: 160 }} />
          </Form.Item>
          <Form.Item name="userId" label="User ID">
            <Input allowClear placeholder="User ID" style={{ width: 140 }} />
          </Form.Item>
          <Form.Item name="status" label="Status">
            <Select allowClear placeholder="All" style={{ width: 120 }} options={statusDict} />
          </Form.Item>
          <Form.Item>
            <Space>
              <Button type="primary" icon={<SearchOutlined />} htmlType="submit">
                Search
              </Button>
              <Button icon={<ReloadOutlined />} onClick={handleReset}>
                Reset
              </Button>
            </Space>
          </Form.Item>
        </Form>
      </Card>

      {/* 列表 */}
      <Card bordered={false} className="page-card user-manage__table">
        <div className="crud-page__toolbar">
          <Space>
            {canAdd && (
              <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
                Add user
              </Button>
            )}
          </Space>
          <div className="crud-page__stats">
            <span>Total  {total}  items</span>
          </div>
        </div>
        <Table<UserProfileVo>
          rowKey="id"
          size="middle"
          loading={loading}
          dataSource={rows}
          columns={columns as any}
          scroll={{ x: 'max-content' }}
          pagination={{
            current: query.pageNum,
            pageSize: query.pageSize,
            total,
            showSizeChanger: true,
            showTotal: (t) => `Total ${t} items`,
            onChange: (pageNum, pageSize) => setQuery({ ...query, pageNum, pageSize })
          }}
        />
      </Card>

      {/* 详情抽屉 */}
      <Drawer
        title="User details"
        width={760}
        open={detailOpen}
        onClose={() => setDetailOpen(false)}
        className="user-manage__drawer"
      >
        {current && (
          <>
            {/* 头部概览 */}
            <div className="detail-hero">
              <Avatar size={64} src={current.avatar} icon={<UserOutlined />} />
              <div className="detail-hero__main">
                <div className="detail-hero__name">
                  {current.nickName || 'No nickname set'}
                  {isBanned ? (
                    <Tag color="red" bordered={false} style={{ marginLeft: 8 }}>Banned</Tag>
                  ) : (
                    <Tag color="green" bordered={false} style={{ marginLeft: 8 }}>Active</Tag>
                  )}
                  {isReal && <Tag color="blue" bordered={false}>Verified</Tag>}
                </div>
                <div className="detail-hero__sub">
                  ID: {current.userId}  · Account:  {current.userName || '-'}
                </div>
              </div>
              {canEdit && (
                <Space>
                  <Button icon={<DollarOutlined />} onClick={() => openAdjust(current)}>
                    Adjust balance
                  </Button>
                  <Button
                    danger={!isBanned}
                    icon={isBanned ? <UnlockOutlined /> : <LockOutlined />}
                    onClick={() => toggleBan(current)}
                  >
                    {isBanned ? 'Unban' : 'Ban'}
                  </Button>
                  {canRemove && (
                    <Button danger icon={<DeleteOutlined />} onClick={() => handleDelete(current)}>
                      Delete
                    </Button>
                  )}
                </Space>
              )}
            </div>

            {/* 账户统计 */}
            <Row gutter={[14, 14]} className="detail-stats">
              <Col xs={12} sm={6}>
                <StatCard label="Account balance" value={`¥${fmtMoney(current.balance)}`} icon={<WalletOutlined />} color="#059669" />
              </Col>
              <Col xs={12} sm={6}>
                <StatCard label="Frozen balance" value={`¥${fmtMoney(current.frozenBalance)}`} icon={<LockOutlined />} color="#d97706" />
              </Col>
              <Col xs={12} sm={6}>
                <StatCard label="Total topped up" value={`¥${fmtMoney(current.totalRecharge)}`} icon={<DollarOutlined />} color="#2563eb" />
              </Col>
              <Col xs={12} sm={6}>
                <StatCard label="Total spend" value={`¥${fmtMoney(current.totalConsumption)}`} icon={<ShoppingOutlined />} color="#7c3aed" />
              </Col>
            </Row>

            {/* 基础信息 */}
            <Descriptions
              title="Basic info"
              bordered
              size="small"
              column={2}
              className="detail-desc"
            >
              <Descriptions.Item label="Phone number">{current.phonenumber || '-'}</Descriptions.Item>
              <Descriptions.Item label="Email">{current.email || '-'}</Descriptions.Item>
              <Descriptions.Item label="Gender">
                <DictTag options={sexDict} value={current.sex} />
              </Descriptions.Item>
              <Descriptions.Item label="Status">
                <DictTag options={statusDict} value={current.status} />
              </Descriptions.Item>
              <Descriptions.Item label="Membership level">
                {current.memberLevel ? <Tag color="gold">{current.memberLevel}</Tag> : 'Regular user'}
              </Descriptions.Item>
              <Descriptions.Item label="Membership expires">
                {current.memberExpireTime ? parseTime(current.memberExpireTime) : '-'}
              </Descriptions.Item>
              <Descriptions.Item label="Last login IP">{current.loginIp || '-'}</Descriptions.Item>
              <Descriptions.Item label="Last login">
                {current.loginDate ? parseTime(current.loginDate) : '-'}
              </Descriptions.Item>
              <Descriptions.Item label="Registered at" span={2}>
                {current.registerTime ? parseTime(current.registerTime) : '-'}
              </Descriptions.Item>
              {isReal && (
                <>
                  <Descriptions.Item label="Real name">{current.realName || '-'}</Descriptions.Item>
                  <Descriptions.Item label="ID number">{current.idCard || '-'}</Descriptions.Item>
                </>
              )}
              <Descriptions.Item label="Remarks" span={2}>
                <Space>
                  {current.remark || '-'}
                  {canEdit && (
                    <Tooltip title="Edit remarks">
                      <Button
                        type="link"
                        size="small"
                        icon={<EditOutlined />}
                        onClick={() => openRemark(current)}
                      />
                    </Tooltip>
                  )}
                </Space>
              </Descriptions.Item>
            </Descriptions>

            {/* 三方账户 + 余额流水 */}
            <Tabs
              className="detail-tabs"
              items={[
                {
                  key: 'social',
                  label: `Linked accounts (${socials.length})`,
                  children: socials.length ? (
                    <Table
                      rowKey="id"
                      size="small"
                      loading={detailLoading}
                      dataSource={socials}
                      columns={socialColumns}
                      pagination={false}
                    />
                  ) : (
                    <Empty description="No third-party accounts linked" />
                  )
                },
                {
                  key: 'balance',
                  label: `Balance ledger (${balanceLogs.length})`,
                  children: balanceLogs.length ? (
                    <Table
                      rowKey="id"
                      size="small"
                      loading={detailLoading}
                      dataSource={balanceLogs}
                      columns={logColumns}
                      pagination={{ pageSize: 10, size: 'small' }}
                    />
                  ) : (
                    <Empty description="No balance change records" />
                  )
                }
              ]}
            />
          </>
        )}
      </Drawer>

      {/* 新增用户 */}
      <Modal
        title="Add user"
        open={createOpen}
        onCancel={() => setCreateOpen(false)}
        onOk={submitCreate}
        okText="Confirm generate"
        confirmLoading={createSaving}
        destroyOnClose
        maskClosable={false}
      >
        <Alert
          type="info"
          showIcon
          message="Choose email or phone; the system generates an initial password automatically."
          style={{ marginBottom: 16 }}
        />
        <Form form={createForm} layout="vertical" preserve={false}>
          <Form.Item name="accountType" label="Account type" rules={[{ required: true }]}>
            <Radio.Group
              optionType="button"
              buttonStyle="solid"
              onChange={() => createForm.setFieldValue('account', undefined)}
            >
              <Radio.Button value="phone">Phone number</Radio.Button>
              <Radio.Button value="email">Email</Radio.Button>
            </Radio.Group>
          </Form.Item>
          <Form.Item noStyle shouldUpdate={(previous, currentValue) => previous.accountType !== currentValue.accountType}>
            {({ getFieldValue }) => {
              const accountType = getFieldValue('accountType');
              const isEmail = accountType === 'email';
              return (
                <Form.Item
                  name="account"
                  label={isEmail ? 'Email' : 'Phone number'}
                  rules={isEmail
                    ? [
                        { required: true, message: 'Enter email' },
                        { type: 'email', message: 'Invalid email format' },
                        { max: 50, message: 'Email cannot exceed 50 characters' }
                      ]
                    : [
                        { required: true, message: 'Enter phone number' },
                        { pattern: /^1[3-9]\d{9}$/, message: 'Invalid phone number format' }
                      ]}
                >
                  <Input
                    allowClear
                    maxLength={isEmail ? 50 : 11}
                    placeholder={isEmail ? 'Enter user email' : 'Enter user phone number'}
                  />
                </Form.Item>
              );
            }}
          </Form.Item>
        </Form>
      </Modal>

      {/* 一次性登录凭据 */}
      <Modal
        title="User added successfully"
        open={credentialOpen}
        onCancel={() => setCredentialOpen(false)}
        onOk={() => setCredentialOpen(false)}
        okText="I have saved it"
        cancelButtonProps={{ style: { display: 'none' } }}
        afterClose={() => setCreatedCredential(null)}
        destroyOnClose
        maskClosable={false}
      >
        <Alert
          type="warning"
          showIcon
          message="The initial password is shown only once; copy it and send it to the user securely."
          style={{ marginBottom: 16 }}
        />
        {createdCredential && (
          <div className="credential-result">
            <div className="credential-result__label">Login account</div>
            <Typography.Paragraph copyable={{ text: createdCredential.account }}>
              {createdCredential.account}
            </Typography.Paragraph>
            <div className="credential-result__label">Initial password</div>
            <Typography.Paragraph copyable={{ text: createdCredential.password }}>
              <Typography.Text code>{createdCredential.password}</Typography.Text>
            </Typography.Paragraph>
            <Typography.Paragraph
              className="credential-result__all"
              copyable={{
                text: `Account: ${createdCredential.account}\nPassword: ${createdCredential.password}`,
                tooltips: ['Copy account and password', 'Copied']
              }}
            >
              Copy full login info
            </Typography.Paragraph>
          </div>
        )}
      </Modal>

      {/* 调整余额 */}
      <Modal
        title="Adjust user balance"
        open={adjustOpen}
        onCancel={() => setAdjustOpen(false)}
        onOk={submitAdjust}
        confirmLoading={adjustSaving}
        destroyOnClose
        maskClosable={false}
      >
        {adjustTarget && (
          <div className="adjust-hint">
            User “{adjustTarget.nickName || adjustTarget.userName || adjustTarget.userId}” current balance{' '}
            <span className="money"> ¥{fmtMoney(adjustTarget.balance)}</span>
          </div>
        )}
        <Form form={adjustForm} layout="vertical" style={{ marginTop: 12 }}>
          <Form.Item name="adjustType" label="Adjustment direction" rules={[{ required: true }]}>
            <Radio.Group optionType="button" buttonStyle="solid">
              <Radio value="add">Increase balance</Radio>
              <Radio value="deduct">Deduct balance</Radio>
            </Radio.Group>
          </Form.Item>
          <Form.Item
            name="amount"
            label="Amount (CNY)"
            rules={[{ required: true, message: 'Enter an amount' }]}
          >
            <InputNumber min={0.01} precision={2} style={{ width: '100%' }} placeholder="Enter an amount" />
          </Form.Item>
          <Form.Item name="reason" label="Adjustment reason">
            <Input.TextArea rows={3} maxLength={200} placeholder="Optional; recorded in the ledger for audit" />
          </Form.Item>
        </Form>
      </Modal>

      {/* 重置密码 */}
      <Modal
        title="Reset password"
        open={pwdOpen}
        onCancel={() => setPwdOpen(false)}
        onOk={submitResetPwd}
        confirmLoading={pwdSaving}
        destroyOnClose
        maskClosable={false}
      >
        {pwdTarget && (
          <div className="adjust-hint">
            Set a new password for user “{pwdTarget.nickName || pwdTarget.userName || pwdTarget.userId}”
          </div>
        )}
        <Form form={pwdForm} layout="vertical" style={{ marginTop: 12 }}>
          <Form.Item
            name="password"
            label="New password"
            rules={[
              { required: true, message: 'Enter new password' },
              { min: 6, max: 20, message: 'Password length 6–20' }
            ]}
          >
            <Input.Password placeholder="Enter new password" />
          </Form.Item>
        </Form>
      </Modal>

      {/* 编辑备注 */}
      <Modal
        title="Edit remarks"
        open={remarkOpen}
        onCancel={() => setRemarkOpen(false)}
        onOk={submitRemark}
        confirmLoading={remarkSaving}
        destroyOnClose
        maskClosable={false}
      >
        <Form form={remarkForm} layout="vertical" style={{ marginTop: 8 }}>
          <Form.Item name="remark" label="Remarks">
            <Input.TextArea rows={4} maxLength={500} placeholder="Enter remarks" />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
}
