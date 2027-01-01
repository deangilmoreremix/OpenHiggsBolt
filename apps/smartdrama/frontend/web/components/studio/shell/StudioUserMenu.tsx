'use client'

import { isEmbedded, showsCredits } from '@/config/embed'
/* eslint-disable @next/next/no-img-element -- 用户头像来自运行时账户资料。 */

import {
  BgColorsOutlined,
  BellOutlined,
  CreditCardOutlined,
  FolderOpenOutlined,
  LogoutOutlined,
  SafetyCertificateOutlined,
  TeamOutlined,
  UserOutlined,
  WalletOutlined
} from '@ant-design/icons'
import { Modal } from 'antd'
import { useRouter } from 'next/navigation'
import { useState, type RefObject } from 'react'
import defaultAvatarRaw from '@/assets/img/home/Group-avtor.svg'
import { StudioCanvasPopover } from '@/components/studio/canvas/StudioCanvasPopover'
import { useStudioFreeTheme } from '@/components/studio/theme/StudioFreeThemeProvider'
import type { CanvasProjectWorkspaceRuntime } from '@/hooks/studio/useCanvasProjectWorkspace'
import { openAccountSettings } from '@/stores/accountSettings'
import { useUserStore } from '@/stores/user'
import { assetUrl } from '@/utils/assetUrl'
import './studio-user-menu.css'
import { useStudioSkillWorkspace } from '@/components/studio/skills/StudioSkillWorkspaceProvider'
import { StudioIconGlyph } from '@/components/studio/theme/StudioIconGlyph'
import { useStudioNotifications, useUnreadStudioNotifications } from '@/hooks/studio/useStudioNotifications'
import { NotificationBadge } from '@/components/common/NotificationBadge'
import { StudioCanvasTooltip } from '@/components/studio/canvas/StudioCanvasTooltip'
import { signOutUser } from '~/utils/clerkAuth'

function userDisplayName(user: ReturnType<typeof useUserStore.getState>['user']) {
  return user?.nickName?.trim() || user?.username?.trim() || user?.email?.trim() || (user?.id ? `User ${user.id}` : 'SmartDrama user')
}

function expiryText(value?: string | null) {
  if (!value) return 'Current account benefits'
  const date = new Date(value.replace(/-/g, '/'))
  if (Number.isNaN(date.getTime())) return `Valid until ${value}`
  return `Valid until ${date.toLocaleDateString('en-US')}`
}

