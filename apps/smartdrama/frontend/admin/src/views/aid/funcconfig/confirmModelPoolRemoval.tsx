import React from 'react';
import { Alert, Form, Modal, Select, Typography, message } from 'antd';
import { request } from '@/utils/request';
import { getToken } from '@/utils/auth';

interface RemovalPreview {
  poolId: number;
  poolName: string;
  agentCount: number;
  matrixCount: number;
  projectCount: number;
  replacements: { value: string; label: string }[];
}
const pending = new Map<string, Promise<any>>();

/** 移出入口共用只读影响预览与明确的业务内替换确认。 */
export async function confirmModelPoolRemoval(modelIds: number[], poolIds: number[], retainedCodes?: string[]): Promise<Record<number, string> | undefined> {
  if (!modelIds.length || !poolIds.length) return {};
  const data = { modelIds: [...new Set(modelIds)].sort((a, b) => a - b), poolIds: [...new Set(poolIds)].sort((a, b) => a - b) };
  const key = `${getToken()}:${JSON.stringify(data)}`;
  let running = pending.get(key);
  if (!running) {
    running = request({ url: '/aid/aidmodel/pool-bindings/removal-preview', method: 'post', data }).finally(() => pending.delete(key));
    pending.set(key, running);
  }
  const response: any = await running;
  const rows: RemovalPreview[] = response.data || [];
  if (rows.length !== data.poolIds.length) throw new Error('The model pool changed. Reopen it');
  const affected = rows.filter((row) => row.agentCount + row.matrixCount + row.projectCount > 0).map((row) => ({
    ...row, replacements: row.replacements.filter((option) => !retainedCodes || retainedCodes.includes(option.value))
  }));
  if (!affected.length) return {};
  const replacements: Record<number, string> = {};
  return new Promise((resolve) => {
    Modal.confirm({
      title: 'Remove after replacing current business references', width: 640,
      okText: 'Replace references and remove', cancelText: 'Cancel',
      okButtonProps: { disabled: affected.some((row) => !row.replacements.length) },
      content: <div style={{ maxHeight: '60vh', overflowY: 'auto' }}>
        <Alert type="warning" showIcon message="Only migrates model references in the businesses below. Does not retire models, change other business pools or history tasks; replacement affects later generation results and cost." style={{ marginBottom: 16 }} />
        {affected.map((row) => <section key={row.poolId}>
          <Typography.Text strong>{row.poolName}</Typography.Text>
          <Typography.Paragraph>Agents  {row.agentCount}  · matrix  {row.matrixCount}  · projects  {row.projectCount}  items</Typography.Paragraph>
          {row.replacements.length ? <Form.Item label="Replacement text model in the pool" required>
            <Select aria-label={`${row.poolName} replacement model`} style={{ width: '100%' }} showSearch optionFilterProp="label"
              placeholder="Please choose; none is assigned automatically" options={row.replacements} onChange={(code) => { replacements[row.poolId] = code; }} />
          </Form.Item> : <Alert type="error" message="No replacement text model in the pool. Adjust current business references or configure a usable text model first." />}
        </section>)}
      </div>,
      onOk: () => {
        if (affected.some((row) => !replacements[row.poolId])) {
          message.error('Select a replacement model for each business');
          return Promise.reject(new Error('Select a replacement model'));
        }
        resolve(replacements);
      },
      onCancel: () => resolve(undefined)
    });
  });
}
