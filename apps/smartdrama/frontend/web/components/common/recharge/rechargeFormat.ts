import type { CreditConsumeRecordRow } from '~/types/business-api'

/** 金额展示：整数不带小数，小数去尾零，非法值 -- */
export function formatPrice(n: number) {
  const x = Number(n)
  if (!Number.isFinite(x)) return '--'
  if (Number.isInteger(x)) return String(x)
  const t = x.toFixed(2)
  return t.replace(/\.?0+$/, '')
}

export function formatCreditAmount(n: number) {
  const x = Number(n)
  if (!Number.isFinite(x)) return '—'
  return formatPrice(x)
}

export function formatConsumeChange(changeAmount: number) {
  const n = Number(changeAmount)
  if (!Number.isFinite(n)) return '—'
  if (n === 0) return '0'
  const abs = formatCreditAmount(Math.abs(n))
  return n > 0 ? `+${abs}` : `-${abs}`
}

export function consumeAmountLabel(row: CreditConsumeRecordRow) {
  const n = Number(row.changeAmount)
  if (!Number.isFinite(n)) return ''
  if (n < 0) return 'Net spent'
  if (n > 0) return 'Net gained'
  if (row.hasRefund && Number(row.refundAmount) > 0) return 'Fully refunded'
  return 'No change'
}

export function consumeDetailItems(row: CreditConsumeRecordRow): string[] {
  const items: string[] = []
  const frozen = Number(row.frozenAmount)
  if (Number.isFinite(frozen) && frozen > 0) {
    items.push(`Held ${formatCreditAmount(frozen)}`)
  }
  const consumed = Number(row.consumedAmount)
  if (Number.isFinite(consumed) && consumed > 0) {
    items.push(`Spent ${formatCreditAmount(consumed)}`)
  }
  const refund = Number(row.refundAmount)
  if (row.hasRefund && Number.isFinite(refund) && refund > 0) {
    items.push(`Refunded ${formatCreditAmount(refund)}`)
  }
  const extra = Number(row.extraAmount)
  if (Number.isFinite(extra) && extra > 0) {
    items.push(`Extra charge ${formatCreditAmount(extra)}`)
  }
  return items
}

export function formatPayStatus(v: string) {
  if (v === 'pending') return 'Pending payment'
  if (v === 'paid') return 'Paid'
  if (v === 'failed') return 'Payment failed'
  if (v === 'closed') return 'Canceled'
  if (v === 'refunded') return 'Refunded'
  return v
}
