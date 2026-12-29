'use client'

import { HistoryOutlined, LoadingOutlined } from '@ant-design/icons'
import { useAuthPublicConfig } from '@/hooks/useAuthPublicConfig'
import { loadRechargePaymentConfiguration } from '@/utils/rechargePaymentConfiguration'
import { useUserStore } from '@/stores/user'
import { Modal,message } from 'antd'
import { useRouter } from 'next/navigation'
import { useCallback,useEffect,useRef,useState } from 'react'
import groupAvatar from '~/assets/img/home/Group-avtor.svg'
import starlightCoin from '~/assets/img/home/starlightCoin.svg'
import type { AuthPublicConfigData,RechargeOrderCreateData,RechargeOrderRow,RechargePackageItem } from '~/types/business-api'
import { assetUrl } from '~/utils/assetUrl'
import {
rechargeOrderCancel,
rechargeOrderCreate,
rechargeOrderList,
rechargeOrderQuery,
rechargeOrderRepay,
rechargePackageList
} from '~/utils/businessApi'
import { payQrToImageSrc } from '~/utils/payQrImage'
import './recharge/recharge-modal.css'
import { formatCreditAmount, formatPrice } from './recharge/rechargeFormat'
import { RECHARGE_MODAL_Z_INDEX } from './recharge/rechargeOverlayLifecycle'
import {
isPendingOrderConflictError,
nextFrame,
payFlagsFromConfig,
resolvePendingOrderNoForModal,
useStateRef,
type PayChannel,
type PayFlags
} from './recharge/rechargeModalSupport'
import { RechargeOrdersDrawer,type RechargeOrderTabKey } from './recharge/RechargeOrdersDrawer'
import { RechargePayModal } from './recharge/RechargePayModal'
import { RechargeAmount, RechargeTitle, rechargeModalClasses } from './recharge/RechargePresentation'

export interface RechargeModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onPaid?: () => void
  /** Host may require a fresh, single-flight configuration instead of cached payment flags. */
  loadConfiguration?: () => Promise<AuthPublicConfigData | null>
}

