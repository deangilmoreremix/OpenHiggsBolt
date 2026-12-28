'use client'

import { Button,Empty,Modal,Pagination,Spin,message } from 'antd'
import { useCallback,useEffect,useState } from 'react'
import type { AccountLoginHistoryData } from '~/types/business-api'
import { SectionIntro } from './AccountSettingsFields'
import { accountApiErrorMessage } from '~/utils/accountSecurity'
import { accountLoginHistory, accountLogoutAll, accountLogoutOthers } from '~/utils/businessApi'
import { deleteClerkAccount } from '~/utils/clerkAuth'

interface SecuritySectionProps {
  onAuthInvalidated: () => void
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
      zIndex: 20000,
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
      zIndex: 20000,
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

export function AccountDeleteSection() {
  const confirm = () => {
    Modal.confirm({
      className: 'home-confirm-modal',
      wrapClassName: 'create-flow-modal home-confirm-wrap',
      title: 'Delete this account?',
      content: 'Your SmartDrama account and saved MuAPI key are removed and cannot be restored. Your sign-in for our other apps is not affected.',
      okText: 'Delete account',
      okButtonProps: { danger: true },
      cancelText: 'Cancel',
      centered: true,
      zIndex: 20000,
      onOk: async () => {
        try {
          await deleteClerkAccount()
        } catch (error) {
          message.error(accountApiErrorMessage(error, 'Failed to delete the account'))
          throw error
        }
      }
    })
  }

  return (
    <section>
      <SectionIntro title="Delete account" description="Permanently delete your SmartDrama account. Accounts with a credit balance must be settled with support first." />
      <div className="account-settings__card-list">
        <article className="account-settings__action-card">
          <div><strong>Delete my account</strong><span>You are signed out on every device.</span></div>
          <Button danger onClick={confirm}>Delete account</Button>
        </article>
      </div>
    </section>
  )
}
