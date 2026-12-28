import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert, Button, Card, Col, Empty, Form, Input, List, Popconfirm, Row, Select, Space,
  Switch, Tabs, Tag, Typography
} from 'antd';
import { ArrowDownOutlined, ArrowUpOutlined, DeleteOutlined, PlusOutlined } from '@ant-design/icons';
import {
  isSafeReferencePath, MAX_REFERENCE_PATH_LENGTH, MAX_RESOURCE_BYTES,
  MAX_RESOURCE_TOTAL_BYTES, utf8ByteLength
} from './skillPackageUtils';
import StructuredValueEditor from './StructuredValueEditor';

export interface EditableSkillResource {
  id?: string | number;
  resourceKey: string;
  filePath: string;
  resourceType: string;
  mimeType: string;
  content: string;
  routeJson: string;
  objectKey?: string;
  contentDigest?: string;
  sizeBytes?: number;
}

interface SkillResourceEditorProps {
  value?: EditableSkillResource[];
  onChange?: (value: EditableSkillResource[]) => void;
  disabled?: boolean;
}

type RouteConfig = Record<string, unknown> & {
  always?: boolean;
  operations?: string[];
  keywords?: string[];
};

function parseRoute(value?: string): { route?: RouteConfig; error?: string } {
  if (!value?.trim()) return { route: {} };
  try {
    const parsed = JSON.parse(value) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { error: 'Route config root must be a JSON object' };
    }
    return { route: parsed as RouteConfig };
  } catch {
    return { error: 'Route config is not valid JSON' };
  }
}

function stringArray(value: unknown) {
  return Array.isArray(value)
    ? value.map(String).map((item) => item.trim()).filter(Boolean)
    : [];
}

function nextResourceKey(resources: EditableSkillResource[]) {
  let index = resources.length + 1;
  while (resources.some((item) => item.resourceKey === `reference-${index}`)) index += 1;
  return `reference-${index}`;
}

