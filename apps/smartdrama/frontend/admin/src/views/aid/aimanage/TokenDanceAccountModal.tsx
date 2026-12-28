import React, { useEffect, useRef, useState } from 'react';
import {
  Alert, Button, Descriptions, Divider, Input, InputNumber, Modal, QRCode, Radio,
  Space, Spin, Tabs, Tag, Typography, message
} from 'antd';
import { CopyOutlined, DollarOutlined, KeyOutlined, ReloadOutlined } from '@ant-design/icons';
import type { Provider } from './types';
import { rememberAuthorization, tokenDanceCallbackUrl } from './tokenDanceOAuth';
import TokenDanceOldKeyNotice from './TokenDanceOldKeyNotice';
import {
  completeTokenDanceAuthorization,
  createTokenDancePayment,
  getTokenDanceAuthorization,
  getTokenDanceBalance,
  getTokenDanceCredential,
  getTokenDancePaymentStatus,
  revokeTokenDanceCredential,
  startTokenDanceAuthorization,
  type TokenDanceAuthorizationView,
  type TokenDanceBalanceView,
  type TokenDanceCredentialView,
  type TokenDancePaymentView
} from '@/api/aid/aimanage';

interface Props {
  open: boolean;
  provider: Provider | null;
  onClose: () => void;
}

const AUTH_TERMINAL = new Set(['SUCCEEDED', 'FAILED', 'EXPIRED']);
const PAYMENT_TERMINAL = new Set(['PAID', 'FAILED', 'CREATE_FAILED', 'CLOSED', 'REFUNDED', 'EXPIRED']);

const statusColor = (status?: string) => {
  if (status === 'SUCCEEDED' || status === 'PAID') return 'success';
  if (status === 'FAILED' || status === 'EXPIRED' || status === 'CREATE_FAILED') return 'error';
  if (status === 'EXCHANGING' || status === 'PENDING' || status === 'CREATING' || status === 'CREATE_UNKNOWN') return 'processing';
  return 'default';
};

const formatMoney = (value?: number) => Number(value || 0).toLocaleString('en-US', {
  minimumFractionDigits: 2, maximumFractionDigits: 6
});

