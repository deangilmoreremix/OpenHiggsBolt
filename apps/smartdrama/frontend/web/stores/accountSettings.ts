import { create } from 'zustand'
import { isEmbedded } from '@/config/embed'

export type AccountSettingsSection = 'muapi' | 'sessions' | 'history' | 'delete'

interface AccountSettingsStore {
  open: boolean
  section: AccountSettingsSection
  openPanel: (section?: AccountSettingsSection) => void
  closePanel: () => void
  setSection: (section: AccountSettingsSection) => void
}

export const useAccountSettingsStore = create<AccountSettingsStore>((set) => ({
  open: false,
  section: 'muapi',
  // Inside the main apps there is no key section here: the host's API keys window is the only one.
  openPanel: (section = 'muapi') => set({ open: true, section: section === 'muapi' && isEmbedded() ? 'sessions' : section }),
  closePanel: () => set({ open: false }),
  setSection: (section) => set({ section })
}))

export function openAccountSettings(section: AccountSettingsSection = 'muapi') {
  useAccountSettingsStore.getState().openPanel(section)
}

export function closeAccountSettings() {
  useAccountSettingsStore.getState().closePanel()
}
