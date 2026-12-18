// The notification UI was deployed once with a circular import: NotificationCenter imported NotificationSettings, which
// imported CATEGORY_LABELS back from NotificationCenter and read it at module level (Object.keys(CATEGORY_LABELS)).
// Loading /notifications evaluated Settings first, while Center's constants were still uninitialised, and the Netlify
// server handler died on every request with "Cannot access 'v' before initialization" (a deploy preview returned 502 for
// every URL). Importing each component as the FIRST import of a fresh module graph reproduces that order.
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: () => {} }) }))
vi.mock('@/components/NotificationProvider', () => ({ useNotification: () => ({}), NotificationProvider: ({ children }) => children }))

beforeEach(() => { vi.resetModules() })

describe('notification components load without an import cycle reading uninitialised constants', () => {
  it.each([
    ['NotificationCenter (what /notifications imports first)', '../../../components/notifications/NotificationCenter'],
    ['NotificationSettings', '../../../components/notifications/NotificationSettings'],
    ['NotificationPreferences', '../../../components/notifications/NotificationPreferences'],
    ['NotificationBell', '../../../components/notifications/NotificationBell'],
  ])('%s', async (_name, path) => {
    const mod = await import(/* @vite-ignore */ path)
    expect(mod.default).toBeTruthy()
  })

  it('the category labels live in a leaf module that imports no component', async () => {
    const { CATEGORY_LABELS, CATEGORY_TINT } = await import('../../../components/notifications/categories')
    expect(Object.keys(CATEGORY_LABELS).length).toBeGreaterThan(0)
    expect(Object.keys(CATEGORY_TINT).sort()).toEqual(Object.keys(CATEGORY_LABELS).sort())
  })
})
