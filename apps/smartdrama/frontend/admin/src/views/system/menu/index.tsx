import React, { useEffect, useState } from 'react';
import {
  Button,
  Card,
  Col,
  Form,
  Input,
  InputNumber,
  Modal,
  Popconfirm,
  Radio,
  Row,
  Select,
  Space,
  Table,
  Tag,
  Tooltip,
  TreeSelect,
  message
} from 'antd';
import {
  DeleteOutlined,
  EditOutlined,
  PlusOutlined,
  QuestionCircleOutlined,
  RedoOutlined,
  SearchOutlined,
  SwapOutlined
} from '@ant-design/icons';
import type { ColumnsType } from 'antd/es/table';

import {
  listMenu,
  getMenu,
  addMenu,
  updateMenu,
  delMenu
} from '@/api/system/menu';
import Auth from '@/components/Auth';
import IconPicker from '@/components/IconPicker';
import MenuIcon from '@/layouts/components/MenuIcon';
import PageHeader from '@/components/PageHeader';
import { organizeNavigation, type NavigationItem } from '@/utils/adminNavigation';
import { getAuthoringAccess, type AuthoringAccess } from '@/utils/adminWorkspaces';
import { useAuth } from '@/hooks/useAuth';
import { handleTree } from '@/utils/ruoyi';

interface MenuRow {
  menuId: number;
  navigationKey?: string;
  menuName: string;
  parentId: number;
  orderNum: number;
  path?: string;
  component?: string;
  query?: string;
  routeName?: string;
  perms?: string;
  icon?: string;
  menuType: 'M' | 'C' | 'F';
  visible: string;
  status: string;
  isFrame: string;
  isCache: string;
  children?: MenuRow[];
  createTime?: string;
}

function navigationRows(rows: MenuRow[], authoring: AuthoringAccess): MenuRow[] {
  function collect(row: MenuRow): NavigationItem<MenuRow>[] {
    if (row.status !== '0' || row.visible !== '0' || row.menuType === 'F') return [];
    const item = { key: String(row.menuId), title: row.menuName, icon: row.icon, value: row };
    if (row.menuType === 'C') return [{ ...item, view: row.component }];
    const children = (row.children ?? []).flatMap(collect);
    return children.length ? [{ ...item, children }] : [];
  }
  let groupId = -1;
  function toRow(item: NavigationItem<MenuRow>): MenuRow {
    if (item.value) return { ...item.value, navigationKey: item.key, menuName: item.title, children: item.children?.map(toRow) };
    return { menuId: groupId--, parentId: 0, menuName: item.title, icon: item.icon,
      orderNum: 0, menuType: 'M', status: '0', visible: '0', isFrame: '1', isCache: '0',
      children: item.children?.map(toRow) };
  }
  return organizeNavigation(rows.flatMap(collect), authoring).map(toRow);
}

const menuTypeLabel: Record<string, string> = { M: 'Catalog', C: 'Menu', F: 'Button' };
const menuTypeTagColor: Record<string, string> = { M: 'blue', C: 'green', F: 'orange' };

const LabelWithTooltip: React.FC<{ label: string; tip: string }> = ({ label, tip }) => (
  <span>
    <Tooltip title={tip}>
      <QuestionCircleOutlined style={{ color: '#94a3b8', marginRight: 4 }} />
    </Tooltip>
    {label}
  </span>
);

