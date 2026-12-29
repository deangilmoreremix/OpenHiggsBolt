'use client'

import { Modal } from 'antd'
import type { CSSProperties } from 'react'
import { assetUrl } from '~/utils/assetUrl'
/** 扫码弹窗：微信（资源文件名为 wx-icon.svg，与稿 we-icon 对应） */
import iconWxPay from '~/assets/img/icon/wx-icon.svg'
import iconZfg from '~/assets/img/icon/zfg-icon.svg'
import { RechargeAmount, RechargeTitle, rechargeModalClasses } from './RechargePresentation'

/** 第二步扫码支付弹窗蒙层毛玻璃（第一步充值中心不加） */
const rechargePayModalMaskStyle: CSSProperties = {
  WebkitBackdropFilter: 'blur(10px)',
  backdropFilter: 'blur(10px)',
  backgroundColor: 'rgba(8, 12, 22, 0.52)'
}

export interface RechargePayModalProps {
  open: boolean
  payType: 'wxpay' | 'alipay'
  onPayTypeChange: (payType: 'wxpay' | 'alipay') => void
  alipayEnabled: boolean
  wxpayEnabled: boolean
  anyPaymentEnabled: boolean
  /** 支付金额文案（下单后以订单为准） */
  amountText: string
  /** 商品内容 Credits 文案 */
  creditsDisplay: string
  qrImageSrc: string
  showRefreshQrButton: boolean
  creatingOrder: boolean
  onRefreshQr: () => void
  onClose: () => void
}

/** 第二步：查看订单金额并扫码支付。 */
export function RechargePayModal({
  open,
  payType,
  onPayTypeChange,
  alipayEnabled,
  wxpayEnabled,
  anyPaymentEnabled,
  amountText,
  creditsDisplay,
  qrImageSrc,
  showRefreshQrButton,
  creatingOrder,
  onRefreshQr,
  onClose
}: RechargePayModalProps) {
  return (
    <Modal
      open={open}
      width={464}
      footer={null}
      title={<RechargeTitle payment />}
      centered
      className="recharge-modal recharge-pay-modal"
      classNames={rechargeModalClasses}
      wrapClassName="recharge-modal-wrap recharge-pay-modal-wrap"
      styles={{ mask: rechargePayModalMaskStyle }}
      zIndex={1100}
      mask={{ closable: false }}
      onCancel={onClose}
    >
      <div className="recharge-pay-modal__body">
        <div className="recharge-pay-modal__summary">
          <span className="recharge-pay-modal__summary-label">Amount due</span>
          <RechargeAmount value={amountText} />
          <span className="recharge-pay-modal__credits">Top up <strong>{creditsDisplay}</strong> Credits</span>
        </div>

        <div className="recharge-pay-modal__pay-row">
          <span className="recharge-pay-modal__pay-label">Payment method</span>
          {anyPaymentEnabled ? (
            <div className="recharge-pay-modal__methods" role="group" aria-label="Payment method">
              {alipayEnabled && (
                <button
                  type="button"
                  className="recharge-pay-method"
                  aria-pressed={payType === 'alipay'}
                  onClick={() => onPayTypeChange('alipay')}
                >
                  <img
                    src={assetUrl(iconZfg)}
                    alt=""
                    className="recharge-pay-method__icon"
                    width={22}
                    height={22}
                  />
                  Alipay
                </button>
              )}
              {wxpayEnabled && (
                <button
                  type="button"
                  className="recharge-pay-method"
                  aria-pressed={payType === 'wxpay'}
                  onClick={() => onPayTypeChange('wxpay')}
                >
                  <img
                    src={assetUrl(iconWxPay)}
                    alt=""
                    className="recharge-pay-method__icon"
                    width={22}
                    height={22}
                  />
                  WeChat Pay
                </button>
              )}
            </div>
          ) : (
            <p className="recharge-pay-modal__pay-unavailable">No payment method available, please try again later</p>
          )}
        </div>

        {anyPaymentEnabled && (
          <p className="recharge-pay-modal__lead-hint">
            {payType === 'wxpay' ? 'Scan with WeChat to pay' : 'Scan with Alipay to pay'}
          </p>
        )}

        <div
          className={`recharge-modal__qr-wrap recharge-modal__qr-wrap--pay${showRefreshQrButton ? ' recharge-modal__qr-wrap--expired' : ''}`}
        >
          {qrImageSrc && !creatingOrder ? (
            <>
              <img src={qrImageSrc} alt="Payment QR code" className="recharge-modal__qr" />
              <div className="recharge-modal__scan-line" aria-hidden="true" />
              {showRefreshQrButton && (
                <button
                  type="button"
                  className="recharge-pay-qr-refresh-overlay"
                  disabled={creatingOrder}
                  aria-busy={creatingOrder}
                  onClick={onRefreshQr}
                >
                  <span className="recharge-pay-qr-refresh-overlay__text">
                    {creatingOrder ? 'Refreshing…' : 'Refresh QR code'}
                  </span>
                </button>
              )}
            </>
          ) : (
            <div className="recharge-modal__qr-empty">
              {creatingOrder ? 'Generating payment QR code…' : 'Please wait'}
            </div>
          )}
        </div>

        <p className="recharge-pay-modal__disclaimer">Credit packs are virtual goods and are non-refundable without cause</p>
      </div>
    </Modal>
  )
}

export default RechargePayModal
