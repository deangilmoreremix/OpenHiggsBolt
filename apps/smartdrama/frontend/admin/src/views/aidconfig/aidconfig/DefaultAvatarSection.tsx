import React, { useEffect, useState } from 'react';
import { Alert, Button, Card, Form, Space, message } from 'antd';
import { PictureOutlined, ReloadOutlined, SaveOutlined } from '@ant-design/icons';

import { listAidconfig, updateAidconfig, addAidconfig } from '@/api/aidconfig/aidconfig';
import ImageUpload from '@/components/ImageUpload';
import { BUILTIN_AVATARS } from '@/utils/builtinImages';
import './style.less';

const CATEGORY = 'default_avatar';
const KEY_URLS = 'urls';
const MAX_COUNT = 5;

interface CfgItem {
  id?: number;
  configName: string;
  configValue: string;
}

/**
 * 默认头像配置：管理员上传最多 5 张默认头像（aid_config: default_avatar/urls，逗号分隔）。
 * C 端用户首次注册时从中随机选一张作为头像；管理员一张都不传时，用户头像可为空。
 */
export default function DefaultAvatarSection() {
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [urls, setUrls] = useState('');
  const [item, setItem] = useState<CfgItem | undefined>(undefined);

  const load = async () => {
    setLoading(true);
    try {
      const res: any = await listAidconfig({ pageNum: 1, pageSize: 1000, category: CATEGORY });
      const rows: any[] = (res.rows || res.data || []).filter((r: any) => r.category === CATEGORY);
      const row = rows.find((r) => r.configName === KEY_URLS);
      if (row) {
        setItem({ id: row.id, configName: row.configName, configValue: row.configValue || '' });
        setUrls(row.configValue === BUILTIN_AVATARS.join(',') ? '' : (row.configValue || ''));
      } else {
        setItem(undefined);
        setUrls('');
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const count = urls.split(',').filter(Boolean).length;

  const handleSave = async () => {
    setSaving(true);
    try {
      const value = urls.split(',').filter(Boolean).slice(0, MAX_COUNT).join(',');
      if (item?.id) {
        await updateAidconfig({ id: item.id, configValue: value });
      } else {
        await addAidconfig({
          category: CATEGORY,
          configName: KEY_URLS,
          configValue: value,
          configDict: 'Default avatar image URLs (comma separated, up to 5)',
          delFlag: '0',
          orderNum: 1
        });
      }
      message.success('Saved; new users get a random one of these avatars');
      await load();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="config-section">
      <Card
        bordered={false}
        className="page-card"
        title={<Space><PictureOutlined className="config-section__icon" />Default avatars</Space>}
        extra={
          <Space>
            <Button icon={<ReloadOutlined />} loading={loading} onClick={load}>
              Refresh
            </Button>
            <Button type="primary" icon={<SaveOutlined />} loading={saving} onClick={handleSave}>
              Save
            </Button>
          </Space>
        }
      >
        <Alert
          type="info"
          showIcon
          style={{ marginBottom: 16 }}
          message="At first registration a user gets one of the avatars below at random as default"
          description="Up to 5. Uploaded images take priority; if cleared, new users get a random built-in avatar."
        />

        <Form layout="horizontal" labelCol={{ flex: '150px' }} wrapperCol={{ flex: 'auto' }} labelAlign="right">
          <Form.Item label="Default avatar" extra={`Uploaded ${count} / ${MAX_COUNT}`} style={{ marginBottom: 0 }}>
            <ImageUpload
              value={urls}
              onChange={(v) => setUrls(v)}
              maxCount={MAX_COUNT}
              maxSize={5}
              accept="image/*"
            />
          </Form.Item>
          <Form.Item label="Built-in avatars" style={{ marginTop: 12, marginBottom: 0 }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
              {BUILTIN_AVATARS.map((src, index) => <img key={src} src={src} alt={`Built-in avatar ${index + 1}`} width={48} height={48} style={{ borderRadius: '50%', objectFit: 'cover' }} />)}
            </div>
          </Form.Item>
        </Form>
      </Card>
    </div>
  );
}
