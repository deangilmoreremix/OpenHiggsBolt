import { useEffect, useRef, useState } from 'react';
import { Alert, App, Card, Space, Switch, Typography } from 'antd';
import { useUserStore } from '@/store/useUserStore';
import { getSceneAssistantSetting, updateSceneAssistantSetting, type SceneAssistantSettingView } from '@/api/aid/compute';

export default function SceneAssistantSetting({ refreshKey }: { refreshKey: number }) {
  const { message } = App.useApp();
  const canEdit = useUserStore(state => state.permissions.includes('*:*:*') || state.permissions.includes('aid:compute:edit'));
  const [setting, setSetting] = useState<SceneAssistantSettingView>();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const writing = useRef(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    void getSceneAssistantSetting().then(result => {
      if (active && !writing.current) setSetting(result.data);
    }).catch((reason: unknown) => {
      if (active) setError(reason instanceof Error ? reason.message : 'Failed to read scene assistant configuration');
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [refreshKey]);

  async function change(enabled: boolean) {
    if (!canEdit || writing.current) return;
    writing.current = true;
    setSaving(true);
    setError('');
    try {
      const result = await updateSceneAssistantSetting(enabled);
      setSetting(result.data);
      message.success(enabled ? 'Scene assistant enabled' : 'Scene assistant disabled');
    } catch (reason: unknown) {
      setError(reason instanceof Error ? reason.message : 'Failed to update scene assistant configuration');
    } finally {
      writing.current = false;
      setSaving(false);
    }
  }

  return (
    <Card size="small" title="Previs scene assistant" extra={
      <Switch aria-label="Enable LLM 3D scene generation" checked={setting?.enabled ?? false}
        loading={loading || saving}
        disabled={!canEdit || !setting || (!setting.enabled && !setting.canEnable)}
        onChange={change} />
    }>
      <Space direction="vertical" size="small">
        <Typography.Text type="secondary">When enabled, the canvas previs can use an LLM to generate 3D scenes.</Typography.Text>
        {setting?.poolCode && <Typography.Text>Compute pool {setting.poolCode}</Typography.Text>}
        {setting?.message && <Alert type="warning" showIcon message={setting.message} />}
        {error && <Alert type="error" showIcon message={error} />}
      </Space>
    </Card>
  );
}
