import type { BillingRuleItemVO, ModelBillingDetailVO } from '~/types/business-api'
import './ModelBillingRules.css'

interface Props {
  billing?: ModelBillingDetailVO | null
  maxRules?: number
  className?: string
  /** 紧凑提交区只展示当前档，不提示其余档位。 */
  showMore?: boolean
}

const CONDITION_LABELS: Record<string, string> = {
  resolution: 'Resolution',
  generateMode: 'Mode',
  duration: 'Duration',
  durationSeconds: 'Duration',
  inputTokens: 'Input tokens',
  referenceImageCount: 'Reference images',
  inputVideoCount: 'Input video',
  audio: 'Audio',
  audioMode: 'Audio'
}

const VALUE_LABELS: Record<string, string> = {
  TEXT_TO_IMAGE: 'Text to image',
  IMAGE_TO_IMAGE: 'Image to image',
  IMAGE_EDIT: 'Image editing',
  TEXT_TO_VIDEO: 'Text to video',
  IMAGE_TO_VIDEO: 'Image to video',
  REFERENCE_TO_VIDEO: 'Reference to video',
  FIRST_LAST_FRAME_TO_VIDEO: 'First/last frame to video',
  TRUE: 'Supported',
  FALSE: 'Not supported'
}

function parseChoices(value: unknown): unknown[] {
  if (Array.isArray(value)) return value
  if (typeof value !== 'string') return [value]
  const text = value.trim()
  if (text.startsWith('[') && text.endsWith(']')) {
    try {
      const parsed = JSON.parse(text)
      if (Array.isArray(parsed)) return parsed
    } catch {
      // 非 JSON 文本继续按单值展示。
    }
  }
  return [text]
}

function displayChoice(value: unknown): string {
  const choices = parseChoices(value)
    .filter((item) => item != null && String(item).trim())
    .map((item) => {
      const raw = String(item).trim()
      return VALUE_LABELS[raw.toUpperCase()] || raw
    })
  const normalized = new Set(choices.map((item) => item.toUpperCase()))
  if (
    choices.length === 3 &&
    normalized.has('SD') &&
    normalized.has('1K') &&
    normalized.has('2K')
  ) {
    return '2K and below'
  }
  return choices.join(', ')
}

function fallbackRuleName(value: unknown): string {
  const name = String(value || '').trim()
  if (!name) return 'Default tier'
  return /fallback|default|兜底/i.test(name) ? 'Other specs' : name
}

function displayNumber(value: unknown): string {
  if (value == null || value === '') return ''
  const numeric = Number(value)
  if (!Number.isFinite(numeric)) return String(value)
  return numeric.toLocaleString('en-US', { maximumFractionDigits: 6 })
}

function displayRange(min: unknown, max: unknown, unit = ''): string {
  const lower = displayNumber(min)
  const upper = displayNumber(max)
  if (lower && upper && lower !== upper) return `${lower}-${upper}${unit}`
  return `${lower || upper}${unit}`
}

function ruleConditions(rule: BillingRuleItemVO): string {
  const parts: string[] = []
  if (rule.resolution) parts.push(`Spec: ${displayChoice(rule.resolution)}`)
  if (rule.generateMode) parts.push(`Capability: ${displayChoice(rule.generateMode)}`)
  if (rule.durationMin != null || rule.durationMax != null) {
    parts.push(displayRange(rule.durationMin, rule.durationMax, ' s'))
  }
  if (rule.inputTokensMin != null || rule.inputTokensMax != null) {
    parts.push(`Input ${displayRange(rule.inputTokensMin, rule.inputTokensMax)} tokens`)
  }
  if (rule.referenceImageCountMin != null || rule.referenceImageCountMax != null) {
    parts.push(`Reference images ${displayRange(rule.referenceImageCountMin, rule.referenceImageCountMax, ' imgs')}`)
  }
  if (rule.inputVideoCountMin != null || rule.inputVideoCountMax != null) {
    parts.push(`Input videos ${displayRange(rule.inputVideoCountMin, rule.inputVideoCountMax, ' clips')}`)
  }
  if (rule.audioMode) parts.push(`Audio ${displayChoice(rule.audioMode)}`)

  const known = new Set([
    'resolution',
    'generateMode',
    'duration',
    'durationSeconds',
    'durationMin',
    'durationMax',
    'inputTokens',
    'inputTokensMin',
    'inputTokensMax',
    'referenceImageCount',
    'referenceImageCountMin',
    'referenceImageCountMax',
    'inputVideoCount',
    'inputVideoCountMin',
    'inputVideoCountMax',
    'audio',
    'audioMode'
  ])
  for (const [key, value] of Object.entries(rule.matchConditions || {})) {
    if (known.has(key) || value == null || value === '') continue
    const rendered = displayChoice(value)
    parts.push(`${CONDITION_LABELS[key] || key} ${rendered}`)
  }
  return [...new Set(parts)].join(' · ') || fallbackRuleName(rule.skuName)
}

