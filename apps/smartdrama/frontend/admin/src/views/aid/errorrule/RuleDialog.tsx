import React, { useEffect } from 'react'
import { Alert, Col, Form, Input, InputNumber, Modal, Row, Select, Switch, Tag } from 'antd'
import {
  ApiOutlined,
  CodeOutlined,
  ExclamationCircleOutlined,
  FontColorsOutlined,
  PartitionOutlined
} from '@ant-design/icons'
import { ProviderErrorRule, TaskErrorCodeOption } from '@/api/aid/errorrule'
import './style.less'

interface ProviderItem {
  providerCode: string
  providerName: string
}
interface ModelItem {
  modelCode: string
  modelName: string
  providerCode?: string
}

interface Props {
  open: boolean
  editing: ProviderErrorRule | null
  errorCodes: TaskErrorCodeOption[]
  providers: ProviderItem[]
  models: ModelItem[]
  onCancel: () => void
  onSave: (values: ProviderErrorRule) => Promise<void> | void
}

const MATCH_TYPE_OPTIONS: {
  value: ProviderErrorRule['matchType']
  label: string
  icon: React.ReactNode
  placeholder: string
  desc: string
}[] = [
  {
    value: 'HTTP_STATUS',
    label: 'HTTP status code',
    icon: <ApiOutlined />,
    placeholder: 'Comma separated, ranges allowed, e.g. 401,500-504',
    desc: 'Match by exact HTTP code or range'
  },
  {
    value: 'CODE',
    label: 'Numeric code',
    icon: <CodeOutlined />,
    placeholder: 'Comma separated, e.g. 50411,50412,50413',
    desc: 'Extracts the full numeric code from the error body; must not be adjacent to digits'
  },
  {
    value: 'KEYWORD',
    label: 'Keyword',
    icon: <FontColorsOutlined />,
    placeholder: 'Comma separated, e.g. timeout,timed out',
    desc: 'Matches if any keyword hits (case-insensitive by default)'
  },
  {
    value: 'REGEX',
    label: 'Regex',
    icon: <ExclamationCircleOutlined />,
    placeholder: 'Java regex literal, e.g. 余额不足|insufficient.+balance',
    desc: 'Regex compilability is checked before saving'
  },
  {
    value: 'JSON_PATH',
    label: 'JSON path',
    icon: <PartitionOutlined />,
    placeholder: 'Keyword (used with the field path below), e.g. RATE_LIMIT_EXCEEDED',
    desc: 'Take the value from the raw JSON, then match keywords'
  }
]

