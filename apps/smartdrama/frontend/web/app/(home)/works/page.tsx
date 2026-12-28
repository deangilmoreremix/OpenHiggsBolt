'use client'

import WorksLibraryPanel from '~/components/home/WorksLibraryPanel'
import { useHomeShellCreateModal } from '~/composables/useHomeShellCreateModal'
import { requestSignIn } from '~/utils/signIn'
import { useUserStore } from '~/stores/user'

/** 原 pages/works.vue：layout=home-new，由 app/(home)/layout.tsx 承担壳层。 */
export default function WorksPage() {
  const token = useUserStore((s) => s.token)

  const isLoggedIn = !!token
  const homeCreateModal = useHomeShellCreateModal()

  function goLogin() {
    requestSignIn({ redirect: '/works' })
  }

  function onOpenCreate(tab: 'film' | 'series') {
    if (!isLoggedIn) {
      goLogin()
      return
    }
    homeCreateModal.openCreateModal({ worksTab: tab, postCreateDestination: 'choose' })
  }

  return <WorksLibraryPanel onOpenCreate={onOpenCreate} />
}
