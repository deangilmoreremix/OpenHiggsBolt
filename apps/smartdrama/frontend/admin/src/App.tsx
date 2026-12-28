import React, { useEffect } from 'react';
import { ConfigProvider, App as AntApp } from 'antd';
import enUS from 'antd/locale/en_US';
import dayjs from 'dayjs';
import 'dayjs/locale/en';

import AppRouter from '@/router';
import { useAppTheme } from '@/hooks/useTheme';
import { useAdminBrandStore } from '@/store/useAdminBrandStore';

dayjs.locale('en');

export default function App() {
  const theme = useAppTheme();
  const loadBrand = useAdminBrandStore((s) => s.load);

  // 启动时拉取品牌图配置，尽早替换页签图标
  useEffect(() => {
    loadBrand();
  }, [loadBrand]);

  return (
    <ConfigProvider locale={enUS} theme={theme as any} componentSize="middle">
      <AntApp>
        <AppRouter />
      </AntApp>
    </ConfigProvider>
  );
}
