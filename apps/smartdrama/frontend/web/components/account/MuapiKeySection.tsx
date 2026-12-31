'use client'

import { Button,Popconfirm,Spin,message } from 'antd'
import { useCallback,useEffect,useState } from 'react'
import { ACCOUNT_SETTINGS_SUBMIT_BLOCK_CLASS } from '~/utils/accountSettingsLayout'
import { accountApiErrorMessage } from '~/utils/accountSecurity'
import { syncSiteKey } from '~/utils/clerkAuth'
import { muapiKeyRemove,muapiKeySave,muapiKeyStatus,type MuapiKeyStatus } from '~/utils/business/muapiKey'
import { Field,SectionIntro } from './AccountSettingsFields'

export function MuapiKeySection() {
  const [status, setStatus] = useState<MuapiKeyStatus | null>(null)
  const [apiKey, setApiKey] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    setError('')
    try {
      await syncSiteKey()
      setStatus(await muapiKeyStatus())
    } catch (err) {
      setError(accountApiErrorMessage(err, 'Failed to load your MuAPI key status'))
    }
  }, [])

  useEffect(() => { void load() }, [load])

  const run = async (action: () => Promise<MuapiKeyStatus>, done: string, failed: string) => {
    setBusy(true)
    try {
      setStatus(await action())
      setApiKey('')
      message.success(done)
    } catch (err) {
      message.error(accountApiErrorMessage(err, failed))
    } finally {
      setBusy(false)
    }
  }

  return (
    <section>
      <SectionIntro
        title="MuAPI key"
        description="MuAPI models run on your own MuAPI account. MuAPI bills you directly and SmartDrama credits are not used. The key is stored encrypted and cannot be shown again."
      />
      {error ? (
        <div className="account-settings__load-error"><span>{error}</span><Button onClick={() => void load()}>Reload</Button></div>
      ) : !status ? (
        <div className="account-settings__loading"><Spin /></div>
      ) : (
        <>
          <p>{status.configured ? `A key is saved${status.updatedAt ? ` (updated ${status.updatedAt})` : ''}.` : 'No key saved yet.'}</p>
          {status.fromSite ? (
            <p>This is the key from your main app. Change or remove it there, in the API keys window.</p>
          ) : (
          <>
          <Field
            label={status.configured ? 'New key' : 'API key'}
            type="password"
            autoComplete="new-password"
            maxLength={256}
            placeholder="Paste your MuAPI API key"
            value={apiKey}
            onChange={setApiKey}
          />
          <Button
            className={ACCOUNT_SETTINGS_SUBMIT_BLOCK_CLASS}
            type="primary"
            loading={busy}
            disabled={!apiKey.trim()}
            onClick={() => void run(() => muapiKeySave(apiKey.trim()), 'MuAPI key saved', 'Could not save the key')}
          >
            {status.configured ? 'Replace key' : 'Save key'}
          </Button>
          {status.configured ? (
            <Popconfirm
              title="Remove your MuAPI key?"
              description="MuAPI models stop working until you add a key again."
              okText="Remove"
              cancelText="Cancel"
              onConfirm={() => run(muapiKeyRemove, 'MuAPI key removed', 'Could not remove the key')}
            >
              <Button danger disabled={busy}>Remove key</Button>
            </Popconfirm>
          ) : null}
          </>
          )}
        </>
      )}
    </section>
  )
}