export default function MenuManagePage() {
  const [queryForm] = Form.useForm();
  const [editForm] = Form.useForm();
  const [rows, setRows] = useState<MenuRow[]>([]);
  const [rawTree, setRawTree] = useState(false);
  const { hasPermi } = useAuth();
  const { skill, agent } = getAuthoringAccess(hasPermi);
  const displayedRows = React.useMemo(
    () => rawTree ? rows : navigationRows(rows, { skill, agent }), [rawTree, rows, skill, agent]
  );
  const [loading, setLoading] = useState(false);
  const [dialog, setDialog] = useState<{ open: boolean; row?: Partial<MenuRow>; title: string }>({
    open: false,
    title: ''
  });
  const [treeOptions, setTreeOptions] = useState<any[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [expandAll, setExpandAll] = useState(false);
  const [expandedKeys, setExpandedKeys] = useState<React.Key[]>([]);

  const collectKeys = (list: MenuRow[]): React.Key[] => {
    const keys: React.Key[] = [];
    const walk = (ns: MenuRow[]) => {
      ns.forEach((n) => {
        keys.push(n.navigationKey ?? n.menuId);
        if (n.children?.length) walk(n.children);
      });
    };
    walk(list);
    return keys;
  };

  const fetch = async () => {
    setLoading(true);
    try {
      const res: any = await listMenu(queryForm.getFieldsValue());
      const list = res.data || [];
      const tree = handleTree<MenuRow>(list, 'menuId');
      setRows(tree);
      if (expandAll) setExpandedKeys(collectKeys(rawTree ? tree : navigationRows(tree, { skill, agent })));
    } finally {
      setLoading(false);
    }
  };

  const buildTreeOptions = (list: any[]): any[] =>
    list.map((item) => ({
      title: item.menuName,
      value: item.menuId,
      key: item.menuId,
      children: item.children ? buildTreeOptions(item.children) : undefined
    }));

  useEffect(() => {
    fetch();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const openAdd = (parent?: MenuRow) => {
    editForm.resetFields();
    editForm.setFieldsValue({
      parentId: parent?.menuId ?? 0,
      menuType: 'M',
      isFrame: '1',
      isCache: '0',
      visible: '0',
      status: '0',
      orderNum: 0
    });
    listMenu({}).then((res: any) => {
      const tree = handleTree(res.data || [], 'menuId');
      setTreeOptions([
        { title: 'Root category', value: 0, key: 0, children: buildTreeOptions(tree) }
      ]);
    });
    setDialog({ open: true, row: {}, title: 'Add menu' });
  };

  const openEdit = async (row: MenuRow) => {
    editForm.resetFields();
    const res: any = await getMenu(row.menuId);
    const data = res.data || res;
    const listRes: any = await listMenu({});
    const tree = handleTree(listRes.data || [], 'menuId');
    setTreeOptions([{ title: 'Root category', value: 0, key: 0, children: buildTreeOptions(tree) }]);
    setDialog({ open: true, row: data, title: 'Edit menu' });
    setTimeout(() => editForm.setFieldsValue(data), 0);
  };

  const handleSubmit = async () => {
    const values = await editForm.validateFields();
    const isEdit = !!dialog.row?.menuId;
    setSubmitting(true);
    try {
      if (isEdit) {
        await updateMenu({ ...dialog.row, ...values });
        message.success('Updated successfully');
      } else {
        await addMenu(values);
        message.success('Added successfully');
      }
      setDialog({ open: false, title: '' });
      fetch();
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (row: MenuRow) => {
    await delMenu(row.menuId);
    message.success('Deleted successfully');
    fetch();
  };

  const columns: ColumnsType<MenuRow> = [
    { title: 'Menu name', dataIndex: 'menuName', width: 220 },
    {
      title: 'Icon',
      dataIndex: 'icon',
      width: 80,
      align: 'center',
      render: (v) => <MenuIcon icon={v} />
    },
    { title: 'Sort', dataIndex: 'orderNum', width: 80, align: 'center' },
    { title: 'Permission key', dataIndex: 'perms', width: 200, ellipsis: true },
    { title: 'Component path', dataIndex: 'component', width: 220, ellipsis: true },
    {
      title: 'Type',
      dataIndex: 'menuType',
      width: 80,
      align: 'center',
      render: (v: string) => (
        <Tag color={menuTypeTagColor[v]}>{menuTypeLabel[v] || v}</Tag>
      )
    },
    {
      title: 'Status',
      dataIndex: 'status',
      width: 80,
      align: 'center',
      render: (v) => (v === '0' ? 'Active' : 'Disabled')
    },
    {
      title: 'Actions',
      key: '__ops__',
      width: 220,
      fixed: 'right',
      render: (_: any, row: MenuRow) => row.menuId < 0 ? null : (
        <Space size={0} wrap>
          <Auth permission="system:menu:edit">
            <Button type="link" size="small" icon={<EditOutlined />} onClick={() => openEdit(row)}>
              Edit
            </Button>
          </Auth>
          <Auth permission="system:menu:add">
            <Button type="link" size="small" icon={<PlusOutlined />} onClick={() => openAdd(row)}>
              Add
            </Button>
          </Auth>
          <Auth permission="system:menu:remove">
            <Popconfirm title={`Delete menu ${row.menuName}?`} onConfirm={() => handleDelete(row)}>
              <Button type="link" size="small" danger icon={<DeleteOutlined />}>
                Delete
              </Button>
            </Popconfirm>
          </Auth>
        </Space>
      )
    }
  ];

  return (
    <div className="crud-page">
      <PageHeader title="Menu management" desc="Maintain system menus, routes and button permission keys" />
      <Card className="page-card" bordered={false}>
        <Form form={queryForm} layout="inline" onFinish={fetch}>
          <Form.Item name="menuName" label="Menu name">
            <Input placeholder="Enter menu name" allowClear style={{ width: 200 }} />
          </Form.Item>
          <Form.Item name="status" label="Status">
            <Select
              allowClear
              style={{ width: 160 }}
              options={[
                { label: 'Active', value: '0' },
                { label: 'Disabled', value: '1' }
              ]}
              placeholder="Select status"
            />
          </Form.Item>
          <Form.Item>
            <Space>
              <Button type="primary" icon={<SearchOutlined />} htmlType="submit">
                Search
              </Button>
              <Button
                icon={<RedoOutlined />}
                onClick={() => {
                  queryForm.resetFields();
                  fetch();
                }}
              >
                Reset
              </Button>
            </Space>
          </Form.Item>
        </Form>
      </Card>

      <Card className="page-card" bordered={false}>
        <div className="crud-page__toolbar">
          <Space>
            <Radio.Group value={rawTree} onChange={event => { setRawTree(event.target.value); setExpandAll(false); setExpandedKeys([]); }}>
              <Radio.Button value={false}>Navigation categories</Radio.Button>
              <Radio.Button value={true}>All routes and permissions</Radio.Button>
            </Radio.Group>
            <Auth permission="system:menu:add">
              <Button type="primary" icon={<PlusOutlined />} onClick={() => openAdd()}>
                Add
              </Button>
            </Auth>
            <Button
              icon={<SwapOutlined />}
              onClick={() => {
                const next = !expandAll;
                setExpandAll(next);
                setExpandedKeys(next ? collectKeys(displayedRows) : []);
              }}
            >
              Expand/collapse
            </Button>
          </Space>
        </div>
        <Table<MenuRow>
          rowKey={row => row.navigationKey ?? row.menuId}
          columns={columns}
          dataSource={displayedRows}
          loading={loading}
          pagination={false}
          scroll={{ x: 'max-content' }}
          expandable={{
            expandedRowKeys: expandedKeys,
            onExpandedRowsChange: (keys) => setExpandedKeys([...keys])
          }}
        />
      </Card>

      <Modal
        open={dialog.open}
        title={dialog.title}
        onCancel={() => setDialog({ open: false, title: '' })}
        onOk={handleSubmit}
        confirmLoading={submitting}
        width={760}
        destroyOnClose
        maskClosable={false}
      >
        <Form form={editForm} layout="vertical" style={{ marginTop: 12 }}>
          <Row gutter={16}>
            <Col span={24}>
              <Form.Item name="menuType" label="Menu type" rules={[{ required: true }]}>
                <Radio.Group>
                  <Radio.Button value="M">Catalog</Radio.Button>
                  <Radio.Button value="C">Menu</Radio.Button>
                  <Radio.Button value="F">Button</Radio.Button>
                </Radio.Group>
              </Form.Item>
            </Col>
            <Col span={24}>
              <Form.Item name="parentId" label="Parent menu" rules={[{ required: true }]}>
                <TreeSelect
                  treeData={treeOptions}
                  placeholder="Select parent menu"
                  treeDefaultExpandAll
                />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item
                noStyle
                shouldUpdate={(prev, cur) => prev.menuType !== cur.menuType}
              >
                {({ getFieldValue }) =>
                  getFieldValue('menuType') !== 'F' ? (
                    <Form.Item name="icon" label="Menu icon">
                      <IconPicker />
                    </Form.Item>
                  ) : null
                }
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="orderNum" label="Display order" rules={[{ required: true }]}>
                <InputNumber style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="menuName" label="Menu name" rules={[{ required: true }]}>
                <Input maxLength={50} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item
                noStyle
                shouldUpdate={(prev, cur) => prev.menuType !== cur.menuType}
              >
                {({ getFieldValue }) =>
                  getFieldValue('menuType') === 'C' ? (
                    <Form.Item
                      name="routeName"
                      label={<LabelWithTooltip label="Route name" tip="Defaults to the route path; set a custom one if it conflicts, to stay unique" />}
                    >
                      <Input placeholder="Enter route name" />
                    </Form.Item>
                  ) : null
                }
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item
                noStyle
                shouldUpdate={(prev, cur) => prev.menuType !== cur.menuType}
              >
                {({ getFieldValue }) =>
                  getFieldValue('menuType') !== 'F' ? (
                    <Form.Item
                      name="isFrame"
                      label={<LabelWithTooltip label="External link" tip="If yes, the route path must start with http(s)://" />}
                    >
                      <Radio.Group>
                        <Radio value="0">Yes</Radio>
                        <Radio value="1">No</Radio>
                      </Radio.Group>
                    </Form.Item>
                  ) : null
                }
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item
                noStyle
                shouldUpdate={(prev, cur) => prev.menuType !== cur.menuType}
              >
                {({ getFieldValue }) =>
                  getFieldValue('menuType') !== 'F' ? (
                    <Form.Item
                      name="path"
                      label={<LabelWithTooltip label="Route path" tip="Route path to visit, e.g. user" />}
                      rules={[{ required: true, message: 'Route path is required' }]}
                    >
                      <Input placeholder="e.g. user" />
                    </Form.Item>
                  ) : null
                }
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item
                noStyle
                shouldUpdate={(prev, cur) => prev.menuType !== cur.menuType}
              >
                {({ getFieldValue }) =>
                  getFieldValue('menuType') === 'C' ? (
                    <Form.Item
                      name="component"
                      label={<LabelWithTooltip label="Component path" tip="Component path, e.g. system/user/index" />}
                    >
                      <Input placeholder="e.g. system/user/index" />
                    </Form.Item>
                  ) : null
                }
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item
                noStyle
                shouldUpdate={(prev, cur) => prev.menuType !== cur.menuType}
              >
                {({ getFieldValue }) =>
                  getFieldValue('menuType') !== 'M' ? (
                    <Form.Item
                      name="perms"
                      label={<LabelWithTooltip label="Permission string" tip="Permission string, e.g. system:user:list" />}
                    >
                      <Input placeholder="e.g. system:user:list" maxLength={100} />
                    </Form.Item>
                  ) : null
                }
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item
                noStyle
                shouldUpdate={(prev, cur) => prev.menuType !== cur.menuType}
              >
                {({ getFieldValue }) =>
                  getFieldValue('menuType') === 'C' ? (
                    <Form.Item
                      name="query"
                      label={<LabelWithTooltip label="Route parameters" tip='Default parameters passed to the route, e.g. {"id": 1, "name": "ry"}' />}
                    >
                      <Input placeholder='Route parameters, e.g. {"id": 1}' maxLength={255} />
                    </Form.Item>
                  ) : null
                }
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item
                noStyle
                shouldUpdate={(prev, cur) => prev.menuType !== cur.menuType}
              >
                {({ getFieldValue }) =>
                  getFieldValue('menuType') === 'C' ? (
                    <Form.Item
                      name="isCache"
                      label={<LabelWithTooltip label="Cache" tip="If yes, cached by keep-alive; the component name must match" />}
                    >
                      <Radio.Group>
                        <Radio value="0">Cached</Radio>
                        <Radio value="1">Not cached</Radio>
                      </Radio.Group>
                    </Form.Item>
                  ) : null
                }
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item
                noStyle
                shouldUpdate={(prev, cur) => prev.menuType !== cur.menuType}
              >
                {({ getFieldValue }) =>
                  getFieldValue('menuType') !== 'F' ? (
                    <Form.Item
                      name="visible"
                      label={<LabelWithTooltip label="Display status" tip="Hidden routes do not appear in the sidebar but can still be visited" />}
                    >
                      <Radio.Group>
                        <Radio value="0">Show</Radio>
                        <Radio value="1">Hide</Radio>
                      </Radio.Group>
                    </Form.Item>
                  ) : null
                }
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item
                name="status"
                label={<LabelWithTooltip label="Menu status" tip="Disabled routes do not appear in the sidebar and cannot be visited" />}
              >
                <Radio.Group>
                  <Radio value="0">Active</Radio>
                  <Radio value="1">Disabled</Radio>
                </Radio.Group>
              </Form.Item>
            </Col>
          </Row>
        </Form>
      </Modal>
    </div>
  );
}
