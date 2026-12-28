'use client'

import { Button,Checkbox,Empty,Modal,Pagination,Spin,message } from 'antd'
import { useCallback,useEffect,useMemo,useRef,useState } from 'react'
import {
  ACCOUNT_SETTINGS_SUBMIT_BLOCK_CLASS,
  ACCOUNT_SETTINGS_SUBMIT_CLASS
} from '~/utils/accountSettingsLayout'
import type {
  AccountCodeChannel,
  AccountLoginHistoryData,
  AccountSecurityData,
  WechatBindCheckData
} from '~/types/business-api'
import { ChannelTabs, CodeField, Field, SectionIntro } from './AccountSettingsFields'
import {
  accountApiErrorMessage,
  getAccountContactCapability,
  getAccountVerificationChannels,
  validateAccountTarget
} from '~/utils/accountSecurity'
import {
  accountBind,
  accountCancel,
  accountLoginHistory,
  accountLogoutAll,
  accountLogoutOthers,
  accountPasswordChange,
  accountPasswordSet,
  accountRebind,
  accountUnbind,
  wechatBindCheck,
  wechatBindQrcode
} from '~/utils/businessApi'
import {
  authPasswordIssueMessage,
  validateAuthPasswordChange
} from '~/utils/authPasswordPolicy'
import type { AccountVerificationCodeController } from './useAccountVerificationCode'

interface SecuritySectionProps {
  security: AccountSecurityData
  codes: AccountVerificationCodeController
  refreshSecurity: () => Promise<void>
  onAuthInvalidated: () => void
}

