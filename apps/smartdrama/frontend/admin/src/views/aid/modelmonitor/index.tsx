import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Badge,
  Button,
  Empty,
  Input,
  Popover,
  Progress,
  Radio,
  Select,
  Space,
  Spin,
  Switch,
  Tabs,
  Tag,
  Tooltip
} from 'antd';
import { ReloadOutlined, ThunderboltOutlined, WarningOutlined } from '@ant-design/icons';

import PageCard from '@/components/PageCard';
import {
  getModelQueueSnapshot,
  getModelRouteHealth,
  ModelHealthTimeline,
  ModelQueueSnapshot,
  ModelQueueStat,
  ModelRouteHealth
} from '@/api/aid/modelmonitor';

/** 自动刷新间隔候选（秒） */
const REFRESH_OPTIONS = [3, 5, 10, 30];

/** 健康状态 → 颜色 */
const HEALTH_COLORS: Record<string, string> = {
  operational: '#22c55e',
  degraded: '#f59e0b',
  error: '#ef4444',
  none: '#e2e8f0'
};

/** 健康状态 → 文案 */
const HEALTH_LABELS: Record<string, string> = {
  operational: 'Active',
  degraded: 'Degraded',
  error: 'Abnormal',
  none: 'No calls'
};

/** 模型状态码 → 文案 */
function statusLabel(status?: string) {
  if (status === '0') return { text: 'Active', color: 'success' as const };
  if (status === '1') return { text: 'Disabled', color: 'default' as const };
  return { text: status || '-', color: 'default' as const };
}

const ROUTE_PHASE = {
  COOLDOWN: 'Temporarily degraded',
  READY_TO_PROBE: 'Waiting for a new request to probe',
  PROBING: 'Probing for recovery'
};

function routeReason(reason?: string | null) {
  if (reason === 'TRANSPORT_INTERRUPTED') return 'Upstream connection interrupted';
  if (reason === 'STREAM_INTERRUPTED') return 'Upstream reply interrupted';
  const code = reason?.match(/^HTTP_(500|502|503|504)$/)?.[1];
  return code ? `Upstream service error (${code})` : 'Upstream service unavailable';
}

function RouteHealthPopover({ modelCode }: { modelCode: string }) {
  const [state, setState] = useState<ModelRouteHealth>();
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const load = async () => {
    setLoading(true);
    setFailed(false);
    try {
      setState(await getModelRouteHealth(modelCode));
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  };
  const content = loading ? <Spin size="small" /> : failed || state?.observable === false
    ? <Alert type="warning" message="Cannot read channel status for now" />
    : state?.enabled === false ? <span>Auto recovery is off</span>
    : !state?.channels.length ? <span>No temporarily degraded channels</span>
    : (
      <Space direction="vertical" size="small">
        {state.channels.map((channel, index) => (
          <div key={index}>
            <Tag color={channel.phase === 'PROBING' ? 'blue' : 'orange'}>{ROUTE_PHASE[channel.phase]}</Tag>
            <span>{routeReason(channel.reason)}</span>
            {channel.phase === 'COOLDOWN' && (
              <div>Probe available at  {new Date(channel.nextProbeAt).toLocaleString()}</div>
            )}
          </div>
        ))}
      </Space>
    );
  return (
    <Popover title="Channel status" content={content} trigger="click" onOpenChange={open => { if (open) void load(); }}>
      <Button type="link" aria-label={`View original parameters of ${modelCode}’s channel recovery status`}>Channel recovery</Button>
    </Popover>
  );
}

/** 并发上限展示：null/不限 → ∞ */
function limitText(limit?: number | null, limited?: boolean) {
  if (!limited || limit == null) return '∞';
  return String(limit);
}

/** 使用率 Progress 状态 */
function progressStatus(percent?: number | null) {
  if (percent == null) return 'normal';
  if (percent >= 95) return 'exception';
  if (percent >= 75) return 'active';
  return 'normal';
}

/** 排队数颜色：越长越紧 */
function waitingColor(waiting: number) {
  if (waiting <= 0) return 'default';
  if (waiting < 5) return 'blue';
  if (waiting < 20) return 'gold';
  return 'red';
}

/** 耗时人性化：<10s 用毫秒，否则用秒 */
function latencyText(ms?: number | null) {
  if (ms == null) return '-';
  if (ms < 10000) return `${ms}ms`;
  return `${(ms / 1000).toFixed(1)}s`;
}

/** 可用率百分比 → 分级颜色（≥99 绿 / ≥95 黄绿 / ≥90 橙 / <90 红） */
function pctColor(pct?: number | null) {
  if (pct == null) return '#94a3b8';
  if (pct >= 99) return '#22c55e';
  if (pct >= 95) return '#84cc16';
  if (pct >= 90) return '#f59e0b';
  return '#ef4444';
}

/**
 * 可用率短柱条：按百分比填充；0% 直接红色占满（必然有失败）；
 * 无调用（pct=null）灰色占满。
 */
function AvailabilityBar({ pct, label }: { pct?: number | null; label: string }) {
  const noData = pct == null;
  const zero = !noData && pct <= 0;
  const fillPct = noData || zero ? 100 : Math.max(pct!, 4);
  const fillColor = noData ? '#e2e8f0' : zero ? '#ef4444' : pctColor(pct);
  return (
    <Tooltip title={`${label}: ${noData ? 'No calls' : `${pct}%`}`}>
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, whiteSpace: 'nowrap' }}>
        <span style={{ color: '#64748b' }}>{label}</span>
        <span
          style={{
            display: 'inline-block',
            width: 56,
            height: 8,
            borderRadius: 4,
            background: '#f1f5f9',
            overflow: 'hidden',
            verticalAlign: 'middle'
          }}
        >
          <span
            style={{
              display: 'block',
              width: `${fillPct}%`,
              height: '100%',
              borderRadius: 4,
              background: fillColor,
              transition: 'width .3s'
            }}
          />
        </span>
        <strong style={{ color: noData ? '#94a3b8' : pctColor(pct) }}>
          {noData ? '-' : `${pct}%`}
        </strong>
      </span>
    </Tooltip>
  );
}

