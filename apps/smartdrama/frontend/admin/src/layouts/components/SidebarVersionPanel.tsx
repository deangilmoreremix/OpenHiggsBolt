import React, { useEffect, useState } from 'react';
import { Button, Popover, Spin, Tooltip } from 'antd';
import {
  CheckCircleFilled,
  CloudDownloadOutlined,
  DownOutlined,
  ExclamationCircleFilled,
  GithubOutlined,
  LinkOutlined,
  ReloadOutlined,
  RightOutlined
} from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';

import { useUpgradeStore } from '@/store/useUpgradeStore';

/** SmartDrama: hides release and tutorial pages published by the upstream project. */
const ownLink = (url?: string) => (url && !/gzxx|aidstudio/i.test(url) ? url : undefined);

interface Props {
  collapsed: boolean;
}

type VersionState = 'current' | 'update' | 'error';

/**
 * 品牌区版本入口。
 *
 * 只允许点击触发，避免 hover 与 click 同时控制浮层时出现闪退、误跳转；
 * 版本详情与升级页共享同一状态，任一处检查更新后都会全局联动。
 */
export default function SidebarVersionPanel({ collapsed }: Props) {
  const [open, setOpen] = useState(false);
  const status = useUpgradeStore((state) => state.status);
  const checking = useUpgradeStore((state) => state.checking);
  const loadStatus = useUpgradeStore((state) => state.loadStatus);
  const navigate = useNavigate();

  useEffect(() => {
    // 已有共享快照（如从升级页返回）时不重复请求。
    if (!useUpgradeStore.getState().status) {
      loadStatus(false).catch(() => undefined);
    }
  }, [loadStatus]);

  if (collapsed || !status) return null;

  const version = status.currentVersion ? `v${status.currentVersion}` : '-';
  const rollbackCount = status.rollbackReleases?.length || 0;
  const state: VersionState = status.hasUpdate ? 'update' : status.checkError ? 'error' : 'current';
  const isBeta = status.latestChannel === 'beta' || /-(beta|rc)/i.test(status.currentVersion || '');
  const channelLabel = isBeta ? 'Beta' : 'Stable';
  const statusLabel = state === 'update' ? 'New version found' : state === 'error' ? 'Check failed' : 'Up to date';
  const statusDescription = state === 'update'
    ? `New version v${status.latestVersion || '-'} is released. Go to the Upgrade Center to view the release notes.`
    : state === 'error'
      ? 'Unable to reach the version source. Check again or go to the Upgrade Center for diagnostics.'
      : 'The current version is running normally. No upgrade needed.';

  const goUpgradeCenter = () => {
    setOpen(false);
    navigate('/system/upgrade');
  };

  const content = (
    <div className={`version-popover is-${state}`} onClick={(event) => event.stopPropagation()}>
      <div className="version-popover__header">
        <div>
          <div className="version-popover__eyebrow">Version status</div>
          <div className="version-popover__caption">SmartDrama Version Center</div>
        </div>
        <Tooltip title="Check for updates again" placement="left">
          <Button
            className="version-popover__refresh"
            type="text"
            shape="circle"
            aria-label="Check for updates again"
            icon={<ReloadOutlined spin={checking} />}
            disabled={checking}
            onClick={(event) => {
              event.stopPropagation();
              loadStatus(true).catch(() => undefined);
            }}
          />
        </Tooltip>
      </div>

      <div className="version-popover__hero">
        <div className="version-popover__state-icon" aria-hidden="true">
          {state === 'current' && <CheckCircleFilled />}
          {state === 'update' && <CloudDownloadOutlined />}
          {state === 'error' && <ExclamationCircleFilled />}
        </div>
        <div className="version-popover__hero-content">
          <div className="version-popover__version-row">
            <strong>{version}</strong>
            <span className="version-popover__status-tag">{statusLabel}</span>
          </div>
          <p>{statusDescription}</p>
        </div>
      </div>

      {state === 'update' && (
        <div className="version-popover__update-note">
          <span>Latest available version</span>
          <strong>v{status.latestVersion || '-'}</strong>
          {status.latestChannel === 'beta' && <em>Beta</em>}
        </div>
      )}

      <div className="version-popover__facts">
        <div>
          <span>Release channel</span>
          <strong>{channelLabel}</strong>
        </div>
        <div>
          <span>Rollback versions</span>
          <strong>{rollbackCount > 0 ? `${rollbackCount} ` : 'None'}</strong>
        </div>
      </div>

      {(ownLink(status.giteeReleaseUrl) || ownLink(status.githubReleaseUrl) || ownLink(status.docsUrl)) && (
        <div className="version-popover__resources">
          <span className="version-popover__resources-label">Releases and help</span>
          <div className="version-popover__resource-links">
            {ownLink(status.giteeReleaseUrl) && (
              <a href={ownLink(status.giteeReleaseUrl)} target="_blank" rel="noreferrer" onClick={() => setOpen(false)}>
                <LinkOutlined /> Gitee
              </a>
            )}
            {ownLink(status.githubReleaseUrl) && (
              <a href={ownLink(status.githubReleaseUrl)} target="_blank" rel="noreferrer" onClick={() => setOpen(false)}>
                <GithubOutlined /> GitHub
              </a>
            )}
            {ownLink(status.docsUrl) && (
              <a href={ownLink(status.docsUrl)} target="_blank" rel="noreferrer" onClick={() => setOpen(false)}>
                <LinkOutlined /> Tutorial
              </a>
            )}
          </div>
        </div>
      )}

      <div className="version-popover__footer">
        <span>{status.checkedAt ? `Last checked ${status.checkedAt}` : 'Version status comes from the official update source'}</span>
        <button type="button" onClick={goUpgradeCenter}>
          {state === 'update' ? 'Go to Upgrade Center' : 'View upgrade settings'}
          <RightOutlined />
        </button>
      </div>
    </div>
  );

  return (
    <Popover
      content={content}
      trigger="click"
      open={open}
      onOpenChange={setOpen}
      placement="bottomLeft"
      arrow={false}
      overlayClassName="sidebar-version-popover"
    >
      <button
        className={`sidebar-version-trigger is-${state}${open ? ' is-open' : ''}`}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={`Current version ${version}, ${statusLabel}`}
      >
        {checking ? <Spin size="small" /> : <span className="sidebar-version-trigger__dot" />}
        <span className="sidebar-version-trigger__version">{version}</span>
        {status.hasUpdate && <span className="sidebar-version-trigger__badge">Update available</span>}
        <DownOutlined className="sidebar-version-trigger__arrow" />
      </button>
    </Popover>
  );
}