/** 编辑草稿包中的 Markdown 资源和确定性路由；摘要与对象路径仅作只读参考。 */
export default function SkillResourceEditor({ value, onChange, disabled }: SkillResourceEditorProps) {
  const resources = useMemo(() => value || [], [value]);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [sizeError, setSizeError] = useState('');
  const selected = resources[selectedIndex];
  const routeResult = useMemo(() => parseRoute(selected?.routeJson), [selected?.routeJson]);
  const resourceSizes = useMemo(() => resources.map((item) => utf8ByteLength(item.content || '')), [resources]);
  const selectedBytes = resourceSizes[selectedIndex] || 0;
  const totalBytes = resourceSizes.reduce((sum, size) => sum + size, 0);
  const oversizedIndex = resourceSizes.findIndex((size) => size > MAX_RESOURCE_BYTES);
  const contentLimitError = oversizedIndex >= 0
    ? `Resource ${oversizedIndex + 1} content cannot exceed 100 KiB (UTF-8)`
    : totalBytes > MAX_RESOURCE_TOTAL_BYTES ? 'Total resource content cannot exceed 512 KiB (UTF-8)' : undefined;

  useEffect(() => {
    if (resources.length === 0) setSelectedIndex(0);
    else if (selectedIndex >= resources.length) setSelectedIndex(resources.length - 1);
  }, [resources.length, selectedIndex]);

  useEffect(() => { setSizeError(''); }, [selectedIndex]);

  const updateResource = (patch: Partial<EditableSkillResource>) => {
    if (!selected) return;
    const next = [...resources];
    next[selectedIndex] = { ...selected, ...patch };
    onChange?.(next);
  };
  const updateContent = (content: string) => {
    if (!selected) return;
    const nextBytes = utf8ByteLength(content);
    const nextTotalBytes = totalBytes - selectedBytes + nextBytes;
    if (nextBytes > MAX_RESOURCE_BYTES && nextBytes >= selectedBytes) {
      setSizeError('A single resource cannot exceed 100 KiB (UTF-8)');
      return;
    }
    if (nextTotalBytes > MAX_RESOURCE_TOTAL_BYTES && nextTotalBytes >= totalBytes) {
      setSizeError('Total resource content cannot exceed 512 KiB (UTF-8)');
      return;
    }
    setSizeError('');
    updateResource({ content });
  };
  const updateRoute = (mutator: (route: RouteConfig) => void) => {
    if (!routeResult.route) return;
    const next = JSON.parse(JSON.stringify(routeResult.route)) as RouteConfig;
    mutator(next);
    updateResource({ routeJson: JSON.stringify(next) });
  };
  const addResource = () => {
    const resourceKey = nextResourceKey(resources);
    const next = [...resources, {
      resourceKey,
      filePath: `references/${resourceKey}.md`,
      resourceType: 'REFERENCE',
      mimeType: 'text/markdown',
      content: '',
      routeJson: '{}'
    }];
    onChange?.(next);
    setSelectedIndex(next.length - 1);
  };
  const removeResource = () => {
    if (!selected) return;
    onChange?.(resources.filter((_, index) => index !== selectedIndex));
    setSelectedIndex(Math.max(0, selectedIndex - 1));
  };
  const moveResource = (offset: -1 | 1) => {
    const targetIndex = selectedIndex + offset;
    if (!selected || targetIndex < 0 || targetIndex >= resources.length) return;
    const next = [...resources];
    [next[selectedIndex], next[targetIndex]] = [next[targetIndex], next[selectedIndex]];
    onChange?.(next);
    setSelectedIndex(targetIndex);
  };
  const duplicateKey = !!selected?.resourceKey
    && resources.some((item, index) => index !== selectedIndex && item.resourceKey === selected.resourceKey);

  return <Row gutter={[16, 16]}>
    <Col xs={24} md={8}>
      <Card size="small" title={`Resources (${resources.length})`} extra={!disabled && <Space size={0}>
        <Button type="text" aria-label="Move resource up" disabled={!selected || selectedIndex === 0}
          icon={<ArrowUpOutlined />} onClick={() => moveResource(-1)} />
        <Button type="text" aria-label="Move resource down" disabled={!selected || selectedIndex === resources.length - 1}
          icon={<ArrowDownOutlined />} onClick={() => moveResource(1)} />
        <Button type="text" icon={<PlusOutlined />} disabled={resources.length >= 64}
          onClick={addResource}>Add</Button>
      </Space>}>
        <Alert style={{ marginBottom: 8 }} type="info" showIcon message="Earlier rules take priority"
          description="Matched in current order at runtime; at most 4 injected." />
        {resources.length === 0 ? <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="No resources" /> : <List
          size="small"
          dataSource={resources}
          renderItem={(item, index) => <List.Item onClick={() => setSelectedIndex(index)}
            style={{ cursor: 'pointer', paddingInline: 8,
              background: index === selectedIndex ? 'var(--ant-color-primary-bg)' : undefined }}>
            <Space direction="vertical" size={0} style={{ minWidth: 0 }}>
              <Typography.Text strong={index === selectedIndex} ellipsis>{item.resourceKey || 'Unnamed resource'}</Typography.Text>
              <Space size={4}><Tag bordered={false}>{item.resourceType || 'REFERENCE'}</Tag>
                {parseRoute(item.routeJson).error && <Tag color="error">Route error</Tag>}</Space>
            </Space>
          </List.Item>}
        />}
      </Card>
    </Col>
    <Col xs={24} md={16}>
      {!selected ? <Card><Empty description="Select or add a resource" /></Card> : <Card size="small"
        title={selected.resourceKey || 'Unnamed resource'} extra={!disabled && <Popconfirm
          title="Remove this resource from the draft?" onConfirm={removeResource}>
          <Button danger type="text" icon={<DeleteOutlined />}>Remove</Button>
        </Popconfirm>}>
        <Row gutter={12}>
          <Col xs={24} md={12}><Form.Item label="Resource key" required validateStatus={duplicateKey ? 'error' : undefined}
            help={duplicateKey ? 'Resource key must be unique' : undefined}>
            <Input disabled={disabled} value={selected.resourceKey} maxLength={100}
              onChange={(event) => updateResource({ resourceKey: event.target.value.trim() })} />
          </Form.Item></Col>
          <Col xs={24} md={6}><Form.Item label="Resource type" required><Select disabled={disabled}
            value={selected.resourceType} options={[
              { label: 'Reference material', value: 'REFERENCE' },
              { label: 'Documentation', value: 'INSTRUCTION' }
            ]} onChange={(resourceType) => updateResource({ resourceType })} /></Form.Item></Col>
          <Col xs={24} md={6}><Form.Item label="MIME type" required><Select disabled={disabled}
            value={selected.mimeType} options={[
              { label: 'Markdown', value: 'text/markdown' }, { label: 'Text only', value: 'text/plain' }
            ]} onChange={(mimeType) => updateResource({ mimeType })} /></Form.Item></Col>
        </Row>
        <Form.Item label="Logical file path" required
          validateStatus={!isSafeReferencePath(selected.filePath) ? 'error' : undefined}
          help="Can only be saved to a safe lowercase relative path under references/ of at most 192 characters; extension is determined by MIME type.">
          <Input disabled={disabled} value={selected.filePath} maxLength={MAX_REFERENCE_PATH_LENGTH}
            onChange={(event) => updateResource({ filePath: event.target.value.trim() })} />
        </Form.Item>
        {(selected.objectKey || selected.contentDigest) && <Alert style={{ marginBottom: 12 }} type="info" showIcon
          message="Published resource index (read-only)" description={<Space direction="vertical" size={0}>
            {selected.objectKey && <Typography.Text copyable>{selected.objectKey}</Typography.Text>}
            {selected.contentDigest && <Typography.Text type="secondary" copyable>{selected.contentDigest}</Typography.Text>}
          </Space>} />}
        <Tabs items={[
          {
            key: 'content', label: 'Markdown content', children: <>
              <Input.TextArea disabled={disabled} value={selected.content} rows={20} showCount maxLength={102400}
                placeholder="Enter Markdown content validated and published with the draft"
                onChange={(event) => updateContent(event.target.value)} />
              {(sizeError || contentLimitError) && <Alert style={{ marginTop: 8 }} type="error" showIcon
                message={sizeError || contentLimitError} />}
              <Space wrap style={{ marginTop: 8 }}>
                <Typography.Text type={selectedBytes > MAX_RESOURCE_BYTES ? 'danger' : 'secondary'}>
                  Current: {(selectedBytes / 1024).toFixed(1)} / 100 KiB
                </Typography.Text>
                <Typography.Text type={totalBytes > MAX_RESOURCE_TOTAL_BYTES ? 'danger' : 'secondary'}>
                  Total: {(totalBytes / 1024).toFixed(1)} / 512 KiB
                </Typography.Text>
                <Typography.Text type="secondary">Computed in UTF-8 bytes; server publish validation remains authoritative.</Typography.Text>
              </Space>
            </>
          },
          {
            key: 'route', label: 'Routing rules', children: <Space direction="vertical" size={12} style={{ width: '100%' }}>
              {routeResult.error && <Alert type="error" showIcon message={routeResult.error}
                description="Invalid historical route data. Have an admin fix the raw data first." />}
              <Space><Typography.Text>Always load</Typography.Text><Switch disabled={disabled || !routeResult.route}
                checked={routeResult.route?.always === true} onChange={(always) => updateRoute((route) => {
                  if (always) route.always = true;
                  else delete route.always;
                })} /></Space>
              <Form.Item label="Operation match" tooltip="e.g. CREATE, REWRITE, REPAIR">
                <Select mode="tags" disabled={disabled || !routeResult.route}
                  value={stringArray(routeResult.route?.operations)} tokenSeparators={[',']}
                  onChange={(operations) => updateRoute((route) => {
                    if (operations.length) route.operations = operations;
                    else delete route.operations;
                  })} />
              </Form.Item>
              <Form.Item label="Keyword match" tooltip="Loaded when operation or intent text hits any keyword">
                <Select mode="tags" disabled={disabled || !routeResult.route}
                  value={stringArray(routeResult.route?.keywords)} tokenSeparators={[',']}
                  onChange={(keywords) => updateRoute((route) => {
                    if (keywords.length) route.keywords = keywords;
                    else delete route.keywords;
                  })} />
              </Form.Item>
              <Form.Item label="Other route fields" extra="Legacy extension fields are kept with their types and saved together with the shortcut rules above after editing.">
                <StructuredValueEditor objectOnly disabled={disabled} value={selected.routeJson}
                  onChange={(routeJson) => updateResource({ routeJson })} />
              </Form.Item>
            </Space>
          }
        ]} />
      </Card>}
    </Col>
  </Row>;
}