export function AccountPasswordSection({
  security,
  codes,
  onAuthInvalidated
}: SecuritySectionProps) {
  const channels = useMemo(() => getAccountVerificationChannels(security), [security])
  const [channel, setChannel] = useState<AccountCodeChannel>(channels[0] || 'sms')
  const [oldPassword, setOldPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [code, setCode] = useState('')
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    if (!channels.includes(channel) && channels[0]) setChannel(channels[0])
  }, [channel, channels])

  const submit = async () => {
    if (security.passwordSet && !oldPassword) {
      message.error('Enter your current password')
      return
    }
    if (!security.passwordSet && (!channels.length || !code)) {
      message.error(channels.length ? 'Enter the verification code' : 'Bind a phone number or email first')
      return
    }
    const issue = validateAuthPasswordChange({
      newPassword,
      confirmPassword,
      oldPassword: security.passwordSet ? oldPassword : undefined
    })
    if (issue) {
      message.error(authPasswordIssueMessage(issue))
      return
    }
    setSubmitting(true)
    try {
      if (security.passwordSet) {
        await accountPasswordChange({ oldPassword, newPassword, confirmPassword })
      } else {
        await accountPasswordSet({ verifyType: channel, code, newPassword, confirmPassword })
      }
      message.success(security.passwordSet ? 'Password changed, please sign in again' : 'Password set, please sign in again')
      onAuthInvalidated()
    } catch (error) {
      message.error(accountApiErrorMessage(error, security.passwordSet ? 'Failed to change password' : 'Failed to set password'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <section>
      <SectionIntro
        title={security.passwordSet ? 'Change password' : 'Set a login password'}
        description={security.passwordSet ? 'All devices must sign in again after the change.' : 'This account has no password yet. Set one to sign in with account and password.'}
      />
      <div className="account-settings__form-card">
        {security.passwordSet ? (
          <Field label="Current password" value={oldPassword} onChange={setOldPassword} type="password" autoComplete="current-password" placeholder="Enter your current password" maxLength={20} />
        ) : channels.length ? (
          <>
            <ChannelTabs channels={channels} value={channel} onChange={setChannel} />
            <CodeField
              value={code}
              onChange={setCode}
              buttonKey={`set-password-${channel}`}
              codes={codes}
              onSend={() => void codes.sendCode({ key: `set-password-${channel}`, scene: 'set_password', channel })}
            />
          </>
        ) : (
          <div className="account-settings__notice">Bind a verification method under "Phone or email" first.</div>
        )}
        <Field label="New password" value={newPassword} onChange={setNewPassword} type="password" autoComplete="new-password" placeholder="Enter a new password" maxLength={20} />
        <Field label="Confirm new password" value={confirmPassword} onChange={setConfirmPassword} type="password" autoComplete="new-password" placeholder="Enter the new password again" maxLength={20} />
        <p className="account-settings__field-hint">Password must be 5-20 characters with uppercase, lowercase and digits</p>
        <Button className={ACCOUNT_SETTINGS_SUBMIT_BLOCK_CLASS} type="primary" loading={submitting} onClick={() => void submit()}>
          {security.passwordSet ? 'Confirm change' : 'Set password'}
        </Button>
      </div>
    </section>
  )
}

type ContactMode = 'view' | 'bind' | 'rebind' | 'unbind'

function ContactChannelCard({
  security,
  channel,
  codes,
  refreshSecurity
}: Pick<SecuritySectionProps, 'security' | 'codes' | 'refreshSecurity'> & {
  channel: AccountCodeChannel
}) {
  const capability = getAccountContactCapability(security, channel)
  const [mode, setMode] = useState<ContactMode>(capability.bound ? 'view' : 'bind')
  const [target, setTarget] = useState('')
  const [code, setCode] = useState('')
  const [oldCode, setOldCode] = useState('')
  const [newCode, setNewCode] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const prefix = `contact-${channel}`

  useEffect(() => {
    setMode(capability.bound ? 'view' : 'bind')
    setTarget('')
    setCode('')
    setOldCode('')
    setNewCode('')
  }, [capability.bound])

  const ensureTarget = () => {
    if (!validateAccountTarget(target, channel)) {
      message.error(channel === 'sms' ? 'Invalid phone number' : 'Invalid email address')
      return false
    }
    return true
  }

  const submit = async () => {
    if (mode === 'bind' && (!ensureTarget() || !code)) {
      if (!code && target) message.error('Enter the verification code')
      return
    }
    if (mode === 'rebind' && (!ensureTarget() || !oldCode || !newCode)) {
      if (target && (!oldCode || !newCode)) message.error('Enter the codes received at both the old and new addresses')
      return
    }
    if (mode === 'unbind' && !code) {
      message.error('Enter the verification code')
      return
    }
    setSubmitting(true)
    try {
      if (mode === 'bind') await accountBind({ bindType: channel, target: target.trim(), code })
      if (mode === 'rebind') await accountRebind({ bindType: channel, newTarget: target.trim(), oldCode, newCode })
      if (mode === 'unbind') await accountUnbind({ unbindType: channel, code })
      message.success(mode === 'bind' ? `${capability.label} bound` : mode === 'rebind' ? `${capability.label} changed` : `${capability.label} unbound`)
      await refreshSecurity()
    } catch (error) {
      message.error(accountApiErrorMessage(error, `${capability.label} operation failed`))
    } finally {
      setSubmitting(false)
    }
  }

  if (!capability.available && !capability.bound) {
    return (
      <article className="account-settings__contact-card is-disabled">
        <div><strong>{capability.label}</strong><span>This service is not available yet</span></div>
      </article>
    )
  }

  return (
    <article className="account-settings__contact-card">
      <div className="account-settings__contact-head">
        <div>
          <strong>{capability.label}</strong>
          <span>{capability.bound ? capability.maskedValue || 'Bound' : 'Not bound'}</span>
        </div>
        <span className={capability.bound ? 'account-settings__status is-bound' : 'account-settings__status'}>
          {capability.bound ? 'Bound' : 'Not bound'}
        </span>
      </div>

      {mode === 'view' ? (
        <div className="account-settings__inline-actions">
          <Button disabled={!capability.available} onClick={() => setMode('rebind')}>Change{capability.label}</Button>
          <Button danger disabled={!capability.available || !capability.canUnbind} title={!capability.available ? 'This channel is not available yet' : capability.canUnbind ? '' : 'Keep at least one sign-in method'} onClick={() => setMode('unbind')}>
            Unbind
          </Button>
          {!capability.available ? <span className="text-xs text-[var(--home-muted,#8e97a5)]">This channel is not available yet</span> : null}
        </div>
      ) : (
        <div className="account-settings__contact-form">
          {(mode === 'bind' || mode === 'rebind') && (
            <Field label={mode === 'bind' ? `New ${capability.label}` : `New ${capability.label}`} value={target} onChange={setTarget} placeholder={channel === 'sms' ? 'Enter a phone number' : 'Enter an email'} maxLength={100} />
          )}
          {mode === 'rebind' && (
            <CodeField label={`Code for old ${capability.label}`} value={oldCode} onChange={setOldCode} buttonKey={`${prefix}-old`} codes={codes} onSend={() => void codes.sendCode({ key: `${prefix}-old`, scene: 'rebind_old', channel })} />
          )}
          {mode === 'rebind' && (
            <CodeField label={`Code for new ${capability.label}`} value={newCode} onChange={setNewCode} buttonKey={`${prefix}-new`} codes={codes} onSend={() => {
              if (ensureTarget()) void codes.sendCode({ key: `${prefix}-new`, scene: 'rebind_new', channel, target })
            }} />
          )}
          {mode === 'bind' && (
            <CodeField value={code} onChange={setCode} buttonKey={`${prefix}-bind`} codes={codes} onSend={() => {
              if (ensureTarget()) void codes.sendCode({ key: `${prefix}-bind`, scene: 'bind', channel, target })
            }} />
          )}
          {mode === 'unbind' && (
            <>
              <div className="account-settings__notice">The code will be sent to your currently bound{capability.label} {capability.maskedValue}</div>
              <CodeField value={code} onChange={setCode} buttonKey={`${prefix}-unbind`} codes={codes} onSend={() => void codes.sendCode({ key: `${prefix}-unbind`, scene: 'unbind', channel })} />
            </>
          )}
          <div className="account-settings__inline-actions">
            <Button className={ACCOUNT_SETTINGS_SUBMIT_CLASS} type="primary" loading={submitting} onClick={() => void submit()}>{mode === 'bind' ? 'Bind' : mode === 'rebind' ? 'Change' : 'Unbind'}</Button>
            {capability.bound && <Button onClick={() => setMode('view')}>Cancel</Button>}
          </div>
        </div>
      )}
    </article>
  )
}

export function AccountContactSection(props: SecuritySectionProps) {
  return (
    <section>
      <SectionIntro title="Phone or email" description="Bind, change or unbind is offered according to your current binding status." />
      <div className="account-settings__card-list">
        <ContactChannelCard {...props} channel="sms" />
        <ContactChannelCard {...props} channel="email" />
      </div>
    </section>
  )
}

type WechatBindUiState = 'idle' | 'loading' | 'waiting' | 'scanned' | 'expired' | 'failed'

function readWechatCheck(input: unknown): { data?: WechatBindCheckData; msg?: string } {
  return (input || {}) as { data?: WechatBindCheckData; msg?: string }
}

export function AccountWechatSection({ security, refreshSecurity }: SecuritySectionProps) {
  const [qrUrl, setQrUrl] = useState('')
  const [state, setState] = useState<WechatBindUiState>('idle')
  const [statusText, setStatusText] = useState('')
  const sessionRef = useRef(0)
  const timerRef = useRef<number | null>(null)

  const stop = useCallback(() => {
    sessionRef.current += 1
    if (timerRef.current) window.clearInterval(timerRef.current)
    timerRef.current = null
  }, [])

  const applyCheck = useCallback(async (input: unknown) => {
    const payload = readWechatCheck(input)
    const status = String(payload.data?.status || '').toUpperCase()
    if (status === 'WAITING') {
      setState('waiting')
      setStatusText(payload.msg || 'Scan with WeChat')
    } else if (status === 'SCANNED') {
      setState('scanned')
      setStatusText(payload.msg || 'Scanned, binding in progress')
    } else if (status === 'SUCCESS') {
      stop()
      setStatusText('WeChat bound')
      message.success('WeChat bound')
      await refreshSecurity()
    } else if (status === 'EXPIRED') {
      stop()
      setState('expired')
      setStatusText(payload.msg || 'QR code expired')
    } else if (status === 'FAIL') {
      stop()
      setState('failed')
      setStatusText(payload.msg || 'Binding failed, refresh and try again')
    }
  }, [refreshSecurity, stop])

  const loadQr = useCallback(async () => {
    if (!security.wechatAvailable || security.wechatBound) return
    stop()
    const session = sessionRef.current
    setState('loading')
    setQrUrl('')
    setStatusText('Getting QR code')
    try {
      const data = await wechatBindQrcode()
      if (session !== sessionRef.current) return
      setQrUrl(data.qrCodeUrl)
      setState('waiting')
      setStatusText('Scan with WeChat to bind')
      let pending = false
      timerRef.current = window.setInterval(async () => {
        if (pending || session !== sessionRef.current) return
        pending = true
        try {
          await applyCheck(await wechatBindCheck(data.sceneStr))
        } catch (error) {
          await applyCheck(error)
        } finally {
          pending = false
        }
      }, 2000)
    } catch (error) {
      setState('failed')
      setStatusText(accountApiErrorMessage(error, 'Failed to get the WeChat QR code'))
    }
  }, [applyCheck, security.wechatAvailable, security.wechatBound, stop])

  useEffect(() => {
    if (!security.wechatBound) void loadQr()
    return stop
  }, [loadQr, security.wechatBound, stop])

  return (
    <section>
      <SectionIntro title="WeChat binding" description="Scan the QR code with WeChat to securely link it to this account." />
      <div className="account-settings__form-card account-settings__wechat-card">
        {security.wechatBound ? (
          <div className="account-settings__wechat-bound"><span className="account-settings__success-dot" />WeChat is bound</div>
        ) : !security.wechatAvailable ? (
          <div className="account-settings__notice">WeChat binding is not available yet.</div>
        ) : (
          <>
            <div className="account-settings__qr">
              {qrUrl ? <img src={qrUrl} alt="WeChat binding QR code" /> : <Spin />}
              {qrUrl && (state === 'expired' || state === 'failed') && (
                <button type="button" onClick={() => void loadQr()}>{state === 'expired' ? 'QR code expired, click to refresh' : 'Binding failed, click to refresh'}</button>
              )}
              {qrUrl && state === 'scanned' && <div>Scanned, binding in progress</div>}
            </div>
            <p className="account-settings__qr-status">{statusText}</p>
          </>
        )}
      </div>
    </section>
  )
}

export function AccountSessionsSection({ onAuthInvalidated }: SecuritySectionProps) {
  const [loading, setLoading] = useState<'others' | 'all' | ''>('')

  const logoutOthers = () => {
    Modal.confirm({
      className: 'home-confirm-modal',
      wrapClassName: 'create-flow-modal home-confirm-wrap',
      title: 'Sign out other devices?',
      content: 'This device stays signed in; sessions on all other devices will be ended.',
      okText: 'Sign out',
      cancelText: 'Cancel',
      centered: true,
      onOk: async () => {
        setLoading('others')
        try {
          const count = await accountLogoutOthers()
          message.success(count > 0 ? `Signed out ${count} other devices` : 'No other devices are online')
        } catch (error) {
          message.error(accountApiErrorMessage(error, 'Failed to sign out other devices'))
          throw error
        } finally {
          setLoading('')
        }
      }
    })
  }

  const logoutAll = () => {
    Modal.confirm({
      className: 'home-confirm-modal',
      wrapClassName: 'create-flow-modal home-confirm-wrap',
      title: 'Sign out all devices?',
      content: 'All sessions, including this device, will be ended and you will need to sign in again.',
      okText: 'Sign out all devices',
      okButtonProps: { danger: true },
      cancelText: 'Cancel',
      centered: true,
      onOk: async () => {
        setLoading('all')
        try {
          await accountLogoutAll()
          message.success('Signed out of all devices')
          onAuthInvalidated()
        } catch (error) {
          message.error(accountApiErrorMessage(error, 'Failed to sign out all devices'))
          throw error
        } finally {
          setLoading('')
        }
      }
    })
  }

  return (
    <section>
      <SectionIntro title="Devices and sessions" description="Manage this account's sessions on other devices." />
      <div className="account-settings__card-list">
        <article className="account-settings__action-card">
          <div><strong>Sign out other devices</strong><span>Keep this device and end sessions on other devices only.</span></div>
          <Button loading={loading === 'others'} onClick={logoutOthers}>Sign out other devices</Button>
        </article>
        <article className="account-settings__action-card">
          <div><strong>Sign out all devices</strong><span>Includes this device; you will need to sign in again afterwards.</span></div>
          <Button danger loading={loading === 'all'} onClick={logoutAll}>Sign out all devices</Button>
        </article>
      </div>
    </section>
  )
}

export function AccountLoginHistorySection() {
  const [data, setData] = useState<AccountLoginHistoryData>({ total: 0, pageNum: 1, pageSize: 10, list: [] })
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const load = useCallback(async (pageNum: number) => {
    setLoading(true)
    setError('')
    try {
      const result = await accountLoginHistory({ pageNum, pageSize: 10 })
      setData({ ...result, list: Array.isArray(result.list) ? result.list : [] })
    } catch (err) {
      setError(accountApiErrorMessage(err, 'Failed to load login history'))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { void load(1) }, [load])

  return (
    <section>
      <SectionIntro title="Login history" description="Recent sign-in results, devices and locations for this account." />
      <Spin spinning={loading}>
        {error ? (
          <div className="account-settings__load-error"><span>{error}</span><Button onClick={() => void load(data.pageNum || 1)}>Reload</Button></div>
        ) : !data.list.length ? (
          <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="No login records" />
        ) : (
          <div className="account-settings__history-list">
            {data.list.map((item) => {
              const success = item.status === '0' || item.status.toLowerCase() === 'success'
              return (
                <article key={item.id}>
                  <div className="account-settings__history-top">
                    <strong>{item.browser || 'Unknown browser'} · {item.os || 'Unknown OS'}</strong>
                    <span className={success ? 'account-settings__status is-bound' : 'account-settings__status is-failed'}>{success ? 'Success' : 'Failed'}</span>
                  </div>
                  <div className="account-settings__history-meta"><span>{item.loginTime || '—'}</span><span>{item.loginLocation || 'Unknown location'} · {item.ipaddr || '—'}</span></div>
                  {item.message ? <p>{item.message}</p> : null}
                </article>
              )
            })}
          </div>
        )}
      </Spin>
      {data.total > data.pageSize && <Pagination className="account-settings__pagination" current={data.pageNum} pageSize={data.pageSize} total={data.total} showSizeChanger={false} onChange={(page) => void load(page)} />}
    </section>
  )
}

export function AccountCancelSection({ security, codes, onAuthInvalidated }: SecuritySectionProps) {
  const channels = useMemo(() => getAccountVerificationChannels(security), [security])
  const [channel, setChannel] = useState<AccountCodeChannel>(channels[0] || 'sms')
  const [code, setCode] = useState('')
  const [acknowledged, setAcknowledged] = useState(false)

  useEffect(() => {
    if (!channels.includes(channel) && channels[0]) setChannel(channels[0])
  }, [channel, channels])

  const submit = () => {
    if (!code) {
      message.error('Enter the verification code')
      return
    }
    Modal.confirm({
      className: 'home-confirm-modal',
      wrapClassName: 'create-flow-modal home-confirm-wrap',
      title: 'Final confirmation: delete account',
      content: 'Account deletion cannot be undone, and all devices are signed out immediately.',
      okText: 'Delete account',
      okButtonProps: { danger: true },
      cancelText: 'Cancel',
      centered: true,
      onOk: async () => {
        try {
          await accountCancel({ verifyType: channel, code })
          message.success('Account deleted')
          onAuthInvalidated()
        } catch (error) {
          message.error(accountApiErrorMessage(error, 'Failed to delete account'))
          throw error
        }
      }
    })
  }

  return (
    <section>
      <SectionIntro title="Delete account" description="Deletion permanently removes the account and all sessions and cannot be undone. If you still have available or frozen credits, contact support to settle them first." />
      <div className="account-settings__form-card account-settings__danger-card">
        {security.reRegistrationRestrictionEnabled && (
          <div className="account-settings__danger-notice">After deletion, the previously bound identity cannot register again for  {security.reRegistrationRestrictionDays}  days.</div>
        )}
        {channels.length ? (
          <>
            <ChannelTabs channels={channels} value={channel} onChange={setChannel} />
            <CodeField value={code} onChange={setCode} buttonKey={`cancel-${channel}`} codes={codes} onSend={() => void codes.sendCode({ key: `cancel-${channel}`, scene: 'cancel', channel })} />
            <Checkbox checked={acknowledged} onChange={(event) => setAcknowledged(event.target.checked)}>I understand the account cannot be recovered after deletion</Checkbox>
            <Button danger className="account-settings__danger-submit account-settings__submit--block" disabled={!acknowledged} onClick={submit}>Delete account</Button>
          </>
        ) : (
          <div className="account-settings__notice">This account has no usable phone or email verification method, so it cannot be deleted online.</div>
        )}
      </div>
    </section>
  )
}
