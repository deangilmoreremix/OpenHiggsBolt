import React, { useEffect, useState } from 'react';
import { Alert, Button } from 'antd';
import { useNavigate } from 'react-router-dom';
import { usePermissionStore, type AppRoute } from '@/store/usePermissionStore';
import { getStorageStatus, STORAGE_STATUS_CHANGED, type StorageState } from '@/api/aidconfig/storageStatus';

function findConfigPath(routes: AppRoute[], parent = ''): string | undefined {
  for (const route of routes) {
    const path = route.path.startsWith('/') ? route.path : `${parent}/${route.path}`;
    if (route.view === 'aidconfig/aidconfig/index' || route.view === 'aidconfig/aidconfig') return path;
    const child = route.children && findConfigPath(route.children, path);
    if (child) return child;
  }
  return undefined;
}

export default function StorageConfigNotice() {
  const [state, setState] = useState<StorageState | 'UNKNOWN'>();
  const [checking, setChecking] = useState(false);
  const routes = usePermissionStore((s) => s.routes);
  const navigate = useNavigate();
  const path = findConfigPath(routes);

  useEffect(() => {
    let alive = true;
    const check = (force = false) => {
      if (alive) setChecking(true);
      void getStorageStatus(force).then((value) => { if (alive) setState(value); })
        .catch(() => { if (alive) setState('UNKNOWN'); })
        .finally(() => { if (alive) setChecking(false); });
    };
    const changed = () => check(true);
    const visible = () => { if (!document.hidden) check(); };
    check();
    const timer = window.setInterval(visible, 60000);
    window.addEventListener(STORAGE_STATUS_CHANGED, changed);
    document.addEventListener('visibilitychange', visible);
    return () => {
      alive = false;
      clearInterval(timer);
      window.removeEventListener(STORAGE_STATUS_CHANGED, changed);
      document.removeEventListener('visibilitychange', visible);
    };
  }, []);

  if (!state || state === 'READY') return null;
  const text = state === 'UNCONFIGURED'
    ? 'The file storage resource access URL is not configured correctly. Enter it manually, then save and sync the configuration, otherwise images and other resources may not display or be usable for generation.'
    : state === 'UNSYNCED'
      ? 'File storage configuration is not synced. Saving does not apply it; open File Storage, verify the resource access URL, then click “Sync configuration”.'
      : 'File storage configuration status is not yet confirmed. Please check again; this notice disappears once the configuration is confirmed effective.';
  return (
    <Alert className="app-layout__storage-notice" role="alert" showIcon type="warning"
      message={text}
      description={!path && 'Ask an administrator with global business configuration permission to complete the setup.'}
      action={state === 'UNKNOWN'
        ? <Button size="small" loading={checking} onClick={() => window.dispatchEvent(new Event(STORAGE_STATUS_CHANGED))}>Check again</Button>
        : path && <Button size="small" onClick={() => navigate(`${path}?category=oss&focus=resourceAccessDomain`)}>Go to resource access URL</Button>}
    />
  );
}
