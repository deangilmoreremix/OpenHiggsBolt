'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { DemoPersonalizeProvider, useDemoPersonalize } from './DemoPersonalizeProvider'
import { PostmillBulkBridgeHost } from './PostmillBulkBridgeHost'
import { openBulkProject, readOpenBulkProject } from './bulkProjects'

/**
 * The render bridge strip plus the hand-off to the personalization editor: the Bulk Create batch panel's "Open project", and a page
 * link `/social?openBulkProject=<id>` (what the dialog's "Open project" opens in a new tab), open that saved project in the same editor
 * every other personalization project uses. Brings its own `DemoPersonalizeProvider`.
 */
function SocialBridgeInner() {
  const { openPersonalize } = useDemoPersonalize()
  const [note, setNote] = useState<string | null>(null)
  const opened = useRef(false)
  const open = useCallback((id: string) => {
    setNote(null)
    void openBulkProject(id, { open: (options) => openPersonalize(options as never) }).then((result) => { if (!result.ok) setNote(result.error) })
  }, [openPersonalize])
  useEffect(() => {
    if (opened.current) return
    opened.current = true
    const id = readOpenBulkProject(window.location.search)
    if (id) open(id)
  }, [open])
  return (
    <>
      {/* durable: every batch and finished video is kept in this browser, so a reload resumes a running batch and the batch panel keeps the history. */}
      <PostmillBulkBridgeHost durable openProject={open} />
      {note && <p role="alert" data-social-open-project-error="" style={{ margin: '4px 0 0', color: '#fca5a5', fontSize: 12.5 }}>{note}</p>}
    </>
  )
}

export function SocialBridge() {
  return <DemoPersonalizeProvider><SocialBridgeInner /></DemoPersonalizeProvider>
}

export default SocialBridge