function rulePrice(rule: BillingRuleItemVO, creditUnit: string): string {
  const meterType = String(rule.meterType || '').toUpperCase()
  if (meterType === 'TOKEN' || rule.inputPricePerMillion != null || rule.outputPricePerMillion != null) {
    const input = displayNumber(rule.inputPricePerMillion)
    const output = displayNumber(rule.outputPricePerMillion)
    const tokenPrices = [input ? `Input ${input}` : '', output ? `Output ${output}` : '']
      .filter(Boolean)
      .join(' / ')
    return tokenPrices ? `${tokenPrices} ${creditUnit}/M tokens` : 'Final price is per actual quote'
  }
  if (rule.pricePerSecond != null) return `${displayNumber(rule.pricePerSecond)} ${creditUnit}/sec`
  if (rule.packagePrice != null) return `${displayNumber(rule.packagePrice)} ${creditUnit}/${rule.unitName || 'run'}`
  if (rule.unitPrice != null) return `${displayNumber(rule.unitPrice)} ${creditUnit}/${rule.unitName || 'run'}`
  return 'Final price is per actual quote'
}

/** 展示服务端倍率折算后的 SKU 规则；不会把 MIXED 模型拆成多个模型项。 */
export function ModelBillingRules({
  billing,
  maxRules = 2,
  className = '',
  showMore = true
}: Props) {
  const rules = Array.isArray(billing?.rules) ? billing.rules : []
  if (!rules.length) return null
  const visible = rules.slice(0, Math.max(1, maxRules))
  const rawCreditUnit = String(billing?.creditUnit || 'Credits').trim()
  const creditUnit = /^credits?$/i.test(rawCreditUnit) ? 'Credits' : rawCreditUnit
  const imageInputPrice =
    billing?.inputPricing?.imageUnitPrice != null
      ? billing.inputPricing.imageUnitPrice
      : rules.find((rule) => rule.inputImagePrice != null)?.inputImagePrice
  const imageFreeCount =
    billing?.inputPricing?.imageFreeCount != null
      ? billing.inputPricing.imageFreeCount
      : rules.find((rule) => rule.inputImageFreeCount != null)?.inputImageFreeCount
  const videoInputPrice =
    billing?.inputPricing?.videoUnitPrice != null
      ? billing.inputPricing.videoUnitPrice
      : rules.find((rule) => rule.inputVideoPricePerSecond != null)?.inputVideoPricePerSecond
  return (
    <div className={['model-billing-rules', className].filter(Boolean).join(' ')}>
      {visible.map((rule, index) => (
        <div className="model-billing-rules__row" key={rule.skuCode || `${rule.skuName || 'rule'}-${index}`}>
          <span className="model-billing-rules__condition" title={ruleConditions(rule)}>
            {ruleConditions(rule)}
          </span>
          <span className="model-billing-rules__price">{rulePrice(rule, creditUnit)}</span>
        </div>
      ))}
      {showMore && rules.length > visible.length ? (
        <span className="model-billing-rules__more">Plus {rules.length - visible.length}  more tiers</span>
      ) : null}
      {imageInputPrice != null || videoInputPrice != null ? (
        <div className="model-billing-rules__row">
          <span className="model-billing-rules__condition">Input media</span>
          <span className="model-billing-rules__price">
            {[
              imageInputPrice != null
                ? `Images ${displayNumber(imageInputPrice)} ${creditUnit}/image${
                    Number(imageFreeCount) > 0 ? ` (first ${imageFreeCount} free)` : ''
                  }`
                : '',
              videoInputPrice != null
                ? `Video ${displayNumber(videoInputPrice)} ${creditUnit}/sec`
                : ''
            ]
              .filter(Boolean)
              .join(' · ')}
          </span>
        </div>
      ) : null}
    </div>
  )
}

export default ModelBillingRules