/** 48格健康时间轴（方块条） */
function HealthStrip({ timeline }: { timeline: ModelHealthTimeline }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
      <span style={{ fontSize: 11, color: '#94a3b8', flexShrink: 0 }}>24 hours ago</span>
      <div style={{ display: 'flex', gap: 2, flex: 1, minWidth: 0 }}>
        {(timeline.items || []).map((item, i) => (
          <Tooltip
            key={i}
            title={
              <div style={{ fontSize: 12 }}>
                <div>{item.bucketTime} (30 min)</div>
                <div>
                  Status: {HEALTH_LABELS[item.status] || item.status}
                  {item.status !== 'none' && ` · success ${item.successCount} / failure ${item.failCount}`}
                </div>
                {item.avgLatencyMs != null && <div>Avg. duration: {latencyText(item.avgLatencyMs)}</div>}
                {item.errorMessage && <div style={{ color: '#fca5a5' }}>Latest error: {item.errorMessage}</div>}
              </div>
            }
          >
            <div
              style={{
                flex: 1,
                minWidth: 4,
                maxWidth: 14,
                height: 24,
                borderRadius: 2,
                background: HEALTH_COLORS[item.status] || HEALTH_COLORS.none,
                cursor: 'pointer'
              }}
            />
          </Tooltip>
        ))}
      </div>
      <span style={{ fontSize: 11, color: '#94a3b8', flexShrink: 0 }}>Now</span>
    </div>
  );
}

/** 单个统计项（文字型，替代原卡片） */
function StatText({
  label,
  value,
  color,
  tip
}: {
  label: string;
  value: React.ReactNode;
  color?: string;
  tip?: string;
}) {
  const body = (
    <span style={{ whiteSpace: 'nowrap' }}>
      <span style={{ color: '#64748b' }}>{label} </span>
      <strong style={{ color: color || '#0f172a' }}>{value}</strong>
    </span>
  );
  return tip ? <Tooltip title={tip}>{body}</Tooltip> : body;
}

