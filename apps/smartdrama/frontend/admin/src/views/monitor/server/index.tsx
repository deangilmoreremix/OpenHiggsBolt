import React, { useState } from 'react';
import { Tabs } from 'antd';
import { CloudServerOutlined, DatabaseOutlined, ControlOutlined } from '@ant-design/icons';

import PageHeader from '@/components/PageHeader';
import ServerPanel from './ServerPanel';
import CacheOverviewPanel from './CacheOverviewPanel';
import CacheManagePanel from './CacheManagePanel';

/**
 * 服务与缓存监控（需求12：合并 服务监控 / 缓存监控 / 缓存列表）
 * 通过 Tab 切换，缓存管理为重点优化项。
 */
export default function ServerAndCachePage() {
  const [active, setActive] = useState('server');

  return (
    <div className="crud-page">
      <PageHeader title="Service monitoring" desc="Live server status and Redis cache information" />
      <Tabs
        activeKey={active}
        onChange={setActive}
        destroyInactiveTabPane
        items={[
          {
            key: 'server',
            label: <span><CloudServerOutlined /> Service monitoring</span>,
            children: <ServerPanel />
          },
          {
            key: 'cacheOverview',
            label: <span><DatabaseOutlined /> Cache overview</span>,
            children: <CacheOverviewPanel />
          },
          {
            key: 'cacheManage',
            label: <span><ControlOutlined /> Cache management</span>,
            children: <CacheManagePanel />
          }
        ]}
      />
    </div>
  );
}
