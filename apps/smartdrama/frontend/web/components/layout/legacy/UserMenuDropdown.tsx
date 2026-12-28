'use client'

import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react'
import type { CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import { Switch, Tooltip, message } from 'antd'
import {
  QuestionCircleOutlined,
  DollarCircleOutlined,
  WalletOutlined,
  HistoryOutlined,
  LogoutOutlined,
  BellOutlined,
  GiftOutlined
} from '@ant-design/icons'
import { useOnboardingEngine } from '~/composables/useOnboardingEngine'
import { useOnboardingStore } from '~/stores/onboarding'
import { useAuthPublicConfig } from '~/composables/useAuthPublicConfig'
import { useWechatNotifyPreference } from '~/composables/useWechatNotifyPreference'
import { useUserStore } from '~/stores/user'
import { assetUrl } from '~/utils/assetUrl'
import { useUnreadStudioNotifications } from '~/hooks/studio/useStudioNotifications'
import { NotificationBadge } from '~/components/common/NotificationBadge'
import groupAvtorMod from '~/assets/img/home/Group-avtor.svg'
import './UserMenuDropdown.css'
import { ThemePreference } from '~/components/common/ThemePreference'

const groupAvtorUrl = assetUrl(groupAvtorMod)

export interface UserMenuDropdownProps {
  open: boolean
  /** fixed 定位，由父级根据触发按钮计算 */
  floatingStyle?: Record<string, string>
  onFaq: () => void
  onBilling: () => void
  onRecharge: () => void
  onCreditConsume: () => void
  onNotifications: () => void
  onInvite: () => void
  onLogout: () => void
}

/** 原 defineExpose({ floatingRoot })：父级点击外部判定需要读浮层根节点 */
export interface UserMenuDropdownHandle {
  floatingRoot: HTMLElement | null
}

export const UserMenuDropdown = forwardRef<UserMenuDropdownHandle, UserMenuDropdownProps>(
  function UserMenuDropdown(
    { open, floatingStyle = {}, onFaq, onBilling, onRecharge, onCreditConsume, onNotifications, onInvite, onLogout },
    ref
  ) {
    const user = useUserStore((s) => s.user)
    const unreadCount = useUnreadStudioNotifications()
    const globalDismissed = useOnboardingStore((s) => s.globalDismissed)
    const onboardingEngine = useOnboardingEngine()
    const { invitePromotionEnabled, loadPublicConfig } = useAuthPublicConfig()
    const {
      showWechatNotifyRow,
      wechatNotifyChecked,
      wechatNotifySwitchDisabled,
      toggling: notifyToggling,
      loadPreference,
      setWechatNotifyEnabled
    } = useWechatNotifyPreference()

    useEffect(() => {
      if (open) {
        void loadPreference(true)
        void loadPublicConfig()
      }
    }, [open, loadPreference, loadPublicConfig])

    async function onWechatNotifyChange(checked: boolean | string | number) {
      const result = await setWechatNotifyEnabled(Boolean(checked))
      if (!result.ok && result.message) {
        message.error(result.message)
      }
    }

    async function onDismissGuidance() {
      await onboardingEngine.setGlobalDismissed(true)
      message.success('Onboarding guide turned off')
    }

    const userAvatarUrl = user?.avatar?.trim() || groupAvtorUrl

    const menuCardUserName = (() => {
      const u = user
      const name = u?.nickName?.trim()
      if (name) return name
      if (u?.email?.trim()) return u.email.trim()
      if (u?.id) return `ID${u.id}`
      return 'User'
    })()

    const menuCardUserSub = (() => {
      const u = user
      if (!u?.id) return ''
      if (u.username?.trim()) return `ID:${u.id}`
      return ''
    })()

    const menuCardUserTitle = (() => {
      const u = user
      if (!u) return ''
      const parts = [u.username, u.id ? `ID${u.id}` : '', u.email].filter(Boolean) as string[]
      return parts.join(' · ')
    })()

    const floatingRootRef = useRef<HTMLDivElement | null>(null)

    useImperativeHandle(ref, () => ({
      get floatingRoot() {
        return floatingRootRef.current
      }
    }))

    if (!open || typeof document === 'undefined') return null

    return createPortal(
      <div
        ref={floatingRootRef}
        className="user-menu-dropdown"
        style={floatingStyle as CSSProperties}
        role="menu"
        aria-label="User menu"
      >
        <div className="user-menu-dropdown__header">
          <div className="user-menu-dropdown__avatar" aria-hidden="true">
            <img src={userAvatarUrl} alt="" width={44} height={44} />
          </div>
          <div className="user-menu-dropdown__meta">
            <span className="user-menu-dropdown__name" title={menuCardUserTitle}>
              {menuCardUserName}
            </span>
            {menuCardUserSub ? (
              <span className="user-menu-dropdown__sub">{menuCardUserSub}</span>
            ) : null}
          </div>
        </div>
        {showWechatNotifyRow ? (
          <div className="user-menu-dropdown__wechat-notify">
            <Tooltip title={wechatNotifySwitchDisabled ? 'Bind WeChat first' : ''} placement="top">
              <div
                className={`user-menu-dropdown__wechat-notify-row${wechatNotifySwitchDisabled ? ' is-disabled' : ''}`}
              >
                <span className="user-menu-dropdown__wechat-notify-label">Enable WeChat notifications</span>
                <Switch
                  checked={wechatNotifyChecked}
                  disabled={wechatNotifySwitchDisabled || notifyToggling}
                  loading={notifyToggling}
                  className="user-menu-dropdown__switch"
                  onChange={(checked) => void onWechatNotifyChange(checked)}
                  onClick={(_checked, event) => event?.stopPropagation()}
                />
              </div>
            </Tooltip>
          </div>
        ) : null}
        <div className="user-menu-dropdown__list">
          <ThemePreference />
          <button
            type="button"
            className="user-menu-dropdown__item"
            role="menuitem"
            onClick={onRecharge}
          >
            <WalletOutlined aria-hidden />
            <span>Buy credits</span>
          </button>
          {invitePromotionEnabled ? (
            <button
              type="button"
              className="user-menu-dropdown__item"
              role="menuitem"
              onClick={onInvite}
            >
              <GiftOutlined aria-hidden />
              <span>Invite rewards</span>
            </button>
          ) : null}
          <button type="button" className="user-menu-dropdown__item" role="menuitem" onClick={onFaq}>
            <QuestionCircleOutlined aria-hidden />
            <span>FAQ</span>
          </button>
          <button
            type="button"
            className="user-menu-dropdown__item"
            role="menuitem"
            onClick={onBilling}
          >
            <DollarCircleOutlined aria-hidden />
            <span>Billing</span>
          </button>
          <button
            type="button"
            className="user-menu-dropdown__item"
            role="menuitem"
            onClick={onCreditConsume}
          >
            <HistoryOutlined aria-hidden />
            <span>Usage details</span>
          </button>
          <button type="button" className="user-menu-dropdown__item" role="menuitem" onClick={onNotifications}>
            <BellOutlined />
            <span>Notifications</span>
            <NotificationBadge count={unreadCount} />
          </button>
          {/* 暂时隐藏：关闭引导提示入口 */}
          {false && !globalDismissed ? (
            <button
              type="button"
              className="user-menu-dropdown__item"
              role="menuitem"
              onClick={() => void onDismissGuidance()}
            >
              <BellOutlined aria-hidden />
              <span>Don't show the guide again</span>
            </button>
          ) : null}
          <button
            type="button"
            className="user-menu-dropdown__item user-menu-dropdown__item--danger"
            role="menuitem"
            onClick={onLogout}
          >
            <LogoutOutlined aria-hidden />
            <span>Sign out</span>
          </button>
        </div>
      </div>,
      document.body
    )
  }
)

export default UserMenuDropdown