/**
 * AI 模型监控页：上游请求并发/排队 + 运行健康度。
 * <p>轮询 /aid/modelmonitor/snapshot（在途请求实时 + 健康总览30秒缓存），
 * 并发口径与真正执行限流的媒体层一致：running=在途上游请求数，waiting=等待名额的请求数。</p>
 * <p>
 * 顶部异常概览可悬浮查看并点击定位到具体模型；服务商以 Tab 分组，
 * 每个模型按 48 格（30分钟/格）方块时间轴展示最近24小时运行状况。</p>
 */
export default function ModelQueueMonitorPage() {
  const [snapshot, setSnapshot] = useState<ModelQueueSnapshot | null>(null);
  const [loading, setLoading] = useState(false);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [intervalSec, setIntervalSec] = useState<number>(5);
  const [modelKeyword, setModelKeyword] = useState('');
  const [modelTypeFilter, setModelTypeFilter] = useState<string | undefined>(undefined);
  /** 启停筛选：enabled=仅启用（默认） / disabled=仅停用 / all=全部；同时作用于服务商 Tab 与模型 */
  const [enabledFilter, setEnabledFilter] = useState<'enabled' | 'disabled' | 'all'>('enabled');
  const [errMsg, setErrMsg] = useState<string | null>(null);
  const [activeProviderKey, setActiveProviderKey] = useState<string | undefined>(undefined);
  /** 点击异常模型定位后短暂高亮的模型编码 */
  const [highlightModel, setHighlightModel] = useState<string | null>(null);

  // 防止页面卸载后还 setState
  const aliveRef = useRef(true);
  // 单飞：上一个请求未回时不发新的，避免堆叠
  const inFlightRef = useRef(false);
  const highlightTimerRef = useRef<number | null>(null);

  const load = useCallback(async (silent = false) => {
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    if (!silent) setLoading(true);
    try {
      const res = await getModelQueueSnapshot();
      if (!aliveRef.current) return;
      const data = (res as any).data ?? res;
      setSnapshot(data);
      setErrMsg(null);
    } catch (e: any) {
      if (!aliveRef.current) return;
      setErrMsg(e?.message || 'Failed to get monitoring data');
    } finally {
      inFlightRef.current = false;
      if (aliveRef.current && !silent) setLoading(false);
    }
  }, []);

  // 首次加载
  useEffect(() => {
    aliveRef.current = true;
    load(false);
    return () => {
      aliveRef.current = false;
      if (highlightTimerRef.current) window.clearTimeout(highlightTimerRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 定时轮询
  useEffect(() => {
    if (!autoRefresh) return;
    const handle = window.setInterval(() => {
      // 页面隐藏时不轮询，避免后台标签页空跑
      if (document.visibilityState === 'hidden') return;
      load(true);
    }, Math.max(1, intervalSec) * 1000);
    return () => window.clearInterval(handle);
  }, [autoRefresh, intervalSec, load]);

  // tab 切回时立即刷新一次
  useEffect(() => {
    const onVis = () => {
      if (document.visibilityState === 'visible' && autoRefresh) {
        load(true);
      }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [autoRefresh, load]);

  const health = snapshot?.health || null;
  const relay = snapshot?.providers.find((provider) => provider.providerCode === 'visual_aid_official');
  const relayId = relay?.providerId;

  // 队列侧：modelCode → 排队/并发行
  const queueModelByCode = useMemo(() => {
    const m = new Map<string, ModelQueueStat>();
    (snapshot?.models || []).forEach((r) => m.set(r.modelCode, r));
    return m;
  }, [snapshot]);

  /** 启停筛选命中判断：服务商用 status（'0'=启用），模型用 enabled 布尔 */
  const matchProviderEnabled = useCallback(
    (status?: string) => {
      if (enabledFilter === 'all') return true;
      return enabledFilter === 'enabled' ? status === '0' : status !== '0';
    },
    [enabledFilter]
  );
  const matchModelEnabled = useCallback(
    (enabled?: boolean) => {
      if (enabledFilter === 'all') return true;
      return enabledFilter === 'enabled' ? enabled !== false : enabled === false;
    },
    [enabledFilter]
  );

  // 用当前实际调用供应商分组；健康历史继续按模型统计。
  const healthByProviderId = useMemo(() => {
    const grouped = new Map<number, ModelHealthTimeline[]>();
    (health?.providerTimelines || []).forEach((timeline) => {
      if (timeline.providerId == null || !matchModelEnabled(timeline.enabled)) return;
      const relayActive = queueModelByCode.get(timeline.modelCode)?.officialRelayActive === true;
      if (timeline.providerId === relayId && !relayActive) return;
      const providerId = relayActive && relayId != null ? relayId : timeline.providerId;
      const list = grouped.get(providerId) || [];
      list.push(providerId === timeline.providerId ? timeline : { ...timeline, providerId });
      grouped.set(providerId, list);
    });
    return grouped;
  }, [health, matchModelEnabled, queueModelByCode, relayId]);

  // 服务商 Tab 列表：以队列快照为主（含并发信息），按启停筛选后按名称稳定排序（避免负载变化导致 Tab 跳动）
  const providerTabsData = useMemo(() => {
    const providers = (snapshot?.providers || []).filter((p) => matchProviderEnabled(p.status));
    providers.sort((a, b) =>
      Number(b.providerId === relayId) - Number(a.providerId === relayId)
      || (a.providerName || '').localeCompare(b.providerName || '', 'zh-CN')
    );
    return providers.map((p) => {
      const timelines = p.providerId != null ? healthByProviderId.get(p.providerId) || [] : [];
      const errorModels = timelines.filter((t) => t.latestStatus === 'error');
      const degradedModels = timelines.filter((t) => t.latestStatus === 'degraded');
      return { provider: p, timelines, errorModels, degradedModels };
    });
  }, [snapshot, healthByProviderId, matchProviderEnabled, relayId]);

  // 当前筛选口径下可见的全部模型时间线（横幅计数与异常清单口径与页面展示一致）
  const visibleTimelines = useMemo(
    () => providerTabsData.flatMap((d) => d.timelines),
    [providerTabsData]
  );

  // 异常/降级模型（可见范围内汇总，顶部概览用）
  const abnormalModels = useMemo(() => {
    const list = visibleTimelines.filter(
      (t) => t.latestStatus === 'error' || t.latestStatus === 'degraded'
    );
    // 异常在前、降级在后
    list.sort((a, b) => (a.latestStatus === 'error' ? -1 : 1) - (b.latestStatus === 'error' ? -1 : 1));
    return list;
  }, [visibleTimelines]);

  // 模型分类可选值（筛选下拉）
  const modelTypeOptions = useMemo(() => {
    const set = new Set<string>();
    (health?.providerTimelines || []).forEach((t) => t.modelType && set.add(t.modelType));
    (snapshot?.models || []).forEach((m) => m.modelType && set.add(m.modelType));
    return Array.from(set).map((t) => ({ label: t, value: t }));
  }, [health, snapshot]);

  const selectedProvider = providerTabsData.find(({ provider }) => String(provider.providerId) === activeProviderKey)
    ?? providerTabsData.find(({ provider }) => provider.providerId === relayId)
    ?? providerTabsData.find(({ errorModels }) => errorModels.length > 0)
    ?? providerTabsData[0];

  /** 点击异常模型 → 切换到对应服务商 Tab 并滚动定位 + 短暂高亮 */
  const locateModel = useCallback((timeline: ModelHealthTimeline) => {
    if (timeline.providerId != null) {
      setActiveProviderKey(String(timeline.providerId));
    }
    setHighlightModel(timeline.modelCode);
    if (highlightTimerRef.current) window.clearTimeout(highlightTimerRef.current);
    highlightTimerRef.current = window.setTimeout(() => setHighlightModel(null), 3000);
    // 等 Tab 内容渲染后再滚动
    window.setTimeout(() => {
      document
        .getElementById(`model-health-row-${timeline.modelCode}`)
        ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 150);
  }, []);

  /** 异常模型清单（悬浮弹层内容，可点击定位） */
  const abnormalPopContent = (
    <div style={{ maxWidth: 420, maxHeight: 320, overflowY: 'auto' }}>
      {abnormalModels.map((t) => (
        <div
          key={t.modelCode}
          onClick={() => locateModel(t)}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            padding: '6px 8px',
            borderRadius: 6,
            cursor: 'pointer'
          }}
          onMouseEnter={(e) => (e.currentTarget.style.background = '#f1f5f9')}
          onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
        >
          <Badge color={HEALTH_COLORS[t.latestStatus]} />
          <span style={{ fontWeight: 600 }}>{t.modelName || t.modelCode}</span>
          <span style={{ fontSize: 12, color: '#94a3b8' }}>{t.providerName}</span>
          <Tag color={t.latestStatus === 'error' ? 'red' : 'orange'} style={{ marginLeft: 'auto' }}>
            {HEALTH_LABELS[t.latestStatus]}
          </Tag>
          {t.availabilityPct != null && (
            <span style={{ fontSize: 12, color: '#64748b' }}>Availability  {t.availabilityPct}%</span>
          )}
        </div>
      ))}
      <div style={{ fontSize: 12, color: '#94a3b8', padding: '4px 8px' }}>Click to locate the model</div>
    </div>
  );

  /** 顶部健康总览横幅 */
  const renderHealthBanner = () => {
    if (!health) {
      return (
        <Alert
          type="info"
          showIcon
          style={{ marginBottom: 12 }}
          message="Model health data unavailable (queue/concurrency monitoring unaffected)"
        />
      );
    }
    // 计数与整体状态按当前启停筛选口径实时计算，与下方 Tab 内容保持一致
    const operationalCount = visibleTimelines.filter((t) => t.latestStatus === 'operational').length;
    const degradedCount = visibleTimelines.filter((t) => t.latestStatus === 'degraded').length;
    const errorCount = visibleTimelines.filter((t) => t.latestStatus === 'error').length;
    const noDataCount = visibleTimelines.filter((t) => t.latestStatus === 'none').length;
    const overall =
      errorCount > 0
        ? 'error'
        : degradedCount > 0
        ? 'degraded'
        : operationalCount > 0
        ? 'operational'
        : 'none';
    const overallText =
      overall === 'error'
        ? 'Some services abnormal'
        : overall === 'degraded'
        ? 'Some services degraded'
        : overall === 'none'
        ? 'No call data'
        : 'All services running normally';
    const bannerColor =
      overall === 'error'
        ? '#fef2f2'
        : overall === 'degraded'
        ? '#fffbeb'
        : overall === 'none'
        ? '#f8fafc'
        : '#f0fdf4';
    const borderColor =
      overall === 'error'
        ? '#fecaca'
        : overall === 'degraded'
        ? '#fde68a'
        : overall === 'none'
        ? '#e2e8f0'
        : '#bbf7d0';
    return (
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 12,
          padding: '10px 14px',
          marginBottom: 12,
          borderRadius: 8,
          background: bannerColor,
          border: `1px solid ${borderColor}`
        }}
      >
        <Badge color={HEALTH_COLORS[overall]} />
        <strong style={{ fontSize: 15 }}>{overallText}</strong>
        <span style={{ color: '#64748b', fontSize: 12 }}>
          Normal  {operationalCount}  · Degraded  {degradedCount}  · Abnormal  {errorCount}  · No calls  {noDataCount} (last {' '}
          {health.trendPeriod || '24h'}, updated at  {health.lastUpdated || '-'})
        </span>
        {abnormalModels.length > 0 && (
          <Popover content={abnormalPopContent} title="Abnormal / degraded models" placement="bottom">
            <Tag
              icon={<WarningOutlined />}
              color={abnormalModels.some((t) => t.latestStatus === 'error') ? 'red' : 'orange'}
              style={{ cursor: 'pointer', marginLeft: 'auto' }}
            >
              {abnormalModels.length}  models need attention (hover to view / click to locate)
            </Tag>
          </Popover>
        )}
      </div>
    );
  };

  /** AI 算力概览：文字型紧凑一行（替代原四张卡片） */
  const renderCapacityLine = () => {
    const globalPercent = snapshot?.globalUsagePercent ?? 0;
    const totalWaiting = snapshot?.totalWaiting ?? 0;
    const saturatedCount = (snapshot?.models || []).filter(
      (m) => m.saturated && m.status === '0'
    ).length;
    return (
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 16,
          padding: '8px 14px',
          borderRadius: 8,
          background: '#f8fafc',
          border: '1px solid #e2e8f0',
          fontSize: 13
        }}
      >
        <ThunderboltOutlined style={{ color: '#3b82f6' }} />
        <StatText
          label="Global in-flight requests"
          value={`${snapshot?.globalRunning ?? '-'} / ${snapshot?.globalLimit ?? '-'} (${globalPercent}%)`}
          color={globalPercent >= 95 ? '#ef4444' : globalPercent >= 75 ? '#f59e0b' : '#22c55e'}
        />
        <StatText
          label="Total queue length"
          value={totalWaiting}
          color={totalWaiting > 0 ? '#3b82f6' : undefined}
          tip="Requests waiting for upstream slots, counted exactly by model_name, no sampling"
        />
        <StatText
          label="Saturated models"
          value={saturatedCount}
          color={saturatedCount > 0 ? '#ef4444' : '#22c55e'}
          tip="Enabled models whose in-flight requests reached the concurrency limit"
        />
        <StatText
          label="Per-user concurrency limit"
          value={snapshot?.userDefaultLimit ?? '-'}
          tip="Adjust in system parameter media_concurrent_limit_user"
        />
        {(snapshot?.unassignedProviderWaiting ?? 0) > 0 && (
          <Tooltip title="Queued requests whose model_name is not in the model table (e.g. composition tasks) count in the total but belong to no model/provider, so the per-provider sum may be lower; this is expected">
            <span style={{ color: '#94a3b8', fontSize: 12 }}>
              Queued for unassigned models  {snapshot?.unassignedProviderWaiting}
            </span>
          </Tooltip>
        )}
      </div>
    );
  };

  /** 单个服务商 Tab 内容：服务商信息条 + 模型健康方块列表 */
  const renderProviderPane = (data: (typeof providerTabsData)[number]) => {
    const { provider: p, timelines } = data;
    const s = statusLabel(p.status);
    const kw = modelKeyword.trim().toLowerCase();

    // 模型列表以健康时间线为准（含停用模型），按最新状态排序：异常 > 降级 > 正常 > 无调用
    const order: Record<string, number> = { error: 0, degraded: 1, operational: 2, none: 3 };
    const filtered = timelines
      .filter((t) => {
        if (modelTypeFilter && t.modelType !== modelTypeFilter) return false;
        if (!kw) return true;
        return (
          (t.modelCode || '').toLowerCase().includes(kw) ||
          (t.modelName || '').toLowerCase().includes(kw)
        );
      })
      .sort((a, b) => (order[a.latestStatus] ?? 9) - (order[b.latestStatus] ?? 9));

    return (
      <div>
        {/* 服务商信息条：该有的信息全量展示 */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 16,
            padding: '8px 14px',
            marginBottom: 12,
            borderRadius: 8,
            background: '#f8fafc',
            border: '1px solid #e2e8f0',
            fontSize: 13
          }}
        >
          <strong style={{ fontSize: 14 }}>{p.providerName || `provider-${p.providerId}`}</strong>
          <span style={{ color: '#94a3b8', fontSize: 12 }}>ID: {p.providerId}</span>
          <Tag color={s.color}>{s.text}</Tag>
          <StatText label="Model count" value={p.modelCount} />
          <StatText label="Concurrency" value={`${p.running} / ${limitText(p.concurrencyLimit, p.limited)}`} />
          <StatText
            label="Queued"
            value={<Tag color={waitingColor(p.waiting)}>{p.waiting}</Tag>}
          />
          {p.limited ? (
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, minWidth: 160 }}>
              <span style={{ color: '#64748b' }}>Utilization</span>
              <Progress
                percent={p.usagePercent ?? 0}
                size="small"
                status={progressStatus(p.usagePercent) as any}
                style={{ width: 110, margin: 0 }}
              />
            </span>
          ) : (
            <StatText label="Utilization" value="Unlimited concurrency" color="#94a3b8" />
          )}
          <StatText
            label="Healthy"
            value={`Normal ${timelines.filter((t) => t.latestStatus === 'operational').length} · Degraded ${
              data.degradedModels.length
            } · Abnormal ${data.errorModels.length} · No calls ${
              timelines.filter((t) => t.latestStatus === 'none').length
            }`}
            color={
              data.errorModels.length > 0
                ? '#ef4444'
                : data.degradedModels.length > 0
                ? '#f59e0b'
                : timelines.some((t) => t.latestStatus === 'operational')
                ? '#22c55e'
                : '#94a3b8'
            }
          />
          {p.saturated && <Tag color="red">Concurrency saturated</Tag>}
        </div>

        {/* 模型维度：每个模型一行方块时间轴 */}
        {filtered.length === 0 ? (
          <Empty description={timelines.length === 0
            ? (p.providerId === relayId && health ? 'No active relay models' : 'No health data for this provider')
            : 'No matching models'} />
        ) : (
          filtered.map((t) => {
            const q = queueModelByCode.get(t.modelCode);
            const highlighted = highlightModel === t.modelCode;
            return (
              <div
                key={t.modelCode}
                id={`model-health-row-${t.modelCode}`}
                style={{
                  padding: '10px 14px',
                  marginBottom: 10,
                  borderRadius: 8,
                  border: highlighted ? '2px solid #3b82f6' : '1px solid #e2e8f0',
                  boxShadow: highlighted ? '0 0 0 4px rgba(59,130,246,0.15)' : undefined,
                  transition: 'box-shadow .3s, border-color .3s'
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: 10,
                    marginBottom: 8
                  }}
                >
                  <Badge color={HEALTH_COLORS[t.latestStatus]} />
                  <strong>{t.modelName || t.modelCode}</strong>
                  <span style={{ fontSize: 12, color: '#94a3b8' }}>{t.modelCode}</span>
                  {t.modelType && <Tag>{t.modelType}</Tag>}
                  {q?.officialRelayActive && q.providerId !== relayId && (
                    <Tag color="blue">{q.providerName ? `Official relay · ${q.providerName}` : 'Official relay'}</Tag>
                  )}
                  {t.enabled === false && <Tag color="default">Disabled</Tag>}
                  <RouteHealthPopover modelCode={t.modelCode} />
                  <Tag
                    color={
                      t.latestStatus === 'error'
                        ? 'red'
                        : t.latestStatus === 'degraded'
                        ? 'orange'
                        : t.latestStatus === 'none'
                        ? 'default'
                        : 'green'
                    }
                  >
                    {HEALTH_LABELS[t.latestStatus]}
                  </Tag>
                  <span
                    style={{
                      marginLeft: 'auto',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 14,
                      flexWrap: 'wrap',
                      fontSize: 12,
                      color: '#64748b'
                    }}
                  >
                    <AvailabilityBar pct={t.availabilityPct} label="24h" />
                    <AvailabilityBar pct={t.availability7dPct} label="7 days" />
                    <AvailabilityBar pct={t.availability15dPct} label="15 days" />
                    <AvailabilityBar pct={t.availability30dPct} label="30 days" />
                    <span>
                      24h success/failure{' '}
                      <strong style={{ color: '#22c55e' }}>{t.successCount ?? 0}</strong>
                      <span style={{ color: '#cbd5e1' }}> / </span>
                      <strong style={{ color: (t.failCount ?? 0) > 0 ? '#ef4444' : '#94a3b8' }}>
                        {t.failCount ?? 0}
                      </strong>
                    </span>
                    <span>
                      Latest latency <strong style={{ color: '#0f172a' }}>{latencyText(t.latestLatencyMs)}</strong>
                    </span>
                    <span>
                      7-day avg latency{' '}
                      <strong style={{ color: '#0f172a' }}>{latencyText(t.avgLatency7dMs)}</strong>
                    </span>
                    <span>
                      24h average <strong style={{ color: '#0f172a' }}>{latencyText(t.avgLatencyMs)}</strong>
                    </span>
                    {q && (
                      <>
                        <span>
                          Concurrency{' '}
                          <strong
                            style={{ color: q.saturated ? '#ef4444' : '#0f172a' }}
                          >{`${q.running} / ${limitText(q.concurrencyLimit, q.limited)}`}</strong>
                        </span>
                        <span>
                          Queued <strong style={{ color: q.waiting > 0 ? '#3b82f6' : '#0f172a' }}>{q.waiting}</strong>
                        </span>
                        <span>
                          Last {snapshot?.usageWindowHours ?? 24}h calls{' '}
                          <strong style={{ color: '#0f172a' }}>{q.recentUsage ?? '-'}</strong>
                        </span>
                      </>
                    )}
                  </span>
                </div>
                <HealthStrip timeline={t} />
              </div>
            );
          })
        )}
      </div>
    );
  };

  const generatedAtText = snapshot
    ? new Date(snapshot.generatedAt).toLocaleTimeString('en-US', { hour12: false })
    : '-';

  const tabItems = providerTabsData.map((d) => {
    const p = d.provider;
    const hasError = d.errorModels.length > 0;
    const hasDegraded = d.degradedModels.length > 0;
    const hasOperational = d.timelines.some((t) => t.latestStatus === 'operational');
    const dotColor = hasError
      ? HEALTH_COLORS.error
      : hasDegraded
      ? HEALTH_COLORS.degraded
      : hasOperational
      ? HEALTH_COLORS.operational
      : HEALTH_COLORS.none;
    return {
      key: String(p.providerId),
      label: (
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <span
            style={{ width: 8, height: 8, borderRadius: '50%', background: dotColor, display: 'inline-block' }}
          />
          <span>
            {p.providerName || `provider-${p.providerId}`} (concurrency {p.running}/
            {limitText(p.concurrencyLimit, p.limited)})
          </span>
          {p.status !== '0' && <Tag style={{ marginInlineEnd: 0 }}>Disabled</Tag>}
          {hasError && (
            <Tag color="red" style={{ marginInlineEnd: 0 }}>
              {d.errorModels.length}  abnormal
            </Tag>
          )}
        </span>
      ),
      children: renderProviderPane(d)
    };
  });

  return (
    <div className="crud-page">
      {errMsg && <Alert type="error" showIcon style={{ marginBottom: 12 }} message={errMsg} closable />}

      <PageCard
        title={
          <Space>
            <ThunderboltOutlined />
            <span>Model monitoring</span>
          </Space>
        }
        extra={
          <Space wrap>
            <span style={{ color: '#64748b' }}>
              Data updated at  <strong>{generatedAtText}</strong>
            </span>
            <span style={{ color: '#cbd5e1' }}>|</span>
            <span>Auto refresh</span>
            <Switch checked={autoRefresh} onChange={setAutoRefresh} size="small" />
            <Radio.Group
              size="small"
              value={intervalSec}
              onChange={(e) => setIntervalSec(e.target.value)}
              optionType="button"
              buttonStyle="solid"
              options={REFRESH_OPTIONS.map((s) => ({ label: `${s}s`, value: s }))}
            />
            <Button icon={<ReloadOutlined />} size="small" onClick={() => load(false)}>
              Refresh now
            </Button>
          </Space>
        }
      >
        {/* 1. 健康总览横幅：整体状态 + 异常模型悬浮清单（点击定位） */}
        {renderHealthBanner()}
        {/* 2. AI 算力概览：文字型紧凑一行 */}
        {renderCapacityLine()}
      </PageCard>

      <PageCard
        title="Provider / model status"
        className="page-card"
        bodyStyle={{ paddingTop: 4 }}
        extra={
          <Space wrap>
            <Radio.Group
              size="small"
              value={enabledFilter}
              onChange={(e) => setEnabledFilter(e.target.value)}
              optionType="button"
              buttonStyle="solid"
              options={[
                { label: 'Enabled', value: 'enabled' },
                { label: 'Disabled', value: 'disabled' },
                { label: 'All', value: 'all' }
              ]}
            />
            <Input.Search
              size="small"
              allowClear
              placeholder="Search model name / code"
              style={{ width: 200 }}
              value={modelKeyword}
              onChange={(e) => setModelKeyword(e.target.value)}
            />
            <Select
              size="small"
              allowClear
              placeholder="Model category"
              style={{ width: 130 }}
              value={modelTypeFilter}
              onChange={setModelTypeFilter}
              options={modelTypeOptions}
            />
          </Space>
        }
      >
        <Spin spinning={loading && !snapshot}>
          {tabItems.length === 0 ? (
            <Empty description="No provider data" />
          ) : (
            <Tabs
              items={tabItems}
              activeKey={selectedProvider ? String(selectedProvider.provider.providerId) : undefined}
              onChange={setActiveProviderKey}
              size="small"
            />
          )}
        </Spin>
      </PageCard>
    </div>
  );
}
