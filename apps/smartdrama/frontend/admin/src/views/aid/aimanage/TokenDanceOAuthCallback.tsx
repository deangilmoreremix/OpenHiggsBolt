import { useEffect, useState } from 'react';
import { Button, Result, Spin } from 'antd';
import { exchangeAuthorization, forgetAuthorization, readAuthorization, type AuthorizationContext } from './tokenDanceOAuth';
import TokenDanceOldKeyNotice from './TokenDanceOldKeyNotice';

let callbackCode: string | null | undefined;
function readCallback() {
  if (callbackCode === undefined) {
    const parameters = new URLSearchParams(window.location.search);
    callbackCode = parameters.get('code');
    // 仅进入本回调页才清理参数；共享 chunk 提前加载不得影响其他页面的 code。
    if (callbackCode) {
      window.history.replaceState(window.history.state, '', window.location.pathname);
    }
  }
  return callbackCode;
}

export default function TokenDanceOAuthCallback() {
  const [code] = useState(readCallback);
  const [context, setContext] = useState<AuthorizationContext>();
  const [status, setStatus] = useState<'loading' | 'success' | 'error'>('loading');
  const [detail, setDetail] = useState('Completing authorization; do not close this page');
  const [showOldKey, setShowOldKey] = useState(false);
  useEffect(() => {
    let active = true;
    const run = async () => {
      try {
        if (!code) throw new Error('No pending authorization code. Return to provider settings');
        const current = readAuthorization();
        if (active) setContext(current);
        const result = await exchangeAuthorization(code, current);
        if (result.status !== 'SUCCEEDED') throw new Error(result.failureReason || 'Authorization not complete. Return to settings to check status');
        forgetAuthorization();
        if (active) {
          setStatus('success');
          setDetail('The API Key has been saved to the current provider automatically; no need to copy.');
          setShowOldKey(current.replacing || (result.credentialVersion || 0) > 1);
        }
      } catch (error) {
        if (active) { setStatus('error'); setDetail(error instanceof Error ? error.message : 'Authorization failed. Please start again'); }
      }
    };
    void run();
    return () => { active = false; };
  }, []);
  const returnPath = context?.returnPath?.startsWith('/') && !context.returnPath.startsWith('//')
    ? context.returnPath : import.meta.env.BASE_URL || '/';
  return <div style={{ maxWidth: 900, margin: '64px auto', padding: 24 }}>
    {status === 'loading' ? <Spin tip={detail}><div style={{ height: 160 }} /></Spin>
      : <Result status={status} title={status === 'success' ? 'TokenDance connected' : 'Authorization incomplete'} subTitle={detail}
        extra={<Button type="primary" href={returnPath}>Back to provider settings</Button>} />}
    <TokenDanceOldKeyNotice open={showOldKey} oldHint={context?.oldHint} onClose={() => setShowOldKey(false)} />
  </div>;
}
