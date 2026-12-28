import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Alert,
  Button,
  Card,
  Descriptions,
  Empty,
  Form,
  Input,
  InputNumber,
  Modal,
  Select,
  Space,
  Spin,
  Table,
  Tag,
  Typography,
  Upload,
  message
} from 'antd';
import {
  DeleteOutlined,
  EditOutlined,
  EyeOutlined,
  PlusOutlined,
  ReloadOutlined,
  UploadOutlined
} from '@ant-design/icons';
import { useAuth } from '@/hooks/useAuth';
import { getToken } from '@/utils/auth';
import {
  listCanvasModels,
  listCanvasModelCategories,
  previewCanvasModel,
  editCanvasModel,
  removeCanvasModel,
  saveCanvasModelCategory,
  uploadCanvasModel,
  type CanvasLibraryModel,
  type CanvasModelCategory,
  type CanvasModelEdit,
  type CanvasModelQuery
} from '@/api/aid/canvasModels';
import ModelPreview, { type PreparedModel } from './ModelPreview';
import { MAX_MODEL_BYTES } from './glbPreview';

const labels = { DRAFT: 'Draft', PUBLISHED: 'Published', DISABLED: 'Disabled' };
const colors = { DRAFT: 'default', PUBLISHED: 'green', DISABLED: 'orange' };
const failure = (error: unknown) => (error instanceof Error ? error.message : 'Operation failed. Please try again later');
const editInput = (row: CanvasLibraryModel): CanvasModelEdit => ({
  id: row.id,
  revision: row.revision,
  name: row.name,
  categoryId: row.categoryId,
  tags: row.tags ?? '',
  status: row.status
});

