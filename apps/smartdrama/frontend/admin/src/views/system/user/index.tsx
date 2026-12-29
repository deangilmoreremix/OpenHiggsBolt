import React, { useEffect, useMemo, useState } from 'react';
import {
  Button, Card, Col, DatePicker, Dropdown, Form, Input, Modal, Popconfirm,
  Radio, Row, Select, Space, Switch, Table, Tag, Tree, TreeSelect, Upload, message
} from 'antd';
import {
  DeleteOutlined, DownloadOutlined, EditOutlined, KeyOutlined,
  MoreOutlined, PlusOutlined, SearchOutlined, SolutionOutlined, UploadOutlined
} from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import dayjs from 'dayjs';

import {
  listUser, getUser, addUser, updateUser, delUser,
  resetUserPwd, changeUserStatus, deptTreeSelect
} from '@/api/system/user';
import { download, request } from '@/utils/request';
import { getToken } from '@/utils/auth';
import { useDict } from '@/hooks/useDict';
import Auth from '@/components/Auth';
import PageHeader from '@/components/PageHeader';
import { parseTime } from '@/utils/ruoyi';

function toAntdTree(nodes: any[]): any[] {
  return (nodes || []).map((n) => ({
    title: n.label,
    key: n.id,
    disabled: n.disabled,
    children: n.children ? toAntdTree(n.children) : undefined
  }));
}

function filterDisabledDept(nodes: any[]): any[] {
  return (nodes || []).filter((d) => {
    if (d.disabled) return false;
    if (d.children?.length) d.children = filterDisabledDept(d.children);
    return true;
  });
}

