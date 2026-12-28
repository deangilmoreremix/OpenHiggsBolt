'use client'

import {
  ApiOutlined,
  ContactsOutlined,
  DeleteOutlined,
  HistoryOutlined,
  LaptopOutlined,
  LockOutlined,
  WechatOutlined
} from '@ant-design/icons'
import { Button,ConfigProvider,Drawer,Spin } from 'antd'
import { V10_ANTD_THEME,V10_LIGHT_ANTD_THEME } from '@/config/v10Theme'
import { useV10Theme } from '@/utils/v10ThemePreference'
import { usePathname,useRouter } from 'next/navigation'
import { useCallback,useEffect,useState } from 'react'
import { closeAccountSettings,useAccountSettingsStore,type AccountSettingsSection } from '~/stores/accountSettings'
import { useUserStore } from '~/stores/user'
import type { AccountSecurityData } from '~/types/business-api'
import { accountApiErrorMessage } from '~/utils/accountSecurity'
import { accountSecurity } from '~/utils/businessApi'
import {
  AccountCancelSection,
  AccountContactSection,
  AccountLoginHistorySection,
  AccountPasswordSection,
  AccountSessionsSection,
  AccountWechatSection
} from './AccountSettingsSections'
import { MuapiKeySection } from './MuapiKeySection'
import { useAccountVerificationCode } from './useAccountVerificationCode'
import { isClerkMode, signOutUser } from '~/utils/clerkAuth'
import './account-settings.css'

const NAV_ITEMS: Array<{
  key: AccountSettingsSection
  label: string
  icon: typeof LockOutlined
  danger?: boolean
}> = [
  { key: 'password', label: 'Change password', icon: LockOutlined },
  { key: 'contact', label: 'Phone or email', icon: ContactsOutlined },
  { key: 'wechat', label: 'WeChat binding', icon: WechatOutlined },
  { key: 'muapi', label: 'MuAPI key', icon: ApiOutlined },
  { key: 'sessions', label: 'Devices and sessions', icon: LaptopOutlined },
  { key: 'history', label: 'Login history', icon: HistoryOutlined },
  { key: 'cancel', label: 'Delete account', icon: DeleteOutlined, danger: true }
]

/** Clerk owns credentials, so only AID's own session screens remain. */
const CLERK_SECTIONS: AccountSettingsSection[] = ['muapi', 'sessions', 'history']

export function AccountSettingsHost() {
  const theme = useV10Theme()
  const open = useAccountSettingsStore((state) => state.open)
  const requested = useAccountSettingsStore((state) => state.section)
  const section = isClerkMode() && !CLERK_SECTIONS.includes(requested) ? 'sessions' : requested
  const setSection = useAccountSettingsStore((state) => state.setSection)
  const token = useUserStore((state) => state.token)
  const pathname = usePathname()
  const router = useRouter()
  const codes = useAccountVerificationCode()
  const [security, setSecurity] = useState<AccountSecurityData | null>(null)
  const [loading, setLoading] = useState(false)
  const [loadError, setLoadError] = useState('')

  const refreshSecurity = useCallback(async () => {
    setLoading(true)
    setLoadError('')
    try {
      setSecurity(await accountSecurity())
      void useUserStore.getState().fetchProfile()
    } catch (error) {
      setLoadError(accountApiErrorMessage(error, 'Failed to load account security information'))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (!open) return
    if (!token) {
      closeAccountSettings()
      return
    }
    void refreshSecurity()
  }, [open, refreshSecurity, token])

  useEffect(() => {
    if (open) closeAccountSettings()
    // 切换页面时关闭账号设置，避免跨页面残留遮罩。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname])

  const handleAuthInvalidated = useCallback(() => {
    closeAccountSettings()
    signOutUser()
    router.replace('/')
  }, [router])

  const sectionProps = security
    ? { security, codes, refreshSecurity, onAuthInvalidated: handleAuthInvalidated }
    : null

  return (
    <ConfigProvider theme={theme === 'paper' ? V10_LIGHT_ANTD_THEME : V10_ANTD_THEME}>
    <Drawer
      open={open}
      onClose={closeAccountSettings}
      title="Account settings"
      size="min(920px, calc(100vw - 24px))"
      rootClassName={`account-settings-drawer account-settings-drawer--${theme}`}
      destroyOnHidden
      mask={{ closable: true }}
      styles={{ mask: { pointerEvents: open ? 'auto' : 'none' } }}
    >
      <div id="account-settings-captcha-box" className="account-settings__captcha" aria-hidden="true" />
      <div className="account-settings__layout">
        <nav className="account-settings__nav" aria-label="Account settings sections">
          {NAV_ITEMS.filter((item) => !isClerkMode() || CLERK_SECTIONS.includes(item.key)).map((item) => {
            const Icon = item.icon
            return (
              <button
                key={item.key}
                type="button"
                className={`${section === item.key ? 'is-active' : ''}${item.danger ? ' is-danger' : ''}`}
                onClick={() => setSection(item.key)}
              >
                <span className="account-settings__nav-icon">
                  <Icon />
                </span>
                <span>{item.label}</span>
              </button>
            )
          })}
        </nav>
        <main className="account-settings__content">
          {loading && !security ? (
            <div className="account-settings__loading"><Spin /><span>Loading account information…</span></div>
          ) : loadError && !security ? (
            <div className="account-settings__load-error"><span>{loadError}</span><Button onClick={() => void refreshSecurity()}>Reload</Button></div>
          ) : sectionProps ? (
            <>
              {section === 'password' && <AccountPasswordSection {...sectionProps} />}
              {section === 'contact' && <AccountContactSection {...sectionProps} />}
              {section === 'wechat' && <AccountWechatSection {...sectionProps} />}
              {section === 'sessions' && <AccountSessionsSection {...sectionProps} />}
              {section === 'muapi' && <MuapiKeySection />}
              {section === 'history' && <AccountLoginHistorySection />}
              {section === 'cancel' && <AccountCancelSection {...sectionProps} />}
            </>
          ) : null}
        </main>
      </div>
    </Drawer>
    </ConfigProvider>
  )
}