export function StudioUserMenu({
  canvasRuntime,
  triggerRef,
  onOpenCollaboration
}: {
  canvasRuntime?: CanvasProjectWorkspaceRuntime | null
  triggerRef: RefObject<HTMLButtonElement | null>
  onOpenCollaboration: () => void
}) {
  const router = useRouter()
  const user = useUserStore((state) => state.user)
  const { theme, isAutomatic, toggleTheme } = useStudioFreeTheme()
  const [open, setOpen] = useState(false)
  const skills = useStudioSkillWorkspace()
  const notifications = useStudioNotifications()
  const unreadCount = useUnreadStudioNotifications()
  const avatarUrl = user?.avatar?.trim() || assetUrl(defaultAvatarRaw)
  const name = userDisplayName(user)
  const accountLabel = user?.email?.trim() || user?.username?.trim() || (user?.id ? `ID ${user.id}` : 'Signed in')
  const themeName = isAutomatic ? `Auto · ${theme === 'opal' ? 'Moon white' : 'Mist'}` : theme === 'opal' ? 'Moon white' : 'Mist'
  const onlineCount = canvasRuntime?.collaboration?.onlineUsers?.length || 0

  const closeThen = (action: () => void) => {
    setOpen(false)
    action()
  }

  const logout = () => {
    setOpen(false)
    Modal.confirm({
      className: 'create-flow-modal',
      title: 'Sign out?',
      content: 'You will need to sign in again. Continue?',
      okText: 'Sign out',
      cancelText: 'Cancel',
      centered: true,
      onOk: () => {
        signOutUser()
        router.push('/')
      }
    })
  }

  const panel = (
    <section className="studio-user-menu" aria-label="Account menu">
      <header className="studio-user-menu__profile">
        <span className="studio-user-menu__avatar studio-user-menu__avatar--large" aria-hidden="true">
          <img src={avatarUrl} alt="" />
        </span>
        <span className="studio-user-menu__identity">
          <strong title={name}>{name}</strong>
          <small title={accountLabel}>{accountLabel}</small>
        </span>
        <button
          type="button"
          className="studio-user-menu__account-shortcut"
          onClick={() => closeThen(() => openAccountSettings())}
        >
          Account settings
        </button>
      </header>

      <div className="studio-user-menu__benefits">
        <span>
          <small>Account benefits</small>
          <strong>{user?.memberLevelName?.trim() || 'Free user'}</strong>
          <em>{expiryText(user?.memberExpireTime)}</em>
        </span>
        {showsCredits() ? (
          <span>
            <small>Credit balance</small>
            <strong>{Number(user?.balance ?? 0).toLocaleString('en-US')}</strong>
            <button type="button" onClick={() => closeThen(() => window.dispatchEvent(new Event('open-recharge-modal')))}>Top up</button>
          </span>
        ) : null}
      </div>

      <nav className="studio-user-menu__list" aria-label="Account features">
        <StudioCanvasTooltip title={!notifications.connected ? 'Connect the canvas service to see notifications' : 'View official notices and service announcements'}>
          <button type="button" disabled={!notifications.connected} onClick={() => closeThen(notifications.client.open)}>
            <span className="studio-user-menu__item-icon" aria-hidden><BellOutlined /></span><span className="studio-user-menu__item-copy"><strong>Notifications</strong><small>Official messages and announcements</small></span>
            <NotificationBadge count={unreadCount} />
          </button>
        </StudioCanvasTooltip>
        {skills ? <button type="button" onClick={() => closeThen(skills.openManager)}><span className="studio-user-menu__item-icon" aria-hidden><StudioIconGlyph name="skill" /></span><span className="studio-user-menu__item-copy"><strong>My Skills</strong><small>Files, versions, cover and visibility</small></span></button> : null}
        {canvasRuntime?.project ? (
          <button type="button" onClick={() => closeThen(onOpenCollaboration)}>
            <span className="studio-user-menu__item-icon" aria-hidden><TeamOutlined /></span><span className="studio-user-menu__item-copy"><strong>Collaboration</strong><small>Members, invites, shares and permissions</small></span>
            {onlineCount ? <em>{onlineCount}</em> : null}
          </button>
        ) : null}
        <button type="button" onClick={() => closeThen(() => openAccountSettings())}>
          <span className="studio-user-menu__item-icon" aria-hidden><UserOutlined /></span><span className="studio-user-menu__item-copy"><strong>Profile</strong><small>Account and security</small></span>
        </button>
        <button type="button" onClick={() => closeThen(() => router.push('/works?tab=canvas&from=studio'))}>
          <span className="studio-user-menu__item-icon" aria-hidden><FolderOpenOutlined /></span><span className="studio-user-menu__item-copy"><strong>My works</strong><small>View canvases and projects</small></span>
        </button>
        <button type="button" onClick={() => closeThen(() => router.push('/billing'))}>
          <span className="studio-user-menu__item-icon" aria-hidden><CreditCardOutlined /></span><span className="studio-user-menu__item-copy"><strong>Billing</strong><small>View credits and billing rules</small></span>
        </button>
        <button type="button" onClick={toggleTheme}>
          <span className="studio-user-menu__item-icon" aria-hidden><BgColorsOutlined /></span><span className="studio-user-menu__item-copy"><strong>Interface theme</strong><small>{themeName}</small></span>
          <i aria-hidden>{theme === 'opal' ? 'Light' : 'Dark'}</i>
        </button>
        <button type="button" onClick={() => closeThen(() => openAccountSettings('sessions'))}>
          <span className="studio-user-menu__item-icon" aria-hidden><SafetyCertificateOutlined /></span><span className="studio-user-menu__item-copy"><strong>Devices</strong><small>Manage sessions</small></span>
        </button>
        {showsCredits() ? (
          <button type="button" onClick={() => closeThen(() => window.dispatchEvent(new Event('open-recharge-modal')))}>
            <span className="studio-user-menu__item-icon" aria-hidden><WalletOutlined /></span><span className="studio-user-menu__item-copy"><strong>Buy credits</strong><small>Top up credits</small></span>
          </button>
        ) : null}
        {isEmbedded() ? null : (
        <button type="button" className="studio-user-menu__logout" onClick={logout}>
          <span className="studio-user-menu__item-icon" aria-hidden><LogoutOutlined /></span><span className="studio-user-menu__item-copy"><strong>Sign out</strong></span>
        </button>
        )}
      </nav>
    </section>
  )

  return (
    <StudioCanvasPopover
      open={open}
      onOpenChange={setOpen}
      trigger="click"
      placement="bottomRight"
      arrow={false}
      content={panel}
      classNames={{ root: 'studio-user-menu-popover' }}
    >
      <button
        ref={triggerRef}
        type="button"
        className="studio-topbar__avatar-trigger"
        aria-label="Open account menu"
        aria-description={unreadCount > 0 ? `${unreadCount} unread notifications` : undefined}
        aria-haspopup="dialog"
        aria-expanded={open}
      >
        <span className="studio-user-menu__avatar" aria-hidden="true"><img src={avatarUrl} alt="" /></span>
        <NotificationBadge count={unreadCount} dot />
      </button>
    </StudioCanvasPopover>
  )
}
