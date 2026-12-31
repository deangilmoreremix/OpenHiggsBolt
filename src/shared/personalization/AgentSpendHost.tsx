/**
 * Mountable host for the agent spend screen (AgentSpendApprovalPanel) and the browser job runner, for the page that embeds Postmill
 * (app/social/page.tsx). It builds the host approval client (this app's own endpoint, the signed-in customer's cookie session) and, only when a
 * job is claimed, the existing MuAPI generation adapter on the customer's own key. Nothing here runs without a signed-in customer.
 */
import { useMemo } from 'react'
import { createAgentSpendClient } from '../../../services/postmill/host-core/src/client'
import { getApiKey as readStoredApiKey } from '@/lib/authConfig'
import { AgentSpendApprovalPanel } from './AgentSpendApprovalPanel'
import { createAgentJobRunner } from './agentSpendRunner'

export interface AgentSpendHostProps {
  /** The signed-in Clerk user id: the tenant of every approval. */
  userId: string | null | undefined
  getApiKey?: () => string | null
}

export function AgentSpendHost({ userId, getApiKey }: AgentSpendHostProps) {
  const { client, runner } = useMemo(() => {
    const key = () => (getApiKey ? getApiKey() : readStoredApiKey()) || null
    const client = createAgentSpendClient({ endpoint: '/api/postmill/approvals' })
    const runner = createAgentJobRunner({
      client,
      tenantId: () => userId ?? null,
      getApiKey: key,
      // The existing MuAPI generation adapter on the customer's own key. `execute`, not `executePaid`: the host already consumed the authorization when it handed the job over.
      execute: async (plan, authorization) => {
        if (!userId) return { status: 'failed', outputUrls: [], errorCode: 'not_signed_in' }
        const { createPostmillHost } = await import('@/lib/postmill/postmillHost')
        const host = createPostmillHost({ userId, mode: 'full', getApiKey: key })
        const res = await host.services.generation!.execute(plan, authorization, { wait: true })
        const row = res.rows[0]
        return { status: row?.status ?? 'failed', outputUrls: row?.outputUrls ?? [], errorCode: res.errors[0]?.code }
      },
    })
    return { client, runner }
  }, [userId, getApiKey])
  if (!userId) return null
  return <AgentSpendApprovalPanel client={client} runner={runner} />
}
