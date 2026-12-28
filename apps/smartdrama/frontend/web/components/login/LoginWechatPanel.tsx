'use client'

import { LoginAgreementHint } from './LoginAgreementHint'
import type { WechatLoginState } from './useWechatLogin'

interface LoginWechatPanelProps {
  state: WechatLoginState
  enabled: boolean
  termsOfServiceUrl?: string | null
  privacyPolicyUrl?: string | null
  onRefresh: () => void
}

export function LoginWechatPanel({
  state,
  enabled,
  termsOfServiceUrl,
  privacyPolicyUrl,
  onRefresh
}: LoginWechatPanelProps) {
  const { qrUrl, loading, status, qrExpired } = state

  if (!enabled) {
    return (
      <div className="flex w-3/4 max-w-sm min-w-0 flex-col items-center gap-8">
        <p className="text-sm text-[var(--login-modal-muted)]">
          QR sign-in is not enabled
        </p>
      </div>
    )
  }

  return (
    <div className="flex w-3/4 max-w-sm min-w-0 flex-col items-center gap-8">
      <div className="relative size-52 overflow-hidden rounded bg-white">
        {qrUrl ? (
          <img src={qrUrl} alt="WeChat sign-in QR code" className="h-full w-full object-contain p-3" />
        ) : (
          <div className="flex h-full w-full items-center justify-center">
            <span className="size-8 animate-spin rounded-full border-2 border-[var(--login-modal-muted)] border-t-[var(--home-cyan)]" />
          </div>
        )}
        {status === 'SCANNED' && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/55 px-3 text-center text-sm text-white">
            Scanned, signing in
          </div>
        )}
        {qrUrl && (qrExpired || status === 'FAIL' || status === 'EXPIRED') && (
          <button
            type="button"
            disabled={loading || status === 'SCANNED'}
            className="absolute inset-0 flex items-center justify-center bg-black/60 px-3 text-center text-sm text-white"
            onClick={onRefresh}
          >
            {loading ? 'Refreshing...' : status === 'FAIL' ? 'Sign-in failed, click to refresh' : 'QR code expired, click to refresh'}
          </button>
        )}
      </div>
      <LoginAgreementHint termsOfServiceUrl={termsOfServiceUrl} privacyPolicyUrl={privacyPolicyUrl} />
    </div>
  )
}