export default function TokenDanceAccountModal({ open, provider, onClose }: Props) {
  const [tab, setTab] = useState('credential');
  const [credential, setCredential] = useState<TokenDanceCredentialView | null>(null);
  const [credentialLoading, setCredentialLoading] = useState(false);
  const [authMode, setAuthMode] = useState<'CALLBACK' | 'HEADLESS'>('CALLBACK');
  const [authorization, setAuthorization] = useState<TokenDanceAuthorizationView | null>(null);
  const [authorizationCode, setAuthorizationCode] = useState('');
  const [authorizationLoading, setAuthorizationLoading] = useState(false);
  const [showOldKey, setShowOldKey] = useState(false);
  const [replacedHint, setReplacedHint] = useState<string>();
  const [balance, setBalance] = useState<TokenDanceBalanceView | null>(null);
  const [balanceLoading, setBalanceLoading] = useState(false);
  const [amount, setAmount] = useState<number | null>(null);
  const [amountConfirmed, setAmountConfirmed] = useState(false);
  const [payment, setPayment] = useState<TokenDancePaymentView | null>(null);
  const [paymentLoading, setPaymentLoading] = useState(false);
  const authTimerRef = useRef<number | null>(null);
  const paymentTimerRef = useRef<number | null>(null);
  const authPollingRef = useRef<Set<number>>(new Set());
  const paymentPollingRef = useRef<Set<number>>(new Set());
  const credentialRequestsRef = useRef<Map<number, Promise<any>>>(new Map());
  const authorizationRequestsRef = useRef<Set<string>>(new Set());
  const balanceRequestsRef = useRef<Map<number, Promise<any>>>(new Map());
  const paymentCreateRequestsRef = useRef<Set<number>>(new Set());
  const paymentRequestIdRef = useRef('');
  const authFlowRef = useRef(0);
  const paymentFlowRef = useRef(0);
  const scopeRef = useRef(0);
  const providerId = provider?.id;

  const clearTimers = () => {
    if (authTimerRef.current != null) window.clearTimeout(authTimerRef.current);
    if (paymentTimerRef.current != null) window.clearTimeout(paymentTimerRef.current);
    authTimerRef.current = null;
    paymentTimerRef.current = null;
    authPollingRef.current.clear();
    paymentPollingRef.current.clear();
  };

  const loadCredential = async (scope = scopeRef.current) => {
    if (!providerId) return;
    const requestedProviderId = providerId;
    let pending = credentialRequestsRef.current.get(requestedProviderId);
    if (!pending) {
      pending = getTokenDanceCredential(requestedProviderId);
      credentialRequestsRef.current.set(requestedProviderId, pending);
    }
    setCredentialLoading(true);
    try {
      const response: any = await pending;
      if (scope === scopeRef.current) setCredential(response.data || null);
    } catch (error: any) {
      if (scope === scopeRef.current) message.error(error?.message || 'Failed to query credential status');
    } finally {
      if (credentialRequestsRef.current.get(requestedProviderId) === pending) {
        credentialRequestsRef.current.delete(requestedProviderId);
      }
      if (scope === scopeRef.current) setCredentialLoading(false);
    }
  };

  useEffect(() => {
    scopeRef.current += 1;
    const scope = scopeRef.current;
    clearTimers();
    authFlowRef.current += 1;
    paymentFlowRef.current += 1;
    setTab('credential');
    setCredential(null);
    setAuthorization(null);
    setAuthorizationCode('');
    setAuthMode('CALLBACK');
    setShowOldKey(false);
    setReplacedHint(undefined);
    setBalance(null);
    setPayment(null);
    setAmount(null);
    setAmountConfirmed(false);
    paymentRequestIdRef.current = '';
    setCredentialLoading(false);
    setAuthorizationLoading(false);
    setBalanceLoading(false);
    setPaymentLoading(false);
    if (open && providerId) void loadCredential(scope);
    return clearTimers;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, providerId]);

  const pollAuthorization = (view: TokenDanceAuthorizationView, scope = scopeRef.current, flow = authFlowRef.current) => {
    if (flow !== authFlowRef.current) return;
    if (!providerId || AUTH_TERMINAL.has(view.status)) {
      if (view.status === 'SUCCEEDED') {
        setShowOldKey((view.credentialVersion || 0) > 1);
        void loadCredential(scope);
      }
      return;
    }
    authTimerRef.current = window.setTimeout(async () => {
      if (authPollingRef.current.has(flow) || scope !== scopeRef.current || flow !== authFlowRef.current) return;
      authPollingRef.current.add(flow);
      try {
        const response: any = await getTokenDanceAuthorization(providerId, view.authorizationRef);
        if (scope !== scopeRef.current || flow !== authFlowRef.current) return;
        const next = response.data as TokenDanceAuthorizationView;
        setAuthorization(next);
        pollAuthorization(next, scope, flow);
      } catch {
        if (scope === scopeRef.current && flow === authFlowRef.current) pollAuthorization(view, scope, flow);
      } finally {
        authPollingRef.current.delete(flow);
      }
    }, 2000);
  };

  const startAuthorization = async () => {
    if (!providerId) return;
    const requestKey = `start:${providerId}`;
    if (authorizationRequestsRef.current.has(requestKey)) return;
    authorizationRequestsRef.current.add(requestKey);
    if (authTimerRef.current != null) window.clearTimeout(authTimerRef.current);
    const flow = ++authFlowRef.current;
    const scope = scopeRef.current;
    setAuthorizationLoading(true);
    setReplacedHint(credential?.credentialHint);
    try {
      const response: any = await startTokenDanceAuthorization(providerId, {
        mode: authMode, keyName: 'Visual AID',
        callbackUrl: authMode === 'CALLBACK' ? tokenDanceCallbackUrl() : undefined
      });
      const view = response.data as TokenDanceAuthorizationView;
      if (scope !== scopeRef.current || flow !== authFlowRef.current) return;
      if (!view.authorizationUrl) throw new Error('Authorization URL missing. Please start again');
      setAuthorization(view);
      if (authMode === 'CALLBACK' && view.authorizationUrl) {
        rememberAuthorization({
          providerId, authorizationRef: view.authorizationRef, returnPath: window.location.pathname,
          replacing: !!credential?.bound, oldHint: credential?.credentialHint, createdAt: Date.now()
        });
        window.location.assign(view.authorizationUrl);
        return;
      }
      if (view.authorizationUrl) window.open(view.authorizationUrl, '_blank', 'noopener,noreferrer');
      message.success('Paste the authorization code after authorizing');
    } catch (error: any) {
      if (scope === scopeRef.current && flow === authFlowRef.current) message.error(error?.message || 'Failed to start authorization');
    } finally {
      authorizationRequestsRef.current.delete(requestKey);
      if (scope === scopeRef.current && flow === authFlowRef.current) setAuthorizationLoading(false);
    }
  };

  const completeHeadless = async () => {
    if (!providerId || !authorization?.authorizationRef || !authorizationCode.trim()) return;
    const requestKey = `complete:${providerId}:${authorization.authorizationRef}`;
    if (authorizationRequestsRef.current.has(requestKey)) return;
    authorizationRequestsRef.current.add(requestKey);
    const flow = authFlowRef.current;
    const scope = scopeRef.current;
    setAuthorizationLoading(true);
    try {
      const response: any = await completeTokenDanceAuthorization(providerId, {
        authorizationRef: authorization.authorizationRef, code: authorizationCode.trim()
      });
      const view = response.data as TokenDanceAuthorizationView;
      if (scope !== scopeRef.current || flow !== authFlowRef.current) return;
      setAuthorization(view);
      setAuthorizationCode('');
      if (view.status === 'SUCCEEDED') {
        message.success('Authorized successfully');
        setShowOldKey(!!credential?.bound || (view.credentialVersion || 0) > 1);
        await loadCredential();
      } else if (!AUTH_TERMINAL.has(view.status)) {
        pollAuthorization(view, scope, flow);
      }
    } catch (error: any) {
      if (scope === scopeRef.current && flow === authFlowRef.current) message.error(error?.message || 'Authorization exchange failed');
    } finally {
      authorizationRequestsRef.current.delete(requestKey);
      if (scope === scopeRef.current && flow === authFlowRef.current) setAuthorizationLoading(false);
    }
  };

  const revokeCredential = () => {
    if (!providerId) return;
    Modal.confirm({
      title: 'Revoke local credential?',
      content: 'After revoking, new tasks and historical tasks relying on this credential version can no longer access TokenDance.',
      okText: 'Confirm revoke', okButtonProps: { danger: true }, cancelText: 'Cancel',
      onOk: async () => {
        await revokeTokenDanceCredential(providerId);
        message.success('Credential revoked');
        await loadCredential();
        setBalance(null);
        setPayment(null);
      }
    });
  };

  const changeAuthorizationMode = (next: 'CALLBACK' | 'HEADLESS') => {
    if (authTimerRef.current != null) window.clearTimeout(authTimerRef.current);
    authTimerRef.current = null;
    authFlowRef.current += 1;
    setAuthorization(null);
    setAuthorizationCode('');
    setAuthMode(next);
  };

  const loadBalance = async (force = false) => {
    if (!providerId) return;
    const requestedProviderId = providerId;
    let pending = balanceRequestsRef.current.get(requestedProviderId);
    if (!pending) {
      pending = getTokenDanceBalance(requestedProviderId, force);
      balanceRequestsRef.current.set(requestedProviderId, pending);
    }
    const scope = scopeRef.current;
    setBalanceLoading(true);
    try {
      const response: any = await pending;
      if (scope === scopeRef.current) setBalance(response.data || null);
    } catch (error: any) {
      if (scope === scopeRef.current) message.error(error?.message || 'Balance query failed');
    } finally {
      if (balanceRequestsRef.current.get(requestedProviderId) === pending) {
        balanceRequestsRef.current.delete(requestedProviderId);
      }
      if (scope === scopeRef.current) setBalanceLoading(false);
    }
  };

  const pollPayment = (view: TokenDancePaymentView, scope = scopeRef.current, flow = paymentFlowRef.current) => {
    if (flow !== paymentFlowRef.current) return;
    if (!providerId || PAYMENT_TERMINAL.has(view.status)) {
      if (view.status === 'PAID') {
        message.success('Official top-up received; refreshing balance');
        void loadBalance(true);
      }
      return;
    }
    paymentTimerRef.current = window.setTimeout(async () => {
      if (paymentPollingRef.current.has(flow) || scope !== scopeRef.current || flow !== paymentFlowRef.current) return;
      paymentPollingRef.current.add(flow);
      try {
        const response: any = await getTokenDancePaymentStatus(providerId, view.id);
        if (scope !== scopeRef.current || flow !== paymentFlowRef.current) return;
        const next = response.data as TokenDancePaymentView;
        setPayment(next);
        pollPayment(next, scope, flow);
      } catch {
        if (scope === scopeRef.current && flow === paymentFlowRef.current) pollPayment(view, scope, flow);
      } finally {
        paymentPollingRef.current.delete(flow);
      }
    }, 3000);
  };

  const createPayment = async () => {
    if (!providerId || !amount || amount < 1 || amount > 100000 || !amountConfirmed) return;
    const requestedProviderId = providerId;
    if (paymentCreateRequestsRef.current.has(requestedProviderId)) return;
    paymentCreateRequestsRef.current.add(requestedProviderId);
    const flow = ++paymentFlowRef.current;
    const scope = scopeRef.current;
    setPaymentLoading(true);
    try {
      if (!paymentRequestIdRef.current) {
        paymentRequestIdRef.current = typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
      }
      const response: any = await createTokenDancePayment(providerId, {
        amount: Math.trunc(amount), userConfirmed: true, requestId: paymentRequestIdRef.current
      });
      const view = response.data as TokenDancePaymentView;
      if (scope !== scopeRef.current || flow !== paymentFlowRef.current) return;
      setPayment(view);
      pollPayment(view, scope, flow);
    } catch (error: any) {
      if (scope === scopeRef.current && flow === paymentFlowRef.current) message.error(error?.message || 'Failed to create top-up session');
    } finally {
      paymentCreateRequestsRef.current.delete(requestedProviderId);
      if (scope === scopeRef.current && flow === paymentFlowRef.current) setPaymentLoading(false);
    }
  };

  const credentialTab = (
    <Spin spinning={credentialLoading}>
      <Descriptions bordered size="small" column={2} items={[
        { key: 'bound', label: 'Binding status', children: credential?.bound ? <Tag color="success">Authorized</Tag> : <Tag>Not authorized</Tag> },
        { key: 'version', label: 'Credential version', children: credential?.credentialVersion ?? '-' },
        { key: 'hint', label: 'Key ending', children: credential?.credentialHint || '-' },
        { key: 'time', label: 'Authorized at', children: credential?.authorizedAt || '-' },
        { key: 'by', label: 'Authorizing admin', children: credential?.authorizedBy || '-', span: 2 }
      ]} />
      <Divider orientation="left">Create or replace API Key</Divider>
      <Space direction="vertical" style={{ width: '100%' }} size={10}>
        <Typography.Text type="secondary">Click to sign in and confirm on TokenDance; the key is saved automatically on return. App: Visual AID.</Typography.Text>
        <details>
          <summary style={{ cursor: 'pointer' }}>Cannot return automatically? Use the fallback method</summary>
          <Radio.Group value={authMode} onChange={(event) => changeAuthorizationMode(event.target.value)} style={{ marginTop: 8 }}>
            <Radio.Button value="CALLBACK">Automatic return</Radio.Button>
            <Radio.Button value="HEADLESS">Paste one-time authorization code</Radio.Button>
          </Radio.Group>
        </details>
        <Space wrap>
          <Button type="primary" icon={<KeyOutlined />} loading={authorizationLoading}
            disabled={!providerId} onClick={startAuthorization}>{credential?.bound ? 'Regenerate key' : 'Authorize TokenDance connection'}</Button>
          {authorization?.authorizationUrl && (
            <Typography.Link href={authorization.authorizationUrl} target="_blank" rel="noreferrer">Reopen authorization page</Typography.Link>
          )}
          {credential?.bound && <Button danger onClick={revokeCredential}>Revoke local credential</Button>}
        </Space>
        {authorization && (
          <Alert type={AUTH_TERMINAL.has(authorization.status) && authorization.status !== 'SUCCEEDED' ? 'error' : 'info'} showIcon
            message={<Space>Authorization status<Tag color={statusColor(authorization.status)}>{authorization.status}</Tag></Space>}
            description={authorization.failureReason || `Authorization flow valid until ${authorization.expiresAt || '-'}`} />
        )}
        {authMode === 'HEADLESS' && authorization && !AUTH_TERMINAL.has(authorization.status) && (
          <Space.Compact style={{ maxWidth: 620, width: '100%' }}>
            <Input.Password value={authorizationCode} onChange={(event) => setAuthorizationCode(event.target.value)}
              placeholder="Paste the one-time code shown on the TokenDance page" />
            <Button type="primary" loading={authorizationLoading} disabled={!authorizationCode.trim()} onClick={completeHeadless}>Complete exchange</Button>
          </Space.Compact>
        )}
      </Space>
    </Spin>
  );

  const balanceTab = (
    <div>
      {!credential?.bound && <Alert type="warning" showIcon message="Complete TokenDance authorization first" style={{ marginBottom: 12 }} />}
      <Button type="primary" icon={<ReloadOutlined />} loading={balanceLoading} disabled={!credential?.bound}
        onClick={() => loadBalance(true)} style={{ marginBottom: 12 }}>Query official balance</Button>
      {balance && <Descriptions bordered size="small" column={2} items={[
        { key: 'balance', label: 'Available balance', children: `${formatMoney(balance.balance)} ${balance.unit || 'CNY'}` },
        { key: 'total', label: 'Accumulated quota', children: `${formatMoney(balance.totalCredits)} ${balance.unit || 'CNY'}` },
        { key: 'used', label: 'Total consumed', children: `${formatMoney(balance.creditsUsed)} ${balance.unit || 'CNY'}` },
        { key: 'version', label: 'Credential version', children: balance.credentialVersion },
        { key: 'source', label: 'Official native unit', children: balance.sourceUnit || '-' },
        { key: 'time', label: 'Query time', children: balance.queriedAt || '-' }
      ]} />}
    </div>
  );

  const paymentTab = (
    <div>
      <Alert type="info" showIcon style={{ marginBottom: 12 }}
        message="Top-ups go to the site owner’s TokenDance account; they do not add user credits on this site or create site top-up bills." />
      {!credential?.bound && <Alert type="warning" showIcon message="Complete TokenDance authorization first" style={{ marginBottom: 12 }} />}
      <Space wrap align="center">
        <InputNumber min={1} max={100000} precision={0} addonBefore="Amount" addonAfter="CNY"
          value={amount} onChange={(value) => {
            setAmount(value);
            setAmountConfirmed(false);
            paymentRequestIdRef.current = '';
          }} disabled={!credential?.bound || !!payment} />
        <Button onClick={() => setAmountConfirmed((value) => !value)}
          type={amountConfirmed ? 'primary' : 'default'} disabled={!credential?.bound || !!payment}>
          {amountConfirmed ? 'Confirmed amount' : 'Confirm payment amount'}
        </Button>
        <Button type="primary" icon={<DollarOutlined />} loading={paymentLoading}
          disabled={!credential?.bound || !amountConfirmed || !amount || !!payment} onClick={createPayment}>Generate payment code</Button>
        {payment && <Button disabled={!PAYMENT_TERMINAL.has(payment.status)} onClick={() => {
          if (paymentTimerRef.current != null) window.clearTimeout(paymentTimerRef.current);
          paymentTimerRef.current = null;
          paymentFlowRef.current += 1;
          setPayment(null);
          setAmountConfirmed(false);
          paymentRequestIdRef.current = '';
        }}>New top-up</Button>}
      </Space>
      {payment && (
        <div style={{ marginTop: 18 }}>
          <Space align="start" size={20} wrap>
            {(payment.paymentUrl || payment.alipayUrl) && <QRCode value={payment.paymentUrl || payment.alipayUrl || ''} size={180}
              status={payment.status === 'PAID' ? 'scanned' : PAYMENT_TERMINAL.has(payment.status) ? 'expired' : 'active'} />}
            <Descriptions bordered size="small" column={1} style={{ minWidth: 420 }} items={[
              { key: 'id', label: 'Local top-up session no.', children: payment.id },
              { key: 'status', label: 'Payment status', children: <Tag color={statusColor(payment.status)}>{payment.status}</Tag> },
              { key: 'amount', label: 'Top-up amount', children: `${payment.amount} CNY` },
              { key: 'expire', label: 'Expires at', children: payment.expiredAt || '-' },
              { key: 'paid', label: 'Credited at', children: payment.paidAt || '-' },
              { key: 'query', label: 'Last queried', children: payment.lastQueryTime || '-' },
              { key: 'refresh', label: 'Balance refresh', children: payment.balanceRefreshStatus || '-' },
              { key: 'reason', label: 'Status description', children: payment.failureReason || '-' }
            ]} />
          </Space>
          <Space style={{ marginTop: 12 }} wrap>
            {payment.paymentUrl && <Button icon={<CopyOutlined />} onClick={async () => {
              try {
                await navigator.clipboard.writeText(payment.paymentUrl || '');
                message.success('Payment link copied');
              } catch {
                message.error('Copy failed. Please open the payment link manually');
              }
            }}>Copy payment link</Button>}
            {payment.alipayUrl && <Typography.Link href={payment.alipayUrl} target="_blank" rel="noreferrer">Open in Alipay</Typography.Link>}
          </Space>
        </div>
      )}
    </div>
  );

  return (
    <Modal open={open} title={`${provider?.providerName || 'TokenDance'} · Account management`} footer={null}
      onCancel={onClose} width={900} destroyOnClose maskClosable={false}>
      <Tabs activeKey={tab} onChange={setTab} items={[
        { key: 'credential', label: 'API Key authorization', children: credentialTab },
        { key: 'balance', label: 'Official balance', children: balanceTab },
        { key: 'payment', label: 'Site owner top-up', children: paymentTab }
      ]} />
      <TokenDanceOldKeyNotice open={showOldKey} oldHint={replacedHint} onClose={() => setShowOldKey(false)} />
    </Modal>
  );
}