/** 充值中心弹窗：选套餐下单 → 扫码支付轮询 → 订单管理 */
export function RechargeModal({ open, onOpenChange, onPaid, loadConfiguration = loadRechargePaymentConfiguration }: RechargeModalProps) {
  const router = useRouter()
  const token = useUserStore((s) => s.token)
  const user = useUserStore((s) => s.user)
  const { alipayEnabled, wxpayEnabled, anyPaymentEnabled, defaultPayType } =
    useAuthPublicConfig()
  const [configurationLoading, setConfigurationLoading] = useState(false)
  const [configurationError, setConfigurationError] = useState('')
  const configurationRevision = useRef(0)
  const refreshConfiguration = async () => {
    const revision = ++configurationRevision.current
    setConfigurationLoading(true); setConfigurationError('')
    try {
      const config = await loadConfiguration()
      if (!config) throw new Error('Payment configuration unavailable')
      if (revision === configurationRevision.current) ensurePayTypeSynced(payFlagsFromConfig(config))
    } catch {
      if (revision === configurationRevision.current) setConfigurationError('Failed to read payment methods, please retry')
    } finally {
      if (revision === configurationRevision.current) setConfigurationLoading(false)
    }
  }

  // 回调 / 定时器内读最新 props 与支付开关
  const onOpenChangeRef = useRef(onOpenChange)
  onOpenChangeRef.current = onOpenChange
  const onPaidRef = useRef(onPaid)
  onPaidRef.current = onPaid
  const payFlagsRef = useRef<PayFlags>({
    alipayEnabled,
    wxpayEnabled,
    anyPaymentEnabled,
    defaultPayType
  })
  payFlagsRef.current = { alipayEnabled, wxpayEnabled, anyPaymentEnabled, defaultPayType }

  const [packages, packagesRef, setPackages] = useStateRef<RechargePackageItem[]>([])
  const [selectedPackageId, selectedPackageIdRef, setSelectedPackageId] = useStateRef<
    number | null
  >(null)
  const [payType, payTypeRef, setPayType] = useStateRef<PayChannel>('alipay')
  const [creatingOrder, setCreatingOrder] = useState(false)
  const [showPayModal, showPayModalRef, setShowPayModal] = useStateRef(false)
  /** 正在发起「立即购买」的套餐 id */
  const [buyingPackageId, buyingPackageIdRef, setBuyingPackageId] = useStateRef<number | null>(null)

  const [qrImageSrc, setQrImageSrc] = useState('')
  const [, currentOrderNoRef, setCurrentOrderNo] = useStateRef('')
  const [currentAmount, setCurrentAmount] = useState<number | null>(null)
  const pollTimerRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const pollSessionRef = useRef(0)
  const pollRequestPendingRef = useRef(false)
  const qrSeqRef = useRef(0)

  const [showOrders, setShowOrders] = useState(false)
  const [orderTab, orderTabRef, setOrderTab] = useStateRef<RechargeOrderTabKey>('all')
  const [orders, ordersRef, setOrders] = useStateRef<RechargeOrderRow[]>([])
  const [, setOrdersLoading] = useState(false)
  const [repayingOrderNo, setRepayingOrderNo] = useState('')
  const [cancellingOrderNo, setCancellingOrderNo] = useState('')
  /** 订单列表中高亮（去支付跳转） */
  const [highlightOrderNo, setHighlightOrderNo] = useState('')
  /** 从订单管理「立即支付」进入扫码页时携带的订单行（用于金额/Credits 展示，因未选套餐） */
  const [repayOrderRow, repayOrderRowRef, setRepayOrderRow] = useStateRef<RechargeOrderRow | null>(
    null
  )
  /** 二维码有效期内不展示「刷新」，过期后展示 */
  const [showRefreshQrButton, setShowRefreshQrButton] = useState(false)
  const qrExpiryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const rechargeProfileLoggedIn = !!token

  /** 主标题：优先展示 username（与 localStorage user-info 一致） */
  const rechargeProfileNameLine = (() => {
    if (!rechargeProfileLoggedIn) return 'Not signed in'
    if (!user) return 'User'
    const name = user.nickName?.trim()
    if (name) return name
    if (user.email?.trim()) return user.email.trim()
    if (user.id) return `ID${user.id}`
    return 'User'
  })()

  /** 悬停完整信息：便于区分同名或核对账号 */
  const rechargeProfileTooltip = (() => {
    if (!user) return ''
    const parts: string[] = []
    if (user.username?.trim()) parts.push(user.username.trim())
    if (user.id) parts.push(`ID${user.id}`)
    if (user.email?.trim()) parts.push(user.email.trim())
    return parts.join(' · ')
  })()

  const selectedPackage = packages.find((p) => p.id === selectedPackageId) ?? null

  /** 扫码弹窗内展示金额（下单后以订单为准） */
  const payModalAmountText = (() => {
    if (currentAmount != null && !Number.isNaN(Number(currentAmount))) {
      return String(currentAmount)
    }
    if (repayOrderRow) {
      return formatPrice(Number(repayOrderRow.payPrice))
    }
    if (selectedPackage) return String(selectedPackage.payPrice)
    return '--'
  })()

  const payModalCreditsDisplay = (() => {
    if (repayOrderRow) {
      const c = repayOrderRow.credits
      const n = Number(c)
      if (!Number.isFinite(n)) return '—'
      return Number.isInteger(n) ? String(n) : formatPrice(n)
    }
    const c = selectedPackage?.credits
    if (c == null) return '—'
    const n = Number(c)
    if (!Number.isFinite(n)) return '—'
    return Number.isInteger(n) ? String(n) : formatPrice(n)
  })()

  function resolveActivePayType(flags: PayFlags): PayChannel | null {
    if (payTypeRef.current === 'alipay' && flags.alipayEnabled) return 'alipay'
    if (payTypeRef.current === 'wxpay' && flags.wxpayEnabled) return 'wxpay'
    return flags.defaultPayType
  }

  function ensurePayTypeSynced(flags: PayFlags) {
    const next = resolveActivePayType(flags)
    if (next) setPayType(next)
  }

  const stopPolling = useCallback(() => {
    pollSessionRef.current += 1
    pollRequestPendingRef.current = false
    if (pollTimerRef.current) {
      clearInterval(pollTimerRef.current)
      pollTimerRef.current = null
    }
  }, [])

  const clearQrExpiryTimer = useCallback(() => {
    if (qrExpiryTimerRef.current) {
      clearTimeout(qrExpiryTimerRef.current)
      qrExpiryTimerRef.current = null
    }
  }, [])

  /** 接口返回的 pendingRemainSeconds 倒计时结束后才显示「刷新二维码」；未返回则默认 180 秒 */
  function scheduleQrExpiry(remainSeconds: number | null | undefined) {
    clearQrExpiryTimer()
    setShowRefreshQrButton(false)
    const sec = remainSeconds != null && remainSeconds > 0 ? remainSeconds : 180
    qrExpiryTimerRef.current = setTimeout(() => {
      setShowRefreshQrButton(true)
      qrExpiryTimerRef.current = null
    }, sec * 1000)
  }

  function handleClose() {
    stopPolling()
    clearQrExpiryTimer()
    setShowRefreshQrButton(false)
    setHighlightOrderNo('')
    setRepayOrderRow(null)
    setShowPayModal(false)
    setShowOrders(false)
    onOpenChange(false)
  }

  function handlePayModalClose() {
    stopPolling()
    clearQrExpiryTimer()
    setShowRefreshQrButton(false)
    qrSeqRef.current++
    setQrImageSrc('')
    setCurrentOrderNo('')
    setCurrentAmount(null)
    setRepayOrderRow(null)
    setShowPayModal(false)
  }

  function openMemberAgreement() {
    onOpenChange(false)
    router.push('/about')
  }

  async function loadPackages(): Promise<RechargePackageItem[]> {
    try {
      const list = await rechargePackageList()
      setPackages(list)
      return list
    } catch (e: any) {
      message.error(e?.msg ?? e?.message ?? 'Failed to get credit packs')
      return packagesRef.current
    }
  }

  function getSelectedPackageLatest(): RechargePackageItem | null {
    return packagesRef.current.find((p) => p.id === selectedPackageIdRef.current) ?? null
  }

  function startPolling() {
    stopPolling()
    const orderNo = currentOrderNoRef.current
    if (!orderNo) return
    const session = pollSessionRef.current
    pollTimerRef.current = setInterval(async () => {
      if (pollRequestPendingRef.current || session !== pollSessionRef.current) return
      pollRequestPendingRef.current = true
      try {
        const order = await rechargeOrderQuery(orderNo)
        if (session !== pollSessionRef.current || currentOrderNoRef.current !== orderNo) return
        setCurrentAmount(order.payPrice)
        if (order.payStatus === 'paid') {
          stopPolling()
          void useUserStore.getState().fetchProfile()
          message.success('Top-up successful')
          setShowPayModal(false)
          onPaidRef.current?.()
          onOpenChangeRef.current(false)
        } else if (order.payStatus === 'failed' || order.payStatus === 'closed') {
          stopPolling()
          message.warning('The order has expired, please start the payment again')
        }
      } catch {
        // 轮询时静默，避免刷屏
      } finally {
        if (session === pollSessionRef.current) pollRequestPendingRef.current = false
      }
    }, 2500)
  }

  async function applyQrAndStartPolling(res: RechargeOrderCreateData, seq: number) {
    if (seq !== qrSeqRef.current) return
    setCurrentOrderNo(res.orderNo || '')
    setCurrentAmount(
      res.pendingPayPrice ??
        repayOrderRowRef.current?.payPrice ??
        getSelectedPackageLatest()?.payPrice ??
        null
    )
    setQrImageSrc(res.qrCode ? await payQrToImageSrc(res.qrCode) : '')
    if (seq !== qrSeqRef.current) return
    scheduleQrExpiry(res.pendingRemainSeconds)
    startPolling()
  }

  async function syncQrForSelection() {
    if (!showPayModalRef.current || !selectedPackageIdRef.current) return
    const flags = payFlagsRef.current
    ensurePayTypeSynced(flags)
    const channel = resolveActivePayType(flags)
    if (!channel) {
      message.warning('No payment method available, please try again later')
      return
    }
    const seq = ++qrSeqRef.current
    setCreatingOrder(true)
    try {
      const res = await rechargeOrderCreate({
        packageId: selectedPackageIdRef.current,
        payType: channel
      })
      if (seq !== qrSeqRef.current) return

      if (res.orderNo && res.qrCode) {
        await applyQrAndStartPolling(res, seq)
        return
      }

      if (res.pendingOrderNo) {
        const r2 = await rechargeOrderRepay(res.pendingOrderNo)
        if (seq !== qrSeqRef.current) return
        if (r2.orderNo && r2.qrCode) {
          await applyQrAndStartPolling(r2, seq)
          setShowOrders(false)
          return
        }
      }

      message.warning('No payment QR code received, please try again later')
      setQrImageSrc('')
    } catch (e: any) {
      if (seq === qrSeqRef.current) {
        if (await tryHandlePendingOrderConflict(e)) {
          setQrImageSrc('')
        } else {
          message.error(e?.msg ?? e?.message ?? 'Failed to create order')
          setQrImageSrc('')
        }
      }
    } finally {
      if (seq === qrSeqRef.current) setCreatingOrder(false)
    }
  }

  function openPendingOrderModal(orderNo: string, contentOverride?: string) {
    const content =
      contentOverride?.trim() ||
      `You have a pending order (${orderNo}). Pay or cancel it before subscribing.`
    Modal.confirm({
      className: 'recharge-confirm-modal',
      wrapClassName: 'create-flow-modal recharge-confirm-wrap',
      title: 'Pending order',
      content,
      okText: 'Go to payment',
      cancelText: 'Cancel',
      centered: true,
      onOk: () => {
        void goToOrderAndHighlight(orderNo)
      }
    })
  }

  /** 返回 true 表示已用 Modal 处理，不应再 toast 报错，且不应打开扫码弹窗 */
  async function tryHandlePendingOrderConflict(e: any): Promise<boolean> {
    if (!isPendingOrderConflictError(e)) return false
    setShowPayModal(false)
    const orderNo = await resolvePendingOrderNoForModal(e)
    const contentBase =
      String(e?.msg ?? '').trim() || 'You have a pending order. Pay or cancel it before subscribing.'
    if (orderNo) {
      openPendingOrderModal(orderNo, contentBase)
    } else {
      Modal.confirm({
        className: 'recharge-confirm-modal',
        wrapClassName: 'create-flow-modal recharge-confirm-wrap',
        title: 'Pending order',
        content: contentBase,
        okText: 'Go to payment',
        cancelText: 'Cancel',
        centered: true,
        async onOk() {
          setOrderTab('pending')
          setShowOrders(true)
          const rows = await loadOrders('pending')
          await nextFrame()
          const first = rows.find((r) => r.payStatus === 'pending')
          if (first?.orderNo) await goToOrderAndHighlight(first.orderNo)
        }
      })
    }
    return true
  }

  async function goToOrderAndHighlight(orderNo: string) {
    setOrderTab('pending')
    setHighlightOrderNo(orderNo)
    setShowOrders(true)
    await loadOrders('pending')
    await nextFrame()
    const safe =
      typeof CSS !== 'undefined' && CSS.escape ? CSS.escape(orderNo) : orderNo.replace(/"/g, '\\"')
    const el = document.querySelector(`[data-order-no="${safe}"]`)
    el?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    window.setTimeout(() => {
      setHighlightOrderNo('')
    }, 3500)
  }

  async function handleBuyNow(pkg: RechargePackageItem) {
    if (configurationLoading || configurationError || buyingPackageIdRef.current !== null) return
    const flags = payFlagsRef.current
    ensurePayTypeSynced(flags)
    const channel = resolveActivePayType(flags)
    if (!channel) {
      message.warning('No payment method available, please try again later')
      return
    }
    setSelectedPackageId(pkg.id)
    setPayType(channel)
    setBuyingPackageId(pkg.id)
    try {
      const res = await rechargeOrderCreate({
        packageId: pkg.id,
        payType: channel
      })

      const hasNewQr = !!(res.orderNo && res.qrCode)
      if (res.pendingOrderNo && !hasNewQr) {
        setShowPayModal(false)
        openPendingOrderModal(res.pendingOrderNo)
        return
      }

      if (hasNewQr) {
        setShowPayModal(true)
        await nextFrame()
        const seq = ++qrSeqRef.current
        setCreatingOrder(true)
        try {
          await applyQrAndStartPolling(res, seq)
        } finally {
          setCreatingOrder(false)
        }
        return
      }

      message.warning('No payment information received, please try again later')
    } catch (e: any) {
      if (await tryHandlePendingOrderConflict(e)) return
      message.error(e?.msg ?? e?.message ?? 'Failed to create order')
    } finally {
      setBuyingPackageId(null)
    }
  }

  async function refreshRepayQr() {
    if (!currentOrderNoRef.current) {
      message.warning('Order information is invalid, close and try again')
      return
    }
    const seq = ++qrSeqRef.current
    setCreatingOrder(true)
    try {
      const res = await rechargeOrderRepay(currentOrderNoRef.current)
      if (seq !== qrSeqRef.current) return
      if (res.orderNo && res.qrCode) {
        await applyQrAndStartPolling(res, seq)
        return
      }
      if (res.pendingOrderNo) {
        const r2 = await rechargeOrderRepay(res.pendingOrderNo)
        if (seq !== qrSeqRef.current) return
        if (r2.orderNo && r2.qrCode) {
          await applyQrAndStartPolling(r2, seq)
          return
        }
      }
      message.warning('No payment QR code received, please try again later')
    } catch (e: any) {
      if (seq === qrSeqRef.current) {
        message.error(e?.msg ?? e?.message ?? 'Failed to refresh QR code')
      }
    } finally {
      if (seq === qrSeqRef.current) setCreatingOrder(false)
    }
  }

  function handleRefreshQr() {
    if (!showPayModalRef.current) {
      message.warning('Complete the payment process first')
      return
    }
    if (repayOrderRowRef.current) {
      void refreshRepayQr()
      return
    }
    if (!selectedPackageIdRef.current) {
      message.warning('Complete the payment process first')
      return
    }
    void syncQrForSelection()
  }

  async function loadOrders(tab: RechargeOrderTabKey): Promise<RechargeOrderRow[]> {
    setOrdersLoading(true)
    try {
      const payStatusMap: Record<RechargeOrderTabKey, string | undefined> = {
        all: undefined,
        pending: 'pending',
        paid: 'paid',
        closed: 'closed'
      }
      const payStatus = payStatusMap[tab]
      const data = await rechargeOrderList({
        pageNum: 1,
        pageSize: 20,
        ...(payStatus ? { payStatus } : {})
      })
      setOrders(data.rows)
      return data.rows
    } catch (e: any) {
      message.error(e?.msg ?? e?.message ?? 'Failed to get the order list')
      return ordersRef.current
    } finally {
      setOrdersLoading(false)
    }
  }

  /** 订单列表「立即支付」：与「立即购买」一致，先打开扫码弹窗 → 请求继续支付 → 再展示二维码并轮询 */
  async function handleRepay(row: RechargeOrderRow) {
    if (configurationLoading || configurationError) { message.info('Confirm an available payment method first'); return }
    const flags = payFlagsRef.current
    ensurePayTypeSynced(flags)
    if (!flags.anyPaymentEnabled) {
      message.warning('No payment method available, please try again later')
      return
    }

    setRepayingOrderNo(row.orderNo)
    setRepayOrderRow(row)
    setShowOrders(false)
    setShowPayModal(true)
    await nextFrame()
    const seq = ++qrSeqRef.current
    setCreatingOrder(true)
    try {
      const res = await rechargeOrderRepay(row.orderNo)
      if (seq !== qrSeqRef.current) return
      if (res.orderNo && res.qrCode) {
        await applyQrAndStartPolling(res, seq)
        message.success('Payment QR code received')
        return
      }
      if (res.pendingOrderNo) {
        const r2 = await rechargeOrderRepay(res.pendingOrderNo)
        if (seq !== qrSeqRef.current) return
        if (r2.orderNo && r2.qrCode) {
          await applyQrAndStartPolling(r2, seq)
          message.success('Payment QR code received')
          return
        }
      }
      message.warning('No payment QR code received, please try again later')
      handlePayModalClose()
    } catch (e: any) {
      if (seq === qrSeqRef.current) {
        message.error(e?.msg ?? e?.message ?? 'Failed to resume payment')
        handlePayModalClose()
      }
    } finally {
      if (seq === qrSeqRef.current) setCreatingOrder(false)
      setRepayingOrderNo('')
    }
  }

  function handleCancelOrder(orderNo: string) {
    Modal.confirm({
      className: 'recharge-confirm-modal',
      wrapClassName: 'create-flow-modal recharge-confirm-wrap',
      title: 'Cancel payment?',
      content: 'Cancel this pending order? You will need to place a new order afterwards.',
      okText: 'OK',
      cancelText: 'Cancel',
      centered: true,
      async onOk() {
        setCancellingOrderNo(orderNo)
        try {
          await rechargeOrderCancel(orderNo)
          message.success('Canceled')
          await loadOrders(orderTabRef.current)
        } catch (e: any) {
          message.error(e?.msg ?? e?.message ?? 'Failed to cancel order')
          throw e
        } finally {
          setCancellingOrderNo('')
        }
      }
    })
  }

  function handleOrderTabChange(key: RechargeOrderTabKey) {
    setOrderTab(key)
    void loadOrders(key)
  }

  // 对应原 watch(() => props.open, ..., { immediate: true })：打开初始化 / 关闭清理
  useEffect(() => {
    if (!open) {
      configurationRevision.current += 1
      stopPolling()
      clearQrExpiryTimer()
      setShowRefreshQrButton(false)
      setHighlightOrderNo('')
      setRepayOrderRow(null)
      qrSeqRef.current++
      setQrImageSrc('')
      setCurrentOrderNo('')
      setCurrentAmount(null)
      setShowPayModal(false)
      setShowOrders(false)
      return
    }
    void (async () => {
      await refreshConfiguration()
      void useUserStore.getState().fetchProfile()
      const list = await loadPackages()
      if (list.length) {
        setSelectedPackageId(list[0].id)
      } else {
        setSelectedPackageId(null)
      }
      await loadOrders(orderTabRef.current)
    })()
    // 与原 watch(open) 对齐：仅在 open 变化时触发
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  // 对应原 watch(showOrders)：抽屉打开时刷新订单列表
  useEffect(() => {
    if (showOrders) void loadOrders(orderTabRef.current)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showOrders])

  // 对应原 watch(payType)：扫码弹窗内切换支付方式则按新渠道重新下单出码
  useEffect(() => {
    if (showPayModalRef.current && selectedPackageIdRef.current && !repayOrderRowRef.current) {
      void syncQrForSelection()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [payType])

  // 对应原 onBeforeUnmount：卸载时停止轮询与二维码过期定时器
  useEffect(() => {
    return () => {
      stopPolling()
      clearQrExpiryTimer()
    }
  }, [stopPolling, clearQrExpiryTimer])

  const paymentUnavailable = configurationLoading || !!configurationError || !anyPaymentEnabled

  return (
    <>
      {/* 第一步：选套餐（支付渠道在扫码弹窗内切换） */}
      <Modal
        open={open}
        width={920}
        footer={null}
        centered
        className="recharge-modal recharge-main-modal"
        classNames={rechargeModalClasses}
        wrapClassName="recharge-modal-wrap"
        zIndex={RECHARGE_MODAL_Z_INDEX}
        onCancel={handleClose}
        title={<RechargeTitle />}
      >
        <div className="recharge-modal__body">
          <div
            className={`recharge-modal__profile${
              !rechargeProfileLoggedIn ? ' recharge-modal__profile--guest' : ''
            }`}
          >
            <div className="recharge-modal__profile-avatar" aria-hidden="true">
              <img src={assetUrl(groupAvatar)} alt="" width={48} height={48} />
            </div>
            <div className="recharge-modal__profile-text">
              <span className="recharge-modal__profile-label">Account</span>
              <div className="recharge-modal__profile-name" title={rechargeProfileTooltip}>
                {rechargeProfileNameLine}
              </div>
            </div>
            <button type="button" className="recharge-modal__orders" onClick={() => setShowOrders(true)}>
              <HistoryOutlined aria-hidden /> Orders
            </button>
          </div>

          {configurationLoading || configurationError ? <div className="recharge-modal__pay-off" role={configurationError ? 'alert' : 'status'}>
            {configurationLoading ? 'Checking available payment methods…' : <>{configurationError}<button type="button" onClick={() => void refreshConfiguration()}>Reload</button></>}
          </div> : !anyPaymentEnabled && (
            <div className="recharge-modal__pay-off" role="status">
              Payments are not open yet, please try again later
            </div>
          )}

          <section aria-label="Credit packs" className="recharge-modal__packages">
            {packages.map((pkg) => {
              const busy = buyingPackageId === pkg.id
              const price = formatPrice(pkg.payPrice)
              const credits = formatCreditAmount(pkg.credits)
              return (
                <article key={pkg.id} className={busy ? 'recharge-package is-busy' : 'recharge-package'}>
                  <div className="recharge-package__points">
                    <span className="recharge-package__point-icon" aria-hidden="true">
                      <span className="recharge-package__point-mark" style={{ maskImage: `url("${assetUrl(starlightCoin)}")` }} />
                    </span>
                    <span><strong>{credits}</strong> Credits</span>
                  </div>
                  <div className="recharge-package__price-block">
                    <span className="recharge-package__price-label">Amount due</span>
                    <RechargeAmount value={price} />
                    {Number(pkg.originalPrice) > Number(pkg.payPrice) && (
                      <span className="recharge-package__origin">Original price <del>¥{formatPrice(pkg.originalPrice)}</del></span>
                    )}
                  </div>
                  <button
                    type="button"
                    className="recharge-package__buy"
                    disabled={paymentUnavailable || buyingPackageId !== null}
                    aria-busy={busy}
                    aria-label={busy ? 'Creating order' : `Buy ${credits} credits, ¥${price}`}
                    onClick={() => void handleBuyNow(pkg)}
                  >
                    {busy ? <><LoadingOutlined aria-hidden /> Creating order</> : paymentUnavailable
                      ? 'Unavailable'
                      : 'Top up'}
                  </button>
                </article>
              )
            })}
          </section>

          <footer className="recharge-modal__footer-bottom">
            <p className="recharge-modal__footer-agree">
              <span className="recharge-modal__footer-agree-text">Before buying, please read and accept the</span>
              <button
                type="button"
                className="recharge-modal__footer-agree-link"
                onClick={openMemberAgreement}
              >
                Membership Agreement
              </button>
            </p>
          </footer>
        </div>
      </Modal>

      {/* 历史侧栏与主 Modal 并列挂载，避免嵌套 Portal 的遮罩和焦点生命周期互相干扰。 */}
      <RechargeOrdersDrawer
        open={showOrders}
        onClose={() => setShowOrders(false)}
        orderTab={orderTab}
        onTabChange={handleOrderTabChange}
        orders={orders}
        highlightOrderNo={highlightOrderNo}
        repayingOrderNo={repayingOrderNo}
        cancellingOrderNo={cancellingOrderNo}
        onRepay={(row) => void handleRepay(row)}
        onCancelOrder={handleCancelOrder}
      />

      {/* 第二步：扫码支付 */}
      <RechargePayModal
        open={showPayModal}
        payType={payType}
        onPayTypeChange={setPayType}
        alipayEnabled={alipayEnabled}
        wxpayEnabled={wxpayEnabled}
        anyPaymentEnabled={anyPaymentEnabled}
        amountText={payModalAmountText}
        creditsDisplay={payModalCreditsDisplay}
        qrImageSrc={qrImageSrc}
        showRefreshQrButton={showRefreshQrButton}
        creatingOrder={creatingOrder}
        onRefreshQr={handleRefreshQr}
        onClose={handlePayModalClose}
      />
    </>
  )
}
export default RechargeModal