export default function RuleDialog({ open, editing, errorCodes, providers, models, onCancel, onSave }: Props) {
  const [form] = Form.useForm()

  useEffect(() => {
    if (open && editing) {
      form.resetFields()
      form.setFieldsValue({
        ...editing,
        caseSensitive: editing.caseSensitive === 1,
        enabled: editing.enabled !== 0
      })
    }
  }, [open, editing, form])

  const handleOk = async () => {
    const values = await form.validateFields()
    const payload: ProviderErrorRule = {
      ...editing,
      ...values,
      caseSensitive: values.caseSensitive ? 1 : 0,
      enabled: values.enabled ? 1 : 0
    }
    await onSave(payload)
  }

  const matchType = Form.useWatch('matchType', form)
  const currentOpt = MATCH_TYPE_OPTIONS.find((o) => o.value === matchType)

  return (
    <Modal
      open={open}
      title={editing?.id ? (editing.isBuiltin === 1 ? 'View built-in rule' : 'Edit rule') : 'New rule'}
      width={820}
      onCancel={onCancel}
      onOk={handleOk}
      destroyOnClose
      okButtonProps={{ disabled: editing?.isBuiltin === 1 }}
      className="rule-dialog"
    >
      {editing?.isBuiltin === 1 && (
        <Alert
          showIcon
          type="info"
          message="Built-in rules can only be disabled, not edited/deleted"
          style={{ marginBottom: 16 }}
        />
      )}
      <Form form={form} layout="vertical" disabled={editing?.isBuiltin === 1}>
        <Row gutter={16}>
          <Col span={12}>
            <Form.Item
              name="ruleName"
              label="Rule name"
              rules={[{ required: true, message: 'Enter a rule name' }]}
            >
              <Input placeholder="e.g. Volcano Ark content safety block" maxLength={128} />
            </Form.Item>
          </Col>
          <Col span={6}>
            <Form.Item
              name="priority"
              label="Priority"
              tooltip="Lower numbers match first"
            >
              <InputNumber min={1} max={1000} style={{ width: '100%' }} />
            </Form.Item>
          </Col>
          <Col span={6}>
            <Form.Item label=" " colon={false}>
              <Form.Item name="enabled" valuePropName="checked" noStyle>
                <Switch checkedChildren="Enabled" unCheckedChildren="Disabled" />
              </Form.Item>
            </Form.Item>
          </Col>
        </Row>

        <Row gutter={16}>
          <Col span={12}>
            <Form.Item name="providerCode" label="Vendor" tooltip="Empty applies to all vendors">
              <Select
                allowClear
                showSearch
                placeholder="Select vendor (empty = global)"
                optionFilterProp="label"
                onChange={() => form.setFieldValue('modelCode', undefined)}
                options={providers.map((p) => ({
                  value: p.providerCode,
                  label: `${p.providerName} (${p.providerCode})`
                }))}
              />
            </Form.Item>
          </Col>
          <Col span={12}>
            <Form.Item shouldUpdate noStyle>
              {() => {
                const pc = form.getFieldValue('providerCode')
                const filtered = pc ? models.filter((m) => m.providerCode === pc) : models
                return (
                  <Form.Item name="modelCode" label="Model" tooltip="Empty applies to all models of this vendor">
                    <Select
                      allowClear
                      showSearch
                      placeholder={pc ? 'Select model (empty = all of this vendor)' : 'Select vendor first, then model'}
                      optionFilterProp="label"
                      options={filtered.map((m) => ({
                        value: m.modelCode,
                        label: `${m.modelName} (${m.modelCode})`
                      }))}
                    />
                  </Form.Item>
                )
              }}
            </Form.Item>
          </Col>
        </Row>

        {/* 匹配类型卡片网格 */}
        <Form.Item
          label="Match type"
          required
          tooltip="Different match types need different matchPattern syntax"
        >
          <Form.Item name="matchType" noStyle rules={[{ required: true }]}>
            <Input type="hidden" />
          </Form.Item>
          <div className="match-type-grid">
            {MATCH_TYPE_OPTIONS.map((opt) => (
              <div
                key={opt.value}
                className={`match-type-card ${matchType === opt.value ? '--active' : ''}`}
                onClick={() => {
                  if (editing?.isBuiltin !== 1) {
                    form.setFieldsValue({ matchType: opt.value })
                  }
                }}
              >
                <div className="match-type-card__icon">{opt.icon}</div>
                <div className="match-type-card__label">{opt.label}</div>
              </div>
            ))}
          </div>
          {currentOpt && (
            <div className="help-text" style={{ marginTop: 8 }}>
              {currentOpt.desc}
            </div>
          )}
        </Form.Item>

        <Form.Item
          name="matchPattern"
          label="Match content"
          rules={[{ required: true, message: 'Enter the match content' }]}
        >
          <Input.TextArea
            rows={3}
            placeholder={currentOpt?.placeholder || 'Enter match content'}
            style={{ fontFamily: 'JetBrains Mono, Consolas, Menlo, monospace', fontSize: 13 }}
          />
        </Form.Item>

        {matchType === 'JSON_PATH' && (
          <Form.Item
            name="matchField"
            label="Field path"
            rules={[{ required: true, message: 'Required in JSON_PATH mode' }]}
            extra="Dotted form like $.a.b.c; value is taken from raw JSON, then matched with the keywords above"
          >
            <Input
              placeholder="e.g. $.error.code"
              maxLength={64}
              style={{ fontFamily: 'JetBrains Mono, Consolas, Menlo, monospace' }}
            />
          </Form.Item>
        )}

        <Row gutter={16}>
          <Col span={12}>
            <Form.Item
              name="errorCode"
              label="Mapped error code"
              rules={[{ required: true, message: 'Select an error code' }]}
            >
              <Select
                showSearch
                placeholder="Select TaskErrorCode"
                optionLabelProp="label"
                options={errorCodes.map((e) => ({
                  value: e.code,
                  label: e.code,
                  filterText: `${e.code} ${e.userMessage}`,
                  data: e
                }))}
                filterOption={(input, opt) => {
                  const txt = (opt as any)?.filterText || ''
                  return txt.toLowerCase().includes(input.toLowerCase())
                }}
                optionRender={(option) => {
                  const e: TaskErrorCodeOption = (option.data as any).data
                  return (
                    <div style={{ padding: '4px 0' }}>
                      <div style={{ fontWeight: 500, fontFamily: 'JetBrains Mono, Consolas', fontSize: 12 }}>
                        {e.code}
                      </div>
                      <div className="help-text">{e.userMessage}</div>
                    </div>
                  )
                }}
              />
            </Form.Item>
          </Col>
          <Col span={12}>
            <Form.Item
              name="userMessage"
              label="Override default userMessage"
              tooltip="Empty uses the enum default text"
            >
              <Input placeholder="May be empty" maxLength={255} />
            </Form.Item>
          </Col>
        </Row>

        <Row gutter={16}>
          <Col span={6}>
            <Form.Item
              name="caseSensitive"
              label="Case sensitive"
              valuePropName="checked"
              tooltip="Only applies to KEYWORD / REGEX / JSON_PATH"
            >
              <Switch />
            </Form.Item>
          </Col>
          <Col span={18}>
            <Form.Item name="remark" label="Remarks">
              <Input placeholder="Optional, notes for operators" maxLength={500} />
            </Form.Item>
          </Col>
        </Row>
      </Form>
    </Modal>
  )
}
