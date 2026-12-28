'use client'

import { AuthDarkField } from '~/components/auth/AuthDarkField'
import { unlockAuthInputAutofill } from '~/utils/authUnlockAutofill'

export function SectionIntro({ title, description }: { title: string; description: string }) {
  return (
    <header className="account-settings__section-head">
      <h3>{title}</h3>
      <p>{description}</p>
    </header>
  )
}

export function Field({
  label,
  value,
  onChange,
  placeholder,
  type = 'text',
  maxLength,
  autoComplete
}: {
  label: string
  value: string
  onChange: (value: string) => void
  placeholder: string
  type?: 'text' | 'password'
  maxLength?: number
  autoComplete?: string
}) {
  return (
    <label className="account-settings__field">
      <span>{label}</span>
      <AuthDarkField
        type={type}
        value={value}
        placeholder={placeholder}
        maxLength={maxLength}
        autoComplete={autoComplete}
        surface="solid"
        showPasswordToggle={type === 'password'}
        onChange={onChange}
        onUnlockAutofill={unlockAuthInputAutofill}
      />
    </label>
  )
}