/** 内嵌于「组织与权限」合并页时隐藏页头，避免与整页标题叠加 */
export default function UserManagePage({ embedded = false }: { embedded?: boolean }) {
  const [queryForm] = Form.useForm();
  const [userList, setUserList] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [deptOptions, setDeptOptions] = useState<any[]>([]);
  const [enabledDeptOptions, setEnabledDeptOptions] = useState<any[]>([]);
  const [deptName, setDeptName] = useState('');
  const [selectedDept, setSelectedDept] = useState<any>(null);
  const [selectedKeys, setSelectedKeys] = useState<React.Key[]>([]);
  const [dateRange, setDateRange] = useState<any>(null);
  const [query, setQuery] = useState<any>({ pageNum: 1, pageSize: 10 });
  const [dlg, setDlg] = useState<{ open: boolean; title: string; data?: any }>({ open: false, title: '' });
  const [editForm] = Form.useForm();
  const [postOptions, setPostOptions] = useState<any[]>([]);
  const [roleOptions, setRoleOptions] = useState<any[]>([]);
  const [saving, setSaving] = useState(false);
  const [resetPwdOpen, setResetPwdOpen] = useState(false);
  const [resetPwdTarget, setResetPwdTarget] = useState<any>(null);
  const [newPwd, setNewPwd] = useState('');
  const [importOpen, setImportOpen] = useState(false);
  const [updateSupport, setUpdateSupport] = useState(false);
  const navigate = useNavigate();

  const dicts = useDict('sys_normal_disable', 'sys_user_sex');
  const statusDict = dicts['sys_normal_disable'] || [];
  const sexDict = dicts['sys_user_sex'] || [];

  const loadDeptTree = async () => {
    const res: any = await deptTreeSelect();
    const raw = res.data || [];
    setDeptOptions(raw);
    const enabled = filterDisabledDept(JSON.parse(JSON.stringify(raw)));
    setEnabledDeptOptions(enabled);
  };

  const loadList = async () => {
    setLoading(true);
    try {
      const params: any = { ...query };
      if (dateRange && dateRange.length === 2) {
        params.params = {
          beginTime: dateRange[0]?.format('YYYY-MM-DD'),
          endTime: dateRange[1]?.format('YYYY-MM-DD')
        };
      }
      const res: any = await listUser(params);
      setUserList(res.rows || []);
      setTotal(res.total || 0);
    } finally { setLoading(false); }
  };

  useEffect(() => {
    loadDeptTree();
    // 原 `getConfigKey('sys.user.initPassword')` 预填已移除：
    //   - 后端 SC7 修复会对包含 password 的 key 返回 `******`，预填结果是占位符；
    //   - 即使不脱敏，把统一的默认密码展示到 UI 也是审计 FE9 指出的风险（便于旁观者偷看）。
    // 改为新增用户时必须手动设置密码。
  }, []);
  useEffect(() => { loadList(); }, [query]);

  const filteredTreeData = useMemo(() => {
    const tree = toAntdTree(deptOptions);
    if (!deptName) return tree;
    const filter = (nodes: any[]): any[] => nodes.reduce((acc: any[], n: any) => {
      const match = String(n.title || '').includes(deptName);
      const children = n.children ? filter(n.children) : [];
      if (match || children.length) acc.push({ ...n, children });
      return acc;
    }, []);
    return filter(tree);
  }, [deptOptions, deptName]);

  const handleStatusSwitch = async (row: any, checked: boolean) => {
    const status = checked ? '0' : '1';
    const text = checked ? 'Enabled' : 'Disabled';
    Modal.confirm({
      title: 'Notice',
      content: `Confirm "${text}""${row.userName}" user?`,
      onOk: async () => {
        await changeUserStatus(row.userId, status);
        message.success(text + 'Succeeded');
        loadList();
      }
    });
  };

  const openAdd = async () => {
    editForm.resetFields();
    const res: any = await getUser('');
    setPostOptions(res.posts || []);
    setRoleOptions(res.roles || []);
    editForm.setFieldsValue({ status: '0', postIds: [], roleIds: [] });
    setDlg({ open: true, title: 'Add user' });
  };

  const openEdit = async (row: any) => {
    editForm.resetFields();
    const res: any = await getUser(row.userId);
    setPostOptions(res.posts || []);
    setRoleOptions(res.roles || []);
    const data = { ...(res.data || {}), postIds: res.postIds || [], roleIds: res.roleIds || [], password: '' };
    setDlg({ open: true, title: 'Edit user', data });
    setTimeout(() => editForm.setFieldsValue(data), 0);
  };

  const handleSave = async () => {
    const values = await editForm.validateFields();
    setSaving(true);
    try {
      if (dlg.data?.userId) {
        await updateUser({ ...dlg.data, ...values });
        message.success('Updated successfully');
      } else {
        await addUser(values);
        message.success('Added successfully');
      }
      setDlg({ open: false, title: '' });
      loadList();
    } finally { setSaving(false); }
  };

  const handleDelete = async (row?: any) => {
    const ids = row?.userId || selectedKeys.join(',');
    if (!ids) return;
    Modal.confirm({
      title: 'Notice',
      content: `Delete the item with user no. "${ids}"?`,
      okType: 'danger',
      onOk: async () => {
        await delUser(ids);
        message.success('Deleted successfully');
        setSelectedKeys([]);
        loadList();
      }
    });
  };

  const handleExport = () => {
    download('/system/user/export', query, `user_${Date.now()}.xlsx`);
  };
  const importTemplate = () => {
    download('/system/user/importTemplate', {}, `user_template_${Date.now()}.xlsx`);
  };

  const openResetPwd = (row: any) => {
    setResetPwdTarget(row);
    setNewPwd('');
    setResetPwdOpen(true);
  };
  const doResetPwd = async () => {
    if (!newPwd || newPwd.length < 5 || newPwd.length > 20) {
      message.error('Password length must be between 5 and 20');
      return;
    }
    if (/<|>|"|'|\||\\/.test(newPwd)) {
      message.error('Cannot contain illegal characters: < > " \' \\ |');
      return;
    }
    if (!/(?=.*[a-zA-Z])(?=.*\d)/.test(newPwd)) {
      message.error('Password must contain letters and digits');
      return;
    }
    await resetUserPwd(resetPwdTarget.userId, newPwd);
    message.success('Password reset');
    setResetPwdOpen(false);
  };

  const handleAuthRole = (row: any) => {
    navigate(`/system/user-auth/role/${row.userId}`);
  };

  const columns: any[] = [
    { title: 'User no.', dataIndex: 'userId', width: 100 },
    { title: 'User name', dataIndex: 'userName', width: 120, ellipsis: true },
    { title: 'User nickname', dataIndex: 'nickName', width: 140, ellipsis: true },
    { title: 'Department', dataIndex: ['dept', 'deptName'], width: 140, ellipsis: true },
    { title: 'Phone number', dataIndex: 'phonenumber', width: 130 },
    { title: 'Status', dataIndex: 'status', width: 90, render: (v: string, r: any) => <Switch checked={v === '0'} disabled={r.admin} onChange={(c) => handleStatusSwitch(r, c)} /> },
    { title: 'Created at', dataIndex: 'createTime', width: 160, render: (v: string) => parseTime(v) },
    {
      title: 'Actions', key: 'ops', width: 220, fixed: 'right' as const,
      render: (_: any, r: any) => r.admin ? null : (
        <Space size={0}>
          <Auth permission="system:user:edit"><Button type="link" size="small" icon={<EditOutlined />} onClick={() => openEdit(r)}>Edit</Button></Auth>
          <Auth permission="system:user:remove"><Popconfirm title={`Delete user ${r.userName}?`} onConfirm={() => handleDelete(r)}><Button type="link" size="small" danger icon={<DeleteOutlined />}>Delete</Button></Popconfirm></Auth>
          <Dropdown menu={{
            items: [
              { key: 'pwd', label: 'Reset password', icon: <KeyOutlined />, onClick: () => openResetPwd(r) },
              { key: 'role', label: 'Assign roles', icon: <SolutionOutlined />, onClick: () => handleAuthRole(r) }
            ]
          }}>
            <Button type="link" size="small" icon={<MoreOutlined />}>More</Button>
          </Dropdown>
        </Space>
      )
    }
  ];

  return (
    <div className="crud-page">
      {!embedded && (
        <PageHeader title="User management" desc="Maintain system user accounts; filter by department, assign roles, import and export" />
      )}
      <Row gutter={16}>
      <Col flex="240px">
        <Card className="page-card" bordered={false} title="Department" size="small">
          <Input
            placeholder="Enter department name"
            allowClear
            prefix={<SearchOutlined />}
            value={deptName}
            onChange={(e) => setDeptName(e.target.value)}
            style={{ marginBottom: 12 }}
          />
          <Tree
            blockNode
            defaultExpandAll
            treeData={filteredTreeData}
            selectedKeys={selectedDept ? [selectedDept] : []}
            onSelect={(keys) => {
              const k = keys[0];
              setSelectedDept(k);
              setQuery({ ...query, deptId: k, pageNum: 1 });
            }}
          />
        </Card>
      </Col>
      <Col flex="auto" style={{ minWidth: 0 }}>
        <Card className="page-card" bordered={false}>
          <Form form={queryForm} layout="inline" onFinish={(v) => setQuery({ ...query, ...v, pageNum: 1 })} style={{ rowGap: 8 }}>
            <Form.Item name="userName" label="User name"><Input allowClear style={{ width: 200 }} placeholder="Enter user name" /></Form.Item>
            <Form.Item name="phonenumber" label="Phone number"><Input allowClear style={{ width: 200 }} placeholder="Enter phone number" /></Form.Item>
            <Form.Item name="status" label="Status"><Select allowClear style={{ width: 140 }} placeholder="User status" options={statusDict.map((d: any) => ({ label: d.label, value: d.value }))} /></Form.Item>
            <Form.Item label="Created at"><DatePicker.RangePicker value={dateRange} onChange={setDateRange as any} /></Form.Item>
            <Form.Item><Space>
              <Button type="primary" icon={<SearchOutlined />} htmlType="submit">Search</Button>
              <Button onClick={() => { queryForm.resetFields(); setDateRange(null); setSelectedDept(null); setQuery({ pageNum: 1, pageSize: 10 }); }}>Reset</Button>
            </Space></Form.Item>
          </Form>
        </Card>
        <Card className="page-card" bordered={false} style={{ marginTop: 16 }}>
          <div className="crud-page__toolbar">
            <Space>
              <Auth permission="system:user:add"><Button type="primary" icon={<PlusOutlined />} onClick={openAdd}>Add</Button></Auth>
              <Auth permission="system:user:remove"><Button danger disabled={!selectedKeys.length} icon={<DeleteOutlined />} onClick={() => handleDelete()}>Batch delete</Button></Auth>
              <Auth permission="system:user:import"><Button icon={<UploadOutlined />} onClick={() => setImportOpen(true)}>Import</Button></Auth>
              <Auth permission="system:user:export"><Button icon={<DownloadOutlined />} onClick={handleExport}>Export</Button></Auth>
            </Space>
            <div className="crud-page__stats">
              {selectedKeys.length > 0 && <Tag color="blue">Selected  {selectedKeys.length}</Tag>}
              <span>Total  {total}  items</span>
            </div>
          </div>
          <Table rowKey="userId" size="small" loading={loading} dataSource={userList} columns={columns} scroll={{ x: 1200 }}
            rowSelection={{ selectedRowKeys: selectedKeys, onChange: setSelectedKeys, getCheckboxProps: (r) => ({ disabled: r.admin }) }}
            pagination={{ current: query.pageNum, pageSize: query.pageSize, total, showSizeChanger: true, showTotal: (t) => `Total ${t} items`, onChange: (p, s) => setQuery({ ...query, pageNum: p, pageSize: s }) }}
          />
        </Card>
      </Col>

      {/* 新增/编辑弹窗 */}
      <Modal open={dlg.open} title={dlg.title} onCancel={() => setDlg({ open: false, title: '' })} onOk={handleSave} confirmLoading={saving} width={700} destroyOnClose maskClosable={false}>
        <Form form={editForm} layout="vertical" style={{ marginTop: 8 }}>
          <Row gutter={16}>
            <Col span={12}><Form.Item name="nickName" label="User nickname" rules={[{ required: true }, { max: 30 }]}><Input /></Form.Item></Col>
            <Col span={12}><Form.Item name="deptId" label="Department"><DeptTreeSelect data={enabledDeptOptions} /></Form.Item></Col>
            <Col span={12}><Form.Item name="phonenumber" label="Phone number" rules={[{ pattern: /^1[3-9]\d{9}$/, message: 'Enter a valid phone number' }]}><Input maxLength={11} /></Form.Item></Col>
            <Col span={12}><Form.Item name="email" label="Email" rules={[{ type: 'email', message: 'Enter a valid email' }]}><Input maxLength={50} /></Form.Item></Col>
            {!dlg.data?.userId && <Col span={12}><Form.Item name="userName" label="User name" rules={[{ required: true, min: 2, max: 20 }]}><Input /></Form.Item></Col>}
            {!dlg.data?.userId && <Col span={12}><Form.Item name="password" label="User password" rules={[{ required: true, min: 5, max: 20 }]}><Input.Password /></Form.Item></Col>}
            <Col span={12}><Form.Item name="sex" label="Gender"><Select allowClear options={sexDict.map((d: any) => ({ label: d.label, value: d.value }))} /></Form.Item></Col>
            <Col span={12}><Form.Item name="status" label="Status"><Radio.Group>{statusDict.map((d: any) => <Radio key={d.value} value={d.value}>{d.label}</Radio>)}</Radio.Group></Form.Item></Col>
            <Col span={12}><Form.Item name="postIds" label="Post"><Select mode="multiple" options={postOptions.map((p) => ({ label: p.postName, value: p.postId, disabled: p.status === '1' }))} /></Form.Item></Col>
            <Col span={12}><Form.Item name="roleIds" label="Character"><Select mode="multiple" options={roleOptions.map((r) => ({ label: r.roleName, value: r.roleId, disabled: r.status === '1' }))} /></Form.Item></Col>
            <Col span={24}><Form.Item name="remark" label="Remarks"><Input.TextArea rows={2} /></Form.Item></Col>
          </Row>
        </Form>
      </Modal>

      {/* 重置密码弹窗 */}
      <Modal open={resetPwdOpen} title={`Reset ${resetPwdTarget?.userName}’s password`} onCancel={() => setResetPwdOpen(false)} onOk={doResetPwd} width={400}>
        <Input.Password placeholder="Enter new password (5–20 chars)" value={newPwd} onChange={(e) => setNewPwd(e.target.value)} />
      </Modal>

      {/* 导入弹窗 */}
      <Modal open={importOpen} title="Import users" onCancel={() => setImportOpen(false)} footer={null} width={460}>
        <Upload.Dragger
          accept=".xlsx,.xls"
          action={`${import.meta.env.VITE_APP_BASE_API}/system/user/importData?updateSupport=${updateSupport ? 1 : 0}`}
          headers={{ Authorization: getToken() ? `Bearer ${getToken()}` : '' }}
          beforeUpload={(file) => {
            if (updateSupport) {
              return new Promise<File | false>((resolve) => {
                Modal.confirm({
                  title: 'Confirm again',
                  content: '“Update existing users” is on; the import overwrites existing user data. Continue?',
                  okType: 'danger',
                  onOk: () => resolve(file),
                  // 返回 false 阻止上传（antd 推荐方式，不会产生 unhandled rejection）
                  onCancel: () => resolve(false)
                });
              });
            }
            return true;
          }}
          onChange={(info) => {
            if (info.file.status === 'done') {
              message.success('Import successful');
              setImportOpen(false);
              loadList();
            } else if (info.file.status === 'error') {
              message.error('Import failed');
            }
          }}
        >
          <p><UploadOutlined style={{ fontSize: 36, color: '#94a3b8' }} /></p>
          <p>Drag file here, or click to upload</p>
        </Upload.Dragger>
        <div style={{ marginTop: 12, display: 'flex', alignItems: 'center', gap: 8 }}>
          <Switch size="small" checked={updateSupport} onChange={setUpdateSupport} />
          <span style={{ fontSize: 13 }}>Update existing user data</span>
          <a style={{ marginLeft: 'auto', fontSize: 12 }} onClick={importTemplate}>Download template</a>
        </div>
        <div style={{ marginTop: 8, color: '#94a3b8', fontSize: 12 }}>Only xls / xlsx files can be imported</div>
      </Modal>
      </Row>
    </div>
  );
}

function DeptTreeSelect({ value, onChange, data }: { value?: any; onChange?: (v: any) => void; data: any[] }) {
  const toOpts = (list: any[]): any[] => list.map((n: any) => ({ title: n.label, value: n.id, key: n.id, children: n.children ? toOpts(n.children) : undefined }));
  return (
    <TreeSelect
      value={value}
      onChange={onChange}
      treeData={toOpts(data)}
      placeholder="Select a department"
      treeDefaultExpandAll
      showSearch
      treeNodeFilterProp="title"
      style={{ width: '100%' }}
    />
  );
}
