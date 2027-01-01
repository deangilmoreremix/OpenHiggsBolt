import { withAppBasePath } from '@/utils/appBasePath'
import type { Metadata, Viewport } from 'next'
import { AntdRegistry } from '@ant-design/nextjs-registry'
import { AntdThemeProvider } from '@/components/app/AntdThemeProvider'
import { StudioNotificationProvider } from '@/hooks/studio/useStudioNotifications'
import { ClerkGate } from '@/components/auth/ClerkGate'
import { AppBootstrap } from '@/components/app/AppBootstrap'
import { AppShellOverlay } from '@/components/app/AppShellOverlay'
import { RouteGuard } from '@/components/app/RouteGuard'
import { ViewportScaleEffect } from '@/components/app/ViewportScaleEffect'
import OnboardingProvider from '@/components/onboarding/OnboardingProvider'
import { STUDIO_FREE_THEME_BOOTSTRAP_SCRIPT } from '@/utils/studio/studioFreeTheme'
import { BRAND_BOOTSTRAP_SCRIPT } from '@/config/brand'
import { AccountSettingsHost } from '@/components/account/AccountSettingsHost'
import { V10_THEME_BOOTSTRAP_SCRIPT } from '@/utils/v10Surface'
import { CreditConsumeHost } from '@/components/common/recharge/CreditConsumeHost'

import './globals.css'
import 'antd/dist/reset.css'
/* 以下引入顺序与原 Nuxt 项目 nuxt.config.ts 的 css 数组一致，顺序即优先级，勿调整 */
import '@/assets/css/root-font-size.css'
import '@/assets/css/main.css'
import '@/assets/css/home-theme.css'
import '@/assets/css/home-legacy-page.css'
import '@/assets/css/home-new-page.css'
import '@/assets/css/home-new-sidebar.css'
import '@/assets/css/home-new-compact-viewport.css'
import '@/assets/css/create-flow-compact-viewport.css'
import '@/assets/css/compact-viewport-btn-radius.css'
import '@/assets/css/create-steps-ant-overrides.css'
import '@/assets/css/auth-dark-field.css'
import '@/assets/css/app-confirm-modal.css'
import '@/assets/css/viewport-compact-scale-overrides.css'
import '@/assets/css/viewport-large-scale-overrides.css'
import '@/assets/css/viewport-wide-range.css'
import '@/assets/css/storyboard-step-shared.css'
import '@/assets/css/scp-step-shared.css'
import '@/assets/css/shimmer-image.css'
import '@/assets/css/video-play-btn.css'
import '@/assets/css/asset-card-cancel-hint.css'
import '@/assets/css/empty-image-icon.css'
import '@/assets/css/aid-portal-root.css'
import '@/assets/font/font.css'
import '@/assets/css/v10-ui.css'
import '@/assets/css/brand.css'

const baiduSiteVerification = process.env.NEXT_PUBLIC_BAIDU_SITE_VERIFICATION?.trim()

export const metadata: Metadata = {
  title: {
    default: 'SmartDrama · AI Comic Drama Workflow Guide',
    template: '%s - SmartDrama'
  },
  description: 'SmartDrama is an all-in-one platform for AI comic dramas, AI comics and AI video. It covers ideas, scripts, character and scene design, storyboards, AI art, voice-over and final output, helping creators and content teams produce finished works efficiently.',
  keywords: ['AI video', 'AI creation', 'Script', 'Storyboard', 'Video generation'],
  robots: { index: true, follow: true },
  openGraph: {
    title: 'SmartDrama · AI Comic Drama Workflow Guide',
    description: 'SmartDrama,AI comic drama,AI comics,AI video,AI short drama,AI film,novel promos,AI art,AI storyboard,AI voice-over,image to video,text to video,all-in-one AI creation platform',
    type: 'website',
    locale: 'en_US'
  },
  twitter: {
    card: 'summary',
    title: 'SmartDrama - AI Comic Drama Workflow Guide',
    description: 'SmartDrama is an all-in-one platform for AI comic dramas, AI comics and AI video. It covers ideas, scripts, character and scene design, storyboards, AI art, voice-over and final output, helping creators and content teams produce finished works efficiently.'
  },
  icons: {
    icon: [{ url: withAppBasePath('/favicon.svg'), type: 'image/svg+xml' }],
    apple: [{ url: withAppBasePath('/favicon.svg') }]
  },
  ...(baiduSiteVerification
    ? {
        verification: {
          other: {
            'baidu-site-verification': baiduSiteVerification
          }
        }
      }
    : {})
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-US" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: BRAND_BOOTSTRAP_SCRIPT }} />
        <script dangerouslySetInnerHTML={{ __html: STUDIO_FREE_THEME_BOOTSTRAP_SCRIPT }} />
        <script dangerouslySetInnerHTML={{ __html: V10_THEME_BOOTSTRAP_SCRIPT }} />
      </head>
      <body>
        <AntdRegistry>
          <AntdThemeProvider>
            <ClerkGate>
            <AppBootstrap />
            <ViewportScaleEffect />
            {/* 新手引导全局提供者（原 plugins/onboarding.client.ts + 引导组件挂载） */}
            <OnboardingProvider />
            <StudioNotificationProvider>
              <RouteGuard>{children}</RouteGuard>
            </StudioNotificationProvider>
            <AccountSettingsHost />
            <CreditConsumeHost />
            {/* 应用根壳遮罩（原 app.vue）：全局 loading + 跨壳层路由遮罩，仅覆盖不卸载页面子树 */}
            <AppShellOverlay />
            </ClerkGate>
          </AntdThemeProvider>
        </AntdRegistry>
        <div id="aid-portal-root" />
      </body>
    </html>
  )
}
