import React, { useState } from 'react'
import { Alert, Button, Col, Descriptions, Form, Input, InputNumber, Row, Select, Tag, message } from 'antd'
import { ThunderboltOutlined } from '@ant-design/icons'
import { ErrorRuleTestResult, testErrorRule } from '@/api/aid/errorrule'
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
  providers: ProviderItem[]
  models: ModelItem[]
}

/**
 * 规则测试器：贴一段原始错误，看会命中哪条规则、最终的 errorCode。
 * 走 dryRun 路径，不写 aid_error_log。
 */
export default function RuleTester({ providers, models }: Props) {
  const [form] = Form.useForm()
  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState<ErrorRuleTestResult | null>(null)

  const handleTest = async () => {
    const values = await form.validateFields()
    setLoading(true)
    try {
      const res: any = await testErrorRule(values)
      setResult(res?.data || null)
    } catch {
      message.error('Test failed')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="rule-tester">
      <div className="help-text" style={{ marginBottom: 12 }}>
        Paste the raw error body returned upstream; a trial run shows the matched rule and normalized result (dryRun, nothing written to the error log).
      </div>
      <Form
        form={form}
        layout="vertical"
        onValuesChange={(changed) => {
          if ('providerCode' in changed) {
            form.setFieldValue('modelCode', undefined)
          }
        }}
      >
        <Row gutter={12}>
          <Col span={8}>
            <Form.Item name="providerCode" label="Vendor">
              <Select
                allowClear
                showSearch
                placeholder="Empty uses global rules"
                optionFilterProp="label"
                options={providers.map((p) => ({
                  value: p.providerCode,
                  label: `${p.providerName} (${p.providerCode})`
                }))}
              />
            </Form.Item>
          </Col>
          <Col span={8}>
            <Form.Item shouldUpdate noStyle>
              {() => {
                const pc = form.getFieldValue('providerCode')
                const filtered = pc ? models.filter((m) => m.providerCode === pc) : models
                return (
                  <Form.Item name="modelCode" label="Model">
                    <Select
                      allowClear
                      showSearch
                      placeholder="Optional"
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
          <Col span={8}>
            <Form.Item name="httpStatus" label="HTTP status">
              <InputNumber min={100} max={599} placeholder="e.g. 429" style={{ width: '100%' }} />
            </Form.Item>
          </Col>
        </Row>
        <Form.Item
          name="rawMessage"
          label="Raw error body"
          rules={[{ required: true, message: 'Enter the error text to test' }]}
        >
          <Input.TextArea
            rows={6}
            placeholder='e.g.: {"error":{"code":"SensitiveContentDetected","message":"..."}}'
            style={{ fontFamily: 'JetBrains Mono, Consolas, Menlo, monospace', fontSize: 12 }}
          />
        </Form.Item>
        <Button type="primary" loading={loading} onClick={handleTest} icon={<ThunderboltOutlined />}>
          Run test
        </Button>
      </Form>

      {result && (
        <div className="tester-result">
          <Descriptions
            bordered
            size="small"
            column={1}
            labelStyle={{ width: 120, background: '#f8fafc' }}
            title={
              <span>
                <Tag color="success">Normalized result</Tag>
                {result.errorCode === 'AI_GENERATION_FAILED' && (
                  <Tag color="warning">Unrecognized → fallback</Tag>
                )}
              </span>
            }
          >
            <Descriptions.Item label="Error code">
              <Tag color="red" style={{ fontFamily: 'JetBrains Mono, Consolas' }}>
                {result.errorCode}
              </Tag>
            </Descriptions.Item>
            <Descriptions.Item label="Error category">{result.errorType}</Descriptions.Item>
            <Descriptions.Item label="Error source">{result.errorSource}</Descriptions.Item>
            <Descriptions.Item label="User message">{result.userMessage}</Descriptions.Item>
            <Descriptions.Item label="Retryable">
              {result.retryable ? <Tag color="green">Yes</Tag> : <Tag>No</Tag>}
            </Descriptions.Item>
            <Descriptions.Item label="Top-up needed">
              {result.needRecharge ? <Tag color="orange">Yes</Tag> : <Tag>No</Tag>}
            </Descriptions.Item>
          </Descriptions>
          {result.errorCode === 'AI_GENERATION_FAILED' && (
            <Alert
              style={{ marginTop: 12 }}
              type="warning"
              showIcon
              message="Unrecognized"
              description="Falls back to AI_GENERATION_FAILED. Consider creating a rule from this sample on the Error Rule Management page."
            />
          )}
        </div>
      )}
    </div>
  )
}