export default function CanvasModelsPage() {
  const { hasPermi } = useAuth(),
    token = getToken();
  const canList = hasPermi('aid:canvasModel:list'),
    canQuery = hasPermi('aid:canvasModel:query');
  const canAdd = hasPermi('aid:canvasModel:add'),
    canEdit = hasPermi('aid:canvasModel:edit'),
    canRemove = hasPermi('aid:canvasModel:remove');
  const [rows, setRows] = useState<CanvasLibraryModel[]>([]),
    [categories, setCategories] = useState<CanvasModelCategory[]>([]);
  const [query, setQuery] = useState<CanvasModelQuery>({ pageNum: 1, pageSize: 20 });
  const [loading, setLoading] = useState(false),
    [error, setError] = useState(''),
    [reload, setReload] = useState(0);
  const [saving, setSaving] = useState(false),
    writeLock = useRef(false),
    mounted = useRef(true),
    listEpoch = useRef(0);
  const [searchForm] = Form.useForm(),
    [editForm] = Form.useForm(),
    [uploadForm] = Form.useForm(),
    [categoryForm] = Form.useForm();
  const [editing, setEditing] = useState<CanvasLibraryModel | null>(null);
  const [uploading, setUploading] = useState<{ modelId?: string; name?: string; categoryId?: string } | null>(null);
  const [file, setFile] = useState<File | null>(null),
    [prepared, setPrepared] = useState<PreparedModel | null>(null);
  const [categoryOpen, setCategoryOpen] = useState(false),
    [categoryEditing, setCategoryEditing] = useState<CanvasModelCategory | null>(null);
  const [preview, setPreview] = useState<{ row: CanvasLibraryModel; file?: Blob; error?: string } | null>(null);
  const previewRequest = useRef<AbortController | null>(null),
    previewEpoch = useRef(0);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      previewRequest.current?.abort();
    };
  }, []);
  useEffect(() => {
    const epoch = ++listEpoch.current;
    setRows([]);
    setCategories([]);
    setError('');
    setEditing(null);
    setUploading(null);
    setFile(null);
    setPrepared(null);
    setPreview(null);
    previewRequest.current?.abort();
    previewEpoch.current++;
    if (!canList) return;
    setLoading(true);
    void Promise.all([listCanvasModels(query), listCanvasModelCategories()])
      .then(([models, groups]) => {
        if (
          mounted.current &&
          epoch === listEpoch.current &&
          token === getToken() &&
          hasPermi('aid:canvasModel:list')
        ) {
          setRows(models);
          setCategories(groups.filter((category) => category.status !== 'DELETED'));
        }
      })
      .catch((reason) => {
        if (mounted.current && epoch === listEpoch.current && token === getToken()) setError(failure(reason));
      })
      .finally(() => {
        if (mounted.current && epoch === listEpoch.current) setLoading(false);
      });
  }, [canList, hasPermi, query, reload, token]);
  useEffect(() => {
    if (!canQuery) {
      previewRequest.current?.abort();
      previewEpoch.current++;
      setPreview(null);
    }
  }, [canQuery]);

  const perform = async (permission: string, action: (guard: () => void) => Promise<unknown>) => {
    if (writeLock.current || !hasPermi(permission)) return;
    const identity = getToken();
    writeLock.current = true;
    setSaving(true);
    const guard = () => {
      if (!mounted.current || identity !== getToken() || !hasPermi(permission))
        throw new Error('Login identity or permission changed. Please try again');
    };
    try {
      guard();
      await action(guard);
      guard();
      if (mounted.current && identity === getToken()) {
        message.success('Operation successful');
        setReload((value) => value + 1);
      }
    } catch (reason) {
      if (
        mounted.current &&
        identity === getToken() &&
        !(reason && typeof reason === 'object' && 'errorFields' in reason)
      )
        message.error(failure(reason));
    } finally {
      writeLock.current = false;
      if (mounted.current) setSaving(false);
    }
  };
  const openUpload = (row?: CanvasLibraryModel) => {
    if (!hasPermi('aid:canvasModel:add') || writeLock.current) return;
    setUploading(row ? { modelId: row.modelId, name: row.name, categoryId: row.categoryId } : {});
    setFile(null);
    setPrepared(null);
    uploadForm.resetFields();
    uploadForm.setFieldsValue({ name: row?.name ?? '', categoryId: row?.categoryId });
  };
  const openPreview = async (row: CanvasLibraryModel) => {
    if (!hasPermi('aid:canvasModel:query')) return;
    const epoch = ++previewEpoch.current,
      identity = getToken();
    previewRequest.current?.abort();
    const controller = new AbortController();
    previewRequest.current = controller;
    setPreview({ row });
    try {
      const descriptor = await previewCanvasModel(row.id);
      if (
        controller.signal.aborted ||
        epoch !== previewEpoch.current ||
        identity !== getToken() ||
        !hasPermi('aid:canvasModel:query')
      )
        return;
      if (descriptor.id !== row.id) throw new Error('Model version changed. Reopen it');
      const url = new URL(descriptor.fileUrl, window.location.href);
      if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password)
        throw new Error('Invalid model preview URL');
      const response = await fetch(url, { signal: controller.signal, credentials: 'omit' });
      if (!response.ok) throw new Error('Failed to read model. Reopen the preview');
      if (Number(response.headers.get('content-length')) > MAX_MODEL_BYTES)
        throw new Error('The model exceeds the browser preview size limit');
      const content = await response.blob();
      if (
        !controller.signal.aborted &&
        mounted.current &&
        epoch === previewEpoch.current &&
        identity === getToken() &&
        hasPermi('aid:canvasModel:query')
      )
        setPreview({ row, file: content });
    } catch (reason) {
      if (!controller.signal.aborted && mounted.current && epoch === previewEpoch.current && identity === getToken())
        setPreview({ row, error: failure(reason) });
    }
  };
  const closePreview = () => {
    previewEpoch.current++;
    previewRequest.current?.abort();
    setPreview(null);
  };
  const activeCategories = categories.filter((category) => category.status === 'ACTIVE');
  const preparedCallback = useCallback((value: PreparedModel | null) => setPrepared(value), []);

  if (!canList) return <Alert type="warning" showIcon message="This account has no model library view permission" />;
  return (
    <Card
      title="Canvas model library"
      extra={
        <Space wrap>
          {canEdit && <Button onClick={() => setCategoryOpen(true)}>Manage categories</Button>}
          {canAdd && (
            <Button type="primary" icon={<PlusOutlined />} disabled={saving} onClick={() => openUpload()}>
              Upload GLB model
            </Button>
          )}
        </Space>
      }
    >
      <Typography.Paragraph type="secondary">
        Original size and preview image are parsed automatically after upload, saved as draft. Published versions can be chosen in the canvas model library; replacing the file creates a new version.
      </Typography.Paragraph>
      <Form
        form={searchForm}
        layout="inline"
        onFinish={(values) =>
          setQuery({
            ...query,
            pageNum: 1,
            keyword: values.keyword?.trim() || undefined,
            categoryId: values.categoryId
          })
        }
        style={{ gap: 12, marginBottom: 16 }}
      >
        <Form.Item name="keyword" label="Name or tag">
          <Input allowClear maxLength={100} placeholder="Search models" />
        </Form.Item>
        <Form.Item name="categoryId" label="Category">
          <Select
            allowClear
            placeholder="All categories"
            style={{ width: 180 }}
            options={categories.map((category) => ({ value: category.id, label: category.name }))}
          />
        </Form.Item>
        <Form.Item>
          <Space>
            <Button htmlType="submit" type="primary" loading={loading}>
              Search
            </Button>
            <Button icon={<ReloadOutlined />} disabled={loading} onClick={() => setReload((value) => value + 1)}>
              Refresh
            </Button>
          </Space>
        </Form.Item>
      </Form>
      {error && <Alert showIcon type="error" message={error} style={{ marginBottom: 16 }} />}
      <Table<CanvasLibraryModel>
        rowKey="id"
        dataSource={rows}
        loading={loading}
        pagination={false}
        scroll={{ x: 1050 }}
        locale={{ emptyText: <Empty description="No models. Adjust filters or upload a GLB file" /> }}
        columns={[
          {
            title: 'Model',
            dataIndex: 'name',
            width: 220,
            render: (name: string, row) => (
              <>
                <Typography.Text strong>{name}</Typography.Text>
                <div>
                  <Typography.Text type="secondary">Version {row.versionNo}</Typography.Text>
                </div>
              </>
            )
          },
          {
            title: 'Category',
            dataIndex: 'categoryName',
            width: 130,
            render: (name, row) =>
              name || categories.find((category) => category.id === row.categoryId)?.name || 'Uncategorized'
          },
          { title: 'Tags', dataIndex: 'tags', width: 200, ellipsis: true },
          {
            title: 'File size',
            dataIndex: 'fileSize',
            width: 110,
            render: (value) => `${(Number(value) / 1024 / 1024).toFixed(2)} MiB`
          },
          {
            title: 'Status',
            dataIndex: 'status',
            width: 100,
            render: (value: CanvasLibraryModel['status']) => <Tag color={colors[value]}>{labels[value] || value}</Tag>
          },
          { title: 'Created at', dataIndex: 'createTime', width: 180 },
          {
            title: 'Actions',
            fixed: 'right',
            hidden: !(canQuery || canEdit || canAdd || canRemove),
            width: 290,
            render: (_, row) => (
              <Space wrap size={4}>
                {canQuery && (
                  <Button size="small" type="link" icon={<EyeOutlined />} onClick={() => void openPreview(row)}>
                    Preview
                  </Button>
                )}
                {canEdit && (
                  <Button
                    size="small"
                    type="link"
                    icon={<EditOutlined />}
                    disabled={saving}
                    onClick={() => {
                      setEditing(row);
                      editForm.setFieldsValue(editInput(row));
                    }}
                  >
                    Edit
                  </Button>
                )}
                {canAdd && (
                  <Button size="small" type="link" disabled={saving} onClick={() => openUpload(row)}>
                    Replace file
                  </Button>
                )}
                {canRemove && (
                  <Button
                    size="small"
                    type="link"
                    danger
                    icon={<DeleteOutlined />}
                    disabled={saving}
                    onClick={() =>
                      Modal.confirm({
                        title: `Delete “${row.name}” version ${row.versionNo}?`,
                        content: 'Versions referenced by projects cannot be deleted; disable instead.',
                        okText: 'Delete',
                        okButtonProps: { danger: true },
                        cancelText: 'Cancel',
                        onOk: () => perform('aid:canvasModel:remove', () => removeCanvasModel(editInput(row)))
                      })
                    }
                  >
                    Delete
                  </Button>
                )}
              </Space>
            )
          }
        ]}
      />
      <Space wrap style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 16 }}>
        <Typography.Text>
          Page  {query.pageNum}  · this page  {rows.length}  items
        </Typography.Text>
        <Button
          disabled={loading || query.pageNum <= 1}
          onClick={() => setQuery({ ...query, pageNum: query.pageNum - 1 })}
        >
          Previous page
        </Button>
        <Button
          disabled={loading || rows.length < query.pageSize || query.pageNum >= 10000}
          onClick={() => setQuery({ ...query, pageNum: query.pageNum + 1 })}
        >
          Next page
        </Button>
      </Space>
      <Modal
        title="Edit model"
        open={!!editing && canEdit}
        confirmLoading={saving}
        onCancel={() => {
          if (!saving) setEditing(null);
        }}
        destroyOnClose
        onOk={() =>
          void perform('aid:canvasModel:edit', async (guard) => {
            const values = await editForm.validateFields();
            if (!editing) return;
            guard();
            await editCanvasModel({ ...editInput(editing), ...values });
            guard();
            setEditing(null);
          })
        }
      >
        <Form form={editForm} layout="vertical">
          <Form.Item
            name="name"
            label="Model name"
            rules={[{ required: true, whitespace: true, message: 'Enter a model name' }]}
          >
            <Input maxLength={100} />
          </Form.Item>
          <Form.Item name="categoryId" label="Category" rules={[{ required: true, message: 'Select a category' }]}>
            <Select
              options={categories.map((category) => ({
                value: category.id,
                label: `${category.name}${category.status === 'DISABLED' ? ' (disabled)' : ''}`
              }))}
            />
          </Form.Item>
          <Form.Item name="tags" label="Tags">
            <Input maxLength={500} placeholder="Comma-separated tags" />
          </Form.Item>
          <Form.Item name="status" label="Status" rules={[{ required: true }]}>
            <Select options={Object.entries(labels).map(([value, label]) => ({ value, label }))} />
          </Form.Item>
        </Form>
      </Modal>
      <Modal
        title={uploading?.modelId ? 'Replace GLB file (creates a new version)' : 'Upload GLB model'}
        open={!!uploading && canAdd}
        width={720}
        confirmLoading={saving}
        okText="Save draft"
        okButtonProps={{ disabled: !file || !prepared }}
        onCancel={() => {
          if (!saving) {
            setUploading(null);
            setFile(null);
            setPrepared(null);
          }
        }}
        destroyOnClose
        onOk={() =>
          void perform('aid:canvasModel:add', async (guard) => {
            const values = await uploadForm.validateFields();
            if (!file || !prepared || !uploading) throw new Error('Wait for model preview and thumbnail generation');
            guard();
            await uploadCanvasModel({ ...values, modelId: uploading.modelId, file, thumbnail: prepared.thumbnail });
            guard();
            setUploading(null);
            setFile(null);
            setPrepared(null);
          })
        }
      >
        <Form form={uploadForm} layout="vertical">
          <Form.Item
            name="name"
            label="Model name"
            rules={[{ required: true, whitespace: true, message: 'Enter a model name' }]}
          >
            <Input maxLength={100} />
          </Form.Item>
          <Form.Item name="categoryId" label="Category" rules={[{ required: true, message: 'Select an enabled category' }]}>
            <Select options={activeCategories.map((category) => ({ value: category.id, label: category.name }))} />
          </Form.Item>
          <Form.Item
            label="GLB file"
            required
            extra="Only GLB 2.0 files with fully embedded resources, up to 20 MiB. Size and preview are generated automatically."
          >
            <Upload
              accept=".glb,model/gltf-binary"
              maxCount={1}
              disabled={saving}
              fileList={file ? [{ uid: 'model', name: file.name, status: 'done' }] : []}
              onRemove={() => {
                setFile(null);
                setPrepared(null);
                return true;
              }}
              beforeUpload={(value) => {
                if (!value.name.toLowerCase().endsWith('.glb') || value.size > MAX_MODEL_BYTES || !value.size) {
                  message.error('Select a GLB file of at most 20 MiB');
                  return Upload.LIST_IGNORE;
                }
                setPrepared(null);
                setFile(value);
                return false;
              }}
            >
              <Button icon={<UploadOutlined />}>Choose GLB file</Button>
            </Upload>
          </Form.Item>
        </Form>
        {file && <ModelPreview file={file} onPrepared={preparedCallback} />}
        {!activeCategories.length && (
          <Alert type="warning" showIcon message="No enabled categories; add one in category management first" />
        )}
      </Modal>
      <Modal
        title="Model preview"
        open={!!preview && canQuery}
        width={760}
        footer={null}
        onCancel={closePreview}
        destroyOnClose
      >
        {preview?.error ? (
          <Alert type="error" showIcon message={preview.error} />
        ) : preview?.file ? (
          <ModelPreview file={preview.file} />
        ) : (
          <Spin tip="Reading model">
            <div style={{ height: 100 }} />
          </Spin>
        )}
        {preview && (
          <Descriptions
            size="small"
            column={2}
            style={{ marginTop: 16 }}
            items={[
              { key: 'name', label: 'Name', children: preview.row.name },
              { key: 'version', label: 'Version', children: preview.row.versionNo },
              { key: 'status', label: 'Status', children: labels[preview.row.status] },
              {
                key: 'category',
                label: 'Category',
                children:
                  preview.row.categoryName ||
                  categories.find((category) => category.id === preview.row.categoryId)?.name
              }
            ]}
          />
        )}
      </Modal>
      <Modal
        title="Model category"
        open={categoryOpen && canEdit}
        onCancel={() => {
          if (!saving) {
            setCategoryOpen(false);
            setCategoryEditing(null);
          }
        }}
        footer={null}
        width={680}
      >
        <Button
          icon={<PlusOutlined />}
          style={{ marginBottom: 12 }}
          disabled={saving}
          onClick={() => {
            setCategoryEditing({ id: '', name: '', status: 'ACTIVE', sortOrder: 0 });
            categoryForm.setFieldsValue({ name: '', status: 'ACTIVE', sortOrder: 0 });
          }}
        >
          Add category
        </Button>
        <Table<CanvasModelCategory>
          size="small"
          pagination={false}
          rowKey="id"
          dataSource={categories}
          columns={[
            { title: 'Category', dataIndex: 'name' },
            { title: 'Sort', dataIndex: 'sortOrder' },
            { title: 'Status', dataIndex: 'status', render: (value) => (value === 'ACTIVE' ? 'Enabled' : 'Disabled') },
            {
              title: 'Actions',
              render: (_, category) => (
                <Button
                  type="link"
                  size="small"
                  disabled={saving}
                  onClick={() => {
                    setCategoryEditing(category);
                    categoryForm.setFieldsValue(category);
                  }}
                >
                  Edit
                </Button>
              )
            }
          ]}
        />
        {categoryEditing && (
          <Form
            form={categoryForm}
            layout="vertical"
            style={{ marginTop: 16 }}
            onFinish={(values) =>
              void perform('aid:canvasModel:edit', async (guard) => {
                guard();
                await saveCanvasModelCategory({ ...values, ...(categoryEditing.id ? { id: categoryEditing.id } : {}) });
                guard();
                setCategoryEditing(null);
              })
            }
          >
            <Form.Item
              name="name"
              label="Category name"
              rules={[{ required: true, whitespace: true, message: 'Enter a category name' }]}
            >
              <Input maxLength={50} />
            </Form.Item>
            <Form.Item name="sortOrder" label="Sort" rules={[{ required: true }]}>
              <InputNumber min={0} max={10000} precision={0} />
            </Form.Item>
            <Form.Item name="status" label="Status" rules={[{ required: true }]}>
              <Select
                options={[
                  { value: 'ACTIVE', label: 'Enabled' },
                  { value: 'DISABLED', label: 'Disabled' },
                  ...(categoryEditing.id ? [{ value: 'DELETED', label: 'Delete (not allowed while models reference it)' }] : [])
                ]}
              />
            </Form.Item>
            <Button htmlType="submit" type="primary" loading={saving}>
              Save category
            </Button>
          </Form>
        )}
      </Modal>
    </Card>
  );
}
