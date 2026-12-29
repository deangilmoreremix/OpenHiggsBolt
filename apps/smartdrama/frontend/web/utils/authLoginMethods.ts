export type CodeLoginChannel = 'sms' | 'email'

export interface CodeLoginPresentation {
  enabled: boolean
  tabLabel: string
  accountLabel: string
  accountPlaceholder: string
  registrationHint: string
}

export interface WechatLoginPresentation {
  enabled: boolean
  title: string
  description: string
}

/** 根据当前启用的验证码渠道生成与实际能力一致的登录文案。 */
export function getCodeLoginPresentation(
  smsEnabled: boolean,
  emailEnabled: boolean
): CodeLoginPresentation {
  if (smsEnabled && emailEnabled) {
    return {
      enabled: true,
      tabLabel: 'Phone/email',
      accountLabel: 'Phone or email',
      accountPlaceholder: 'Enter phone or email',
      registrationHint: '; unregistered phone or email creates an account automatically'
    }
  }
  if (smsEnabled) {
    return {
      enabled: true,
      tabLabel: 'Phone',
      accountLabel: 'Phone',
      accountPlaceholder: 'Enter a phone number',
      registrationHint: '; unregistered phone numbers create an account automatically'
    }
  }
  if (emailEnabled) {
    return {
      enabled: true,
      tabLabel: 'Email',
      accountLabel: 'Email',
      accountPlaceholder: 'Enter an email',
      registrationHint: '; unregistered emails create an account automatically'
    }
  }
  return {
    enabled: false,
    tabLabel: '',
    accountLabel: 'Account',
    accountPlaceholder: 'Enter your account',
    registrationHint: ''
  }
}

/** 按开关约束验证码登录渠道；单渠道开启时不再根据用户输入猜测另一渠道。 */
export function resolveCodeLoginChannel(
  target: string,
  smsEnabled: boolean,
  emailEnabled: boolean
): CodeLoginChannel | null {
  if (smsEnabled && emailEnabled) return target.includes('@') ? 'email' : 'sms'
  if (smsEnabled) return 'sms'
  if (emailEnabled) return 'email'
  return null
}

/** 校验验证码目标是否符合当前已选择渠道的基础格式。 */
export function isValidCodeLoginTarget(target: string, channel: CodeLoginChannel): boolean {
  const value = target.trim()
  if (channel === 'sms') return /^1[3-9]\d{9}$/.test(value)
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)
}

/** 根据微信扫码开关返回二维码区或标准占位区所需文案。 */
export function getWechatLoginPresentation(enabled: boolean): WechatLoginPresentation {
  return enabled
    ? { enabled: true, title: 'WeChat QR sign-in', description: 'Scan with WeChat to sign in' }
    : { enabled: false, title: 'Quick sign in', description: 'Use the account method on the left' }
}
