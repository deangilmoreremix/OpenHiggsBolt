import React from 'react';
import { Badge, Button, Card, Col, Row, Space, Spin, Tag, Tooltip, Typography } from 'antd';
import {
  ArrowRightOutlined,
  CheckCircleOutlined,
  ClockCircleOutlined,
  ReloadOutlined,
  WarningOutlined
} from '@ant-design/icons';
import dayjs from 'dayjs';
import { useNavigate } from 'react-router-dom';

import {
  MEDIA_TASK_ANOMALY_ROUTE,
  MediaTaskAnomalyLatest
} from '@/api/system/mediaTaskAnomaly';
import { useMediaTaskAnomalySummary } from '@/store/useMediaTaskAnomalySummaryStore';
import './style.less';

const { Text } = Typography;

export function formatWaitingTime(seconds?: number | null) {
  if (seconds === null || seconds === undefined) return '-';
  const total = Math.max(0, Math.floor(Number(seconds) || 0));
  if (total < 60) return `${total} s`;
  const days = Math.floor(total / 86400);
  const hours = Math.floor((total % 86400) / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  if (days > 0) return `${days} d ${hours} h`;
  if (hours > 0) return `${hours} h ${minutes} min`;
  return `${minutes} min`;
}

function latestText(latest?: MediaTaskAnomalyLatest | null) {
  if (!latest) return 'No pending anomalies';
  const pieces = [`Task ${latest.taskId}`];
  if (latest.mediaType) pieces.push(latest.mediaType);
  if (latest.anomalyType) pieces.push(latest.anomalyType);
  return pieces.join(' · ');
}

export function MediaTaskAnomalyHeaderEntry() {
  const navigate = useNavigate();
  const { summary, loading, error } = useMediaTaskAnomalySummary();
  const count = summary?.pendingCount || 0;

  return (
    <Tooltip title={error ? 'Anomaly summary unavailable' : count > 0 ? `There are ${count} abnormal tasks pending` : 'Abnormal tasks'}>
      <Badge count={count} overflowCount={99} size="small" offset={[-2, 2]}>
        <Button
          type="text"
          className={`media-task-anomaly-entry${count > 0 ? ' is-pending' : ''}`}
          icon={<WarningOutlined spin={loading && !summary} />}
          aria-label={count > 0 ? `Abnormal tasks, ${count} pending` : 'Abnormal tasks'}
          onClick={() => navigate(MEDIA_TASK_ANOMALY_ROUTE)}
        >
          <span className="media-task-anomaly-entry__label">Abnormal tasks</span>
        </Button>
      </Badge>
    </Tooltip>
  );
}

export function MediaTaskAnomalyDashboardCard() {
  const navigate = useNavigate();
  const { summary, loading, error } = useMediaTaskAnomalySummary();
  const count = summary?.pendingCount || 0;
  const latest = summary?.latestAnomaly;

  return (
    <Spin spinning={loading && !summary}>
      <Card className={`media-task-anomaly-card${count > 0 ? ' is-pending' : ''}`} bordered={false}>
        <div className="media-task-anomaly-card__head">
          <Space size={9}>
            <span className="media-task-anomaly-card__icon">
              {count > 0 ? <WarningOutlined /> : <CheckCircleOutlined />}
            </span>
            <div>
              <strong>Pending abnormal tasks</strong>
              <div className="media-task-anomaly-card__hint">
                {error ? 'Summary unavailable; will retry automatically' : `Auto refresh every ${summary?.adminRefreshSeconds || 60} seconds`}
              </div>
            </div>
          </Space>
          <Button type="link" icon={<ArrowRightOutlined />} onClick={() => navigate(MEDIA_TASK_ANOMALY_ROUTE)}>
            Handle now
          </Button>
        </div>
        <Row gutter={[24, 14]} align="middle">
          <Col xs={24} sm={8} lg={6}>
            <div className="media-task-anomaly-card__metric">
              <span>Pending</span>
              <b className={count > 0 ? 'is-warning' : ''}>{count.toLocaleString('en-US')}</b>
              <small>items</small>
            </div>
          </Col>
          <Col xs={24} sm={8} lg={6}>
            <div className="media-task-anomaly-card__metric">
              <span>Longest wait</span>
              <b>{formatWaitingTime(summary?.longestWaitingSeconds)}</b>
            </div>
          </Col>
          <Col xs={24} sm={8} lg={12}>
            <div className="media-task-anomaly-card__latest">
              <span>Latest anomaly</span>
              <Tooltip title={latestText(latest)}>
                <Text ellipsis>{latestText(latest)}</Text>
              </Tooltip>
              <small>{latest?.detectedAt ? dayjs(latest.detectedAt).format('YYYY-MM-DD HH:mm:ss') : '-'}</small>
            </div>
          </Col>
        </Row>
      </Card>
    </Spin>
  );
}

export function MediaTaskAnomalyPageSummary() {
  const { summary, loading, error, refresh } = useMediaTaskAnomalySummary();
  const count = summary?.pendingCount || 0;
  return (
    <div className="media-task-anomaly-page-summary">
      <div className="media-task-anomaly-page-summary__item">
        <span>Pending count</span>
        <b className={count > 0 ? 'is-warning' : ''}>{count.toLocaleString('en-US')}</b>
      </div>
      <div className="media-task-anomaly-page-summary__divider" />
      <div className="media-task-anomaly-page-summary__item">
        <span>Longest wait</span>
        <b>{formatWaitingTime(summary?.longestWaitingSeconds)}</b>
      </div>
      <div className="media-task-anomaly-page-summary__divider" />
      <div className="media-task-anomaly-page-summary__recent">
        <span>Latest anomaly</span>
        <Text ellipsis>{latestText(summary?.latestAnomaly)}</Text>
      </div>
      <Tag icon={error ? <WarningOutlined /> : <ClockCircleOutlined />} color={error ? 'error' : 'default'}>
        {error ? 'Failed to load summary' : `${summary?.adminRefreshSeconds || 60}s refresh`}
      </Tag>
      <Button size="small" icon={<ReloadOutlined spin={loading} />} onClick={() => refresh(true).catch(() => undefined)}>
        Refresh summary
      </Button>
    </div>
  );
}
