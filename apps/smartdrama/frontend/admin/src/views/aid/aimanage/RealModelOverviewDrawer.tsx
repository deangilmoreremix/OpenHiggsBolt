import React, { useCallback, useEffect, useState } from 'react';
import { Drawer, Empty, Input, Space, Spin, Switch, Table, Tag, Tooltip, message } from 'antd';
import { GlobalOutlined, SearchOutlined } from '@ant-design/icons';
import { getModel, realModelOverview, updateModel, type RealModelGroup, type RealModelItem } from '@/api/aid/aimanage';
import { MODEL_TYPE_OPTIONS, GENERATE_MODE_OPTIONS, getLabelByValue, getAntdTagColor } from '@/utils/enums';

interface Props {
  open: boolean;
  onClose: () => void;
  /** 抽屉内启停模型后回调，父页面同步刷新模型列表 */
  onStatusChanged?: () => void;
}

/**
 * 真实模型总览抽屉：按真实上游模型名聚合各厂商模型，
 * 模型身份由「真实模型 + 模型代码」共同决定，组内各模型代码可独立启停。
 */
export default function RealModelOverviewDrawer({ open, onClose, onStatusChanged }: Props) {
  const [loading, setLoading] = useState(false);
  const [groups, setGroups] = useState<RealModelGroup[]>([]);
  const [keyword, setKeyword] = useState('');
  const [togglingId, setTogglingId] = useState<number | null>(null);
  const [expandedKeys, setExpandedKeys] = useState<React.Key[]>([]);

  const load = useCallback(async (kw?: string) => {
    setLoading(true);
    try {
      const res: any = await realModelOverview(kw?.trim() || undefined);
      const list: RealModelGroup[] = res.data || [];
      setGroups(list);
      // 多模型组默认展开，便于直观处理
      setExpandedKeys(list.filter((g) => g.totalCount > 1).map((g) => g.realModelCode));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (open) {
      setKeyword('');
      load();
    }
  }, [open, load]);

  /** 行内启停：失败由统一拦截器提示，成功后刷新总览与父页面 */
  const handleToggle = async (item: RealModelItem, enabled: boolean) => {
    if (togglingId != null) return;
    setTogglingId(item.id);
    try {
      let configVersion = item.configVersion;
      let modelCode = item.modelCode;
      if (configVersion == null) {
        const current: any = await getModel(item.id);
        configVersion = current.data?.configVersion;
        modelCode = current.data?.modelCode || modelCode;
      }
      await updateModel({
        id: item.id,
        modelCode,
        status: enabled ? '0' : '1',
        configVersion
      });
      message.success(enabled ? `Enabled [${item.modelName}]` : `Disabled [${item.modelName}]`);
      // 重新加载权威列表，取得服务端递增后的 configVersion。
      await load(keyword);
      onStatusChanged?.();
    } catch {
      // 请求失败由统一拦截器提示，保留原状态
    } finally {
      setTogglingId(null);
    }
  };

  const memberColumns: any[] = [
    { title: 'Provider', dataIndex: 'providerName', width: 140, ellipsis: true, render: (v: string) => v || '--' },
    { title: 'Model code', dataIndex: 'modelCode', width: 170, ellipsis: true,
      render: (v: string) => <code style={{ background: '#f1f5f9', color: '#475569', padding: '2px 8px', borderRadius: 6, fontSize: 12 }}>{v}</code> },
    { title: 'Model name', dataIndex: 'modelName', width: 160, ellipsis: true },
    { title: 'Generation mode', dataIndex: 'generateMode', width: 110,
      render: (v: string) => v ? <Tag color={getAntdTagColor(GENERATE_MODE_OPTIONS, v)} style={{ borderRadius: 6 }}>{getLabelByValue(GENERATE_MODE_OPTIONS, v)}</Tag> : '--' },
    { title: 'Priority', dataIndex: 'priority', width: 80, render: (v: any) => v ?? '--' },
    { title: 'Status', key: 'status', width: 110, render: (_: any, r: RealModelItem) => {
      const enabled = r.status === '0';
      return (
        <Tooltip title={enabled ? 'Click to disable' : 'Click to enable'}>
          <Switch
            size="small"
            checked={enabled}
            checkedChildren="Enabled"
            unCheckedChildren="Disabled"
            loading={togglingId === r.id}
            onChange={(checked) => handleToggle(r, checked)}
          />
        </Tooltip>
      );
    } }
  ];

  const groupColumns: any[] = [
    { title: 'Real model', dataIndex: 'realModelCode', ellipsis: true, render: (v: string) => (
      <b style={{ fontSize: 13 }}>{v}</b>
    ) },
    { title: 'Category', dataIndex: 'modelType', width: 90,
      render: (v: string) => v ? <Tag color={getAntdTagColor(MODEL_TYPE_OPTIONS, v)} style={{ borderRadius: 6 }}>{getLabelByValue(MODEL_TYPE_OPTIONS, v)}</Tag> : '--' },
    { title: 'Linked models', dataIndex: 'totalCount', width: 100, render: (v: number) => <Tag style={{ borderRadius: 6 }}>{v}  </Tag> },
    { title: 'Enabled', dataIndex: 'activeCount', width: 100, render: (v: number) => (
      <Tag color={v > 0 ? 'success' : 'default'} style={{ borderRadius: 6 }}>
        {v > 0 ? `${v} enabled` : 'All disabled'}
      </Tag>
    ) }
  ];

  return (
    <Drawer
      title={<Space><GlobalOutlined style={{ color: '#2563eb' }} /><span>Real model overview</span></Space>}
      width={960}
      open={open}
      onClose={onClose}
      destroyOnClose
    >
      <Space direction="vertical" size={12} style={{ width: '100%' }}>
        <Input
          allowClear
          placeholder="Search by real model name / model code / model name, press Enter"
          prefix={<SearchOutlined style={{ color: '#94a3b8' }} />}
          value={keyword}
          onChange={(e) => {
            const next = e.target.value;
            setKeyword(next);
            // 清空即恢复全量展示
            if (!next) load('');
          }}
          onPressEnter={() => load(keyword)}
          style={{ maxWidth: 360 }}
        />
        <Spin spinning={loading}>
          {groups.length === 0 && !loading ? (
            <Empty description="No model data" image={Empty.PRESENTED_IMAGE_SIMPLE} style={{ padding: 40 }} />
          ) : (
            <Table
              rowKey="realModelCode"
              size="small"
              dataSource={groups}
              columns={groupColumns}
              pagination={false}
              expandable={{
                expandedRowKeys: expandedKeys,
                onExpandedRowsChange: (keys) => setExpandedKeys([...keys]),
                expandedRowRender: (g: RealModelGroup) => (
                  <Table
                    rowKey="id"
                    size="small"
                    dataSource={g.models}
                    columns={memberColumns}
                    pagination={false}
                  />
                )
              }}
            />
          )}
        </Spin>
      </Space>
    </Drawer>
  );
}
