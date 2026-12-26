// Page-side harness for the Free AI panel and the Email kit. Bundled by build.mjs (esbuild, no Next).
// The engine uses the real LlmClient with the bundled llm worker; ORT wasm files are served beside the bundle.
import { createRoot } from 'react-dom/client'
import { createElement } from 'react'
import { FreeAiPanel } from '../../../src/components/freeAI/FreeAiPanel'
import { EmailKitPanel } from '../../../src/components/emailMarketing/EmailKitPanel'
import { FreeAiEngine } from '../../../src/lib/freeAI/engine'
import { LlmClient } from '../../../src/lib/smartsales/browserAI/llmClient'
import { summarize, draftMarketingCopy, classify } from '../../../src/lib/freeAI/tasks'

const base = new URL('./', location.href).href
const engine = new FreeAiEngine({ clientFactory: () => new LlmClient({ workerFactory: () => new Worker(new URL('llm.worker.js', base), { type: 'module' }) as never, wasmPaths: base }) })

const contacts = [
  { email: 'ann@acme.com', firstName: 'Ann', company: 'Acme', link: 'https://go.example.com/p/ann', thumbnailUrl: '' },
  { email: 'info@acme.com', firstName: '', company: 'Acme', link: 'https://go.example.com/p/2' },
  { email: 'bob@mailinator.com', firstName: 'Bob', company: 'Temp' },
]
const accent = new URLSearchParams(location.search).get('accent') || '#22d3ee'
createRoot(document.getElementById('kit')!).render(createElement(EmailKitPanel, { accent, contacts, brand: { businessName: 'Acme Co', primary: accent } }))
createRoot(document.getElementById('ai')!).render(createElement(FreeAiPanel, { accent, engine, initialText: 'Our new plan launches Monday. It costs less than the old plan. Customers asked for lower prices and the plan delivers them. The office dog is called Rex.' }))

;(window as unknown as { __h: unknown }).__h = {
  engine,
  state: () => engine.state,
  async runTasks(text: string) {
    const s = await summarize(text, { generator: engine.generator })
    const c = await draftMarketingCopy({ product: 'Acme Gutters', audience: 'homeowners', keyPoints: ['free quotes'] }, { generator: engine.generator })
    const k = await classify('The app crashes on login with a technical error', ['billing question', 'technical problem', 'sales enquiry'], { generator: engine.generator })
    return { s, c, k }
  },
}
