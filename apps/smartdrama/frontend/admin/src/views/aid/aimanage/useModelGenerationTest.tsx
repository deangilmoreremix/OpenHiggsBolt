import React from 'react';
import { Alert, Descriptions, Modal, Space, message } from 'antd';
import { runConfigTest, type ConfigTestResult } from '@/api/system/configTest';
import TestResultModal from '@/components/TestResultModal';

interface TestModel {
  id?: string | number;
  modelName?: string;
  capabilityCode?: string;
}

export function useModelGenerationTest() {
  const testing = React.useRef(false);
  const [testingId, setTestingId] = React.useState<string | number | null>(null);
  const [testOpen, setTestOpen] = React.useState(false);
  const [testResult, setTestResult] = React.useState<ConfigTestResult | null>(null);
  const [testQuote, setTestQuote] = React.useState<{ model: TestModel; quote: ConfigTestResult } | null>(null);
  const [confirmingTest, setConfirmingTest] = React.useState(false);
  const [pendingTest, setPendingTest] = React.useState<{ modelId: string | number; runId: string } | null>(null);

  React.useEffect(() => {
    if (!pendingTest) return;
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    let failures = 0;
    const deadline = Date.now() + 13 * 60_000;
    const finish = (result: ConfigTestResult) => {
      if (!active) return;
      setTestResult(result);
      setPendingTest(null);
      setTestingId(null);
    };
    const poll = async () => {
      if (Date.now() >= deadline) {
        finish({ success: false, message: 'Timed out waiting for test result. Check the upstream task status.', elapsedMs: 0, mediaStatus: 'failed' });
        return;
      }
      try {
        const { data } = await runConfigTest('ai-model', { modelId: pendingTest.modelId, testRunId: pendingTest.runId });
        if (!active) return;
        if (data.mediaStatus !== 'running') { finish(data); return; }
        failures = 0;
      } catch {
        if (!active) return;
        if (++failures >= 3) {
          finish({ success: false, message: 'Upstream task status temporarily unavailable.', elapsedMs: 0, mediaStatus: 'failed' });
          return;
        }
      }
      timer = setTimeout(poll, 5000);
    };
    timer = setTimeout(poll, 5000);
    return () => { active = false; clearTimeout(timer); };
  }, [pendingTest]);

  const handleTestModel = async (row: TestModel) => {
    if (row.id == null || testing.current || pendingTest || testQuote) return;
    testing.current = true;
    setTestingId(row.id ?? null);
    try {
      const res = await runConfigTest('ai-model', { modelId: row.id, capabilityCode: row.capabilityCode });
      if (res.data.mediaStatus === 'confirmation' && res.data.confirmationToken) {
        setTestQuote({ model: row, quote: res.data });
        return;
      }
      setTestResult(res.data);
      setTestOpen(true);
    } catch (e: any) {
      message.error(e?.message || 'Test request failed');
    } finally {
      testing.current = false;
      setTestingId(null);
    }
  };

  const confirmMediaTest = async () => {
    if (testing.current || !testQuote || testQuote.model.id == null) return;
    const { model, quote } = testQuote;
    const modelId = model.id!;
    testing.current = true;
    setConfirmingTest(true);
    setTestingId(modelId);
    try {
      const { data } = await runConfigTest('ai-model', { modelId, confirmationToken: quote.confirmationToken });
      setTestQuote(null);
      setTestResult(data);
      setTestOpen(true);
      if (data.mediaStatus === 'running' && data.testRunId) setPendingTest({ modelId, runId: data.testRunId });
      else setTestingId(null);
    } catch (error) {
      setTestQuote(null);
      setTestingId(null);
      message.error(error instanceof Error ? error.message : 'Test request failed');
    } finally {
      testing.current = false;
      setConfirmingTest(false);
    }
  };

  const dialogs = (
    <>
      <Modal
        open={Boolean(testQuote)}
        title="Confirm model generation test"
        okText="Confirm and generate"
        cancelText="Cancel"
        confirmLoading={confirmingTest}
        cancelButtonProps={{ disabled: confirmingTest }}
        closable={!confirmingTest}
        maskClosable={false}
        onCancel={() => { if (!confirmingTest) setTestQuote(null); }}
        onOk={confirmMediaTest}
      >
        {testQuote && (
          <Space direction="vertical" size={16} style={{ width: '100%' }}>
            <Descriptions size="small" column={1} items={[
              { key: 'model', label: 'Model', children: testQuote.model.modelName },
              { key: 'spec', label: 'Test spec', children: testQuote.quote.testSpec },
              { key: 'estimate', label: 'Estimated credits', children: <strong>{testQuote.quote.estimatedCredits ?? '—'} credits</strong> },
            ]} />
            <Alert type="warning" showIcon message="After confirming, a real generation runs and consumes provider quota. This test only shows estimated credits; the platform deducts none." />
          </Space>
        )}
      </Modal>
      <TestResultModal open={testOpen} result={testResult} onClose={() => setTestOpen(false)} />
    </>
  );
  return { handleTestModel, testingId, busy: testingId != null || !!testQuote, dialogs };
}
