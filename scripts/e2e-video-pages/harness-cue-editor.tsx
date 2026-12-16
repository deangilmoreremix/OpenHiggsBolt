'use client'
// TEMPORARY e2e harness (not committed to app/): mounts the REAL PageEditor for one page without the rest of the studio shell
// (much lighter to compile than harness-page.tsx). The page row comes from GET /api/landing-pages/<id>, which the spec answers.
// ?page=<id>
import { useEffect, useState } from 'react'
import PageEditor from '@/src/apps/video-pages/PageEditor'

export default function Harness() {
  const [page, setPage] = useState<any>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get('page') || ''
    fetch(`/api/landing-pages/${id}`).then((r) => r.json()).then((j) => setPage(j.page)).catch((e) => setError(String(e)))
  }, [])
  return (
    <div style={{ minHeight: '100vh', background: '#050505', color: '#fff', padding: 12 }}>
      {error ? <p role="alert">{error}</p> : null}
      {page ? <PageEditor page={page} onBack={() => {}} onChanged={(p: any) => setPage(p)} /> : <p>Loading…</p>}
    </div>
  )
}
