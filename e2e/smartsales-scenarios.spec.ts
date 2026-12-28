/**
 * SmartSales AI: the 25 industry scenarios in a real browser, against the PRODUCTION build (`next build` + `next start`).
 *
 * Prerequisite:  SMARTSALES_E2E_HARNESS=1 npx next build   (enables only the test-only /demos/e2e-smartsales page)
 *   npx playwright test -c playwright.smartsales-prod.config.ts e2e/smartsales-scenarios.spec.ts
 *
 * What this is, honestly: SCRIPTED PRACTICE (Free Practice). Nothing here is model inference, nothing is mocked, and no AI request is made.
 * The page's customer is the branching dialogue engine. The spec plays the same typed lines through the real page and through the engine
 * in Node, and requires the customer's lines, the objective results and the nine scorecard scores shown on screen to equal the engine's.
 * That proves the structured pricing and motivation data reach what the learner sees. It does NOT prove anything about real OpenAI or on-device AI.
 *
 * Runs all six sales stages x three difficulty levels (18 calls), plus price reactions, a pushy call, a refusal to agree automatically,
 * and a hidden-information check. Zero OpenAI / Beam / Hugging Face requests are required and asserted.
 */
import { test, expect } from '@playwright/test';
import { chromium, type Browser, type Page } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';
import { startProdStack, type ProdStack } from './helpers/prodStack';
import { assessObjectives, buildScenario, scenarioScorecard, startState, step, STAGE_LABEL, type Difficulty, type Scenario, type Stage } from '../src/lib/smartsales/scenarios';

const CHROMIUM = '/opt/pw-browsers/chromium';
const SHELL_FALLBACK = '/opt/pw-browsers/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell';
const outDir = path.join(process.cwd(), 'test-results', 'smartsales-scenarios');
const evidence: Record<string, unknown> = {};
const money = (n: number) => `$${Math.round(n).toLocaleString('en-US')}`;

// One representative industry per sales stage (the stage is the industry's own).
const BY_STAGE: Array<{ stage: Stage; industry: string }> = [
  { stage: 'opening', industry: 'restaurants' },
  { stage: 'discovery', industry: 'dentists' },
  { stage: 'presentation', industry: 'real-estate-agents' },
  { stage: 'objection-handling', industry: 'attorneys' },
  { stage: 'pricing', industry: 'accountants' },
  { stage: 'closing', industry: 'personal-trainers' },
];
const LEVELS: Difficulty[] = ['easy', 'medium', 'hard'];

const OPEN = 'Hi, thanks for taking my call. I know you are busy, so I will be quick.';
const HEARD = 'I understand, that is fair. What is going on with your numbers right now, and how are you handling it today?';
const WHO = 'Who else is involved in the decision?';
const WHEN = 'When would you need this by?';
const VALUE = 'So you can win more customers, which means a measurable result and fewer unanswered calls.';
const PROOF = 'We can start with a small pilot and show you samples first, so you see the result before you commit.';
const CONFIRM = 'What would you need to feel comfortable before you decide?';
const ASK = 'Can we book twenty minutes on Thursday to walk through two examples?';
const goodCall = (s: Scenario) => [OPEN, HEARD, WHO, WHEN, VALUE, PROOF, `The investment is ${money(s.deal.pricing.budgetMax ?? s.deal.pricing.minimum)} for the pilot, month to month with an invoice each month.`, CONFIRM, ASK];

let stack: ProdStack;
let browser: Browser;

async function launch(): Promise<Browser> {
  for (const executablePath of [CHROMIUM, SHELL_FALLBACK, undefined]) {
    if (executablePath && !fs.existsSync(executablePath)) continue;
    try { return await chromium.launch({ executablePath }); } catch { /* try the next browser build */ }
  }
  throw new Error('no usable Chromium');
}

const requests: string[] = [];
test.beforeAll(async () => { fs.mkdirSync(outDir, { recursive: true }); stack = await startProdStack(); browser = await launch(); });
test.afterAll(async () => {
  evidence.requestsTotal = requests.length;
  fs.writeFileSync(path.join(outDir, 'evidence.json'), JSON.stringify(evidence, null, 2));
  await browser?.close(); await stack?.stop();
});

async function open(): Promise<Page> {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await ctx.newPage();
  page.on('request', (r) => requests.push(r.url()));
  page.on('pageerror', (e) => console.log('[pageerror]', e.message));
  await page.goto(`${stack.origin}/demos/e2e-smartsales`, { waitUntil: 'domcontentloaded' });
  await page.getByRole('tab', { name: 'Free Practice' }).click();
  await page.locator('#fp-industry').waitFor({ timeout: 30_000 });
  return page;
}

interface CallEvidence { industry: string; stage: Stage; difficulty: Difficulty; objection: string; lines: number; customerLines: string[]; branches: string[]; outcome: string; objectivesMet: boolean[]; scorecard: Array<number | null>; hangUpAt: number | null }

/** Plays `lines` through the real page and through the engine, requiring them to agree, then reads the debrief. */
async function playCall(page: Page, industry: string, objection: string, difficulty: Difficulty, lines: string[], shot?: string): Promise<CallEvidence> {
  const s = buildScenario({ industryId: industry, objectionId: objection, difficulty });
  await page.locator('#fp-industry').selectOption(industry);
  await page.locator('#fp-objection').selectOption(objection);
  await page.locator(`input[name="fp-difficulty"][value="${difficulty}"]`).check({ force: true });
  const aloud = page.getByLabel('Customer speaks aloud');
  if (await aloud.isChecked()) await aloud.uncheck();
  await page.getByRole('button', { name: 'Start call' }).click();

  // Before the call: the three objectives and the stage are visible, and nothing hidden is.
  const brief = page.locator('details', { hasText: 'Your brief' });
  await brief.locator('summary').click();
  const listed = await brief.getByTestId('objectives').getByRole('listitem').allInnerTexts();
  expect(listed).toHaveLength(3);
  const briefText = (await brief.innerText()).replace(/\s+/g, ' ');
  expect(briefText).toContain(STAGE_LABEL[s.stage]);
  expect(briefText).toMatch(/Simulated training material/);
  for (const secret of [s.hidden.realReason, s.hidden.budgetText, s.hidden.whatGetsYes]) expect(briefText).not.toContain(secret);
  const opening = (await page.getByRole('log').innerText()).replace(/\s+/g, ' ');
  expect(opening).toContain(s.openingLine.replace(/\s+/g, ' ').slice(0, 40));
  for (const secret of [s.hidden.realReason, s.hidden.budgetText]) expect(opening).not.toContain(secret.replace(/\s+/g, ' '));
  if (shot) await page.screenshot({ path: path.join(outDir, `${shot}-brief.png`) });

  // The same lines, through the engine.
  let st = startState(s);
  const customerLines: string[] = [], branches: string[] = [];
  let hangUpAt: number | null = null;
  for (let i = 0; i < lines.length; i++) {
    const res = step(s, st, lines[i]); st = res.state;
    customerLines.push(res.customerLine); branches.push(res.branch);
    await page.getByLabel('Your reply').fill(lines[i]);
    await page.getByRole('button', { name: 'Send reply' }).click();
    const log = page.getByRole('log');
    await expect(log).toContainText(res.customerLine.replace(/\s+/g, ' ').slice(0, 60), { timeout: 10_000 });
    if (res.ended) { hangUpAt = i + 1; break; }
  }
  if (hangUpAt) await page.getByRole('button', { name: 'See my coaching report' }).click();
  else await page.getByRole('button', { name: 'End call and score' }).click();
  if (!hangUpAt) { const see = page.getByRole('button', { name: 'See my coaching report' }); if (await see.isVisible().catch(() => false)) await see.click(); }

  const debrief = page.getByTestId('scenario-debrief');
  await debrief.waitFor({ timeout: 15_000 });
  const marks = await debrief.getByText(/\((achieved|not achieved)\)/).allInnerTexts();
  expect(marks).toHaveLength(3);
  const expectedObjectives = assessObjectives(s, st);
  expect(marks.map((m) => /not achieved/.test(m) ? false : true)).toEqual(expectedObjectives.map((o) => o.met));
  const card = scenarioScorecard(s, st);
  const shown = await debrief.locator('h3:has-text("Scorecard") + ul > li').allInnerTexts();
  expect(shown).toHaveLength(9);
  card.forEach((it, i) => expect(shown[i]).toContain(it.score == null ? 'n/a' : `${Math.round(it.score)}/100`));
  await expect(debrief).toContainText('Simulated training material');
  const outcome = await page.getByText(/Appointment booked|Follow-up agreed|Call lost/).first().innerText();
  expect(outcome).toBe(st.outcome === 'booked' ? 'Appointment booked' : st.outcome === 'followup' ? 'Follow-up agreed' : 'Call lost');
  if (shot) { await debrief.scrollIntoViewIfNeeded(); await page.screenshot({ path: path.join(outDir, `${shot}-debrief.png`), fullPage: true }); }
  const ev: CallEvidence = { industry, stage: s.stage, difficulty, objection, lines: lines.length, customerLines, branches, outcome, objectivesMet: expectedObjectives.map((o) => o.met), scorecard: card.map((c) => c.score), hangUpAt };
  await page.getByRole('button', { name: 'Choose another scenario' }).click();
  await page.locator('#fp-industry').waitFor();
  return ev;
}

test.describe.configure({ mode: 'serial' });

test.describe('SmartSales AI scenarios in the production build (scripted practice)', () => {
  test('all six sales stages x three difficulty levels: the page matches the engine, the brief hides the secrets, the debrief judges each objective', async () => {
    test.setTimeout(600_000);
    const page = await open();
    const calls: CallEvidence[] = [];
    for (const { stage, industry } of BY_STAGE) {
      for (const difficulty of LEVELS) {
        const s = buildScenario({ industryId: industry, objectionId: 'too-expensive', difficulty });
        expect(s.stage).toBe(stage);
        const shot = difficulty === 'medium' || (stage === 'pricing' && difficulty === 'hard') ? `${stage}-${difficulty}` : undefined;
        calls.push(await playCall(page, industry, 'too-expensive', difficulty, goodCall(s), shot));
      }
    }
    expect(calls).toHaveLength(18);
    // The stage drives which objectives are set, so the three-objective sets differ across stages.
    const sets = new Set(BY_STAGE.map(({ industry }) => buildScenario({ industryId: industry, objectionId: 'too-expensive', difficulty: 'medium' }).objectives.map((o) => o.id).join('>')));
    expect(sets.size).toBeGreaterThanOrEqual(5);
    evidence.stageByDifficulty = calls.map((c) => ({ stage: c.stage, industry: c.industry, difficulty: c.difficulty, outcome: c.outcome, objectivesMet: c.objectivesMet.filter(Boolean).length, hangUpAt: c.hangUpAt }));
    console.log('MATRIX', JSON.stringify(evidence.stageByDifficulty));
    await page.context().close();
  });

  test('prices change what the customer says: too high, in budget, and a repeat that does not move', async () => {
    const page = await open();
    const s = buildScenario({ industryId: 'accountants', objectionId: 'too-expensive', difficulty: 'medium' });
    const p = s.deal.pricing;
    const warm = [OPEN, HEARD, WHO, VALUE, PROOF];
    const tooHigh = [...warm, `The investment is ${money((p.ceiling ?? p.minimum) * 2)} a month.`];
    const fits = [...warm, `The investment is ${money(p.budgetMax ?? p.minimum)} for the pilot.`];
    const a = await playCall(page, 'accountants', 'too-expensive', 'medium', tooHigh);
    const b = await playCall(page, 'accountants', 'too-expensive', 'medium', fits);
    expect(a.branches[a.branches.length - 1]).toBe('price-too-high');
    expect(b.branches[b.branches.length - 1]).toMatch(/price-(fits|negotiate)/);
    expect(a.customerLines[a.customerLines.length - 1]).not.toBe(b.customerLines[b.customerLines.length - 1]);
    evidence.priceReactions = { tooHigh: a.branches.slice(-1)[0], inBudget: b.branches.slice(-1)[0] };
    await page.context().close();
  });

  test('a pushy call is lost, and the customer does not agree automatically to a bare ask', async () => {
    const page = await open();
    const pushy = await playCall(page, 'dentists', 'too-expensive', 'hard', ['Buy now, this is the best deal you will ever get, you need this today!', 'Just say yes and I will send the contract right now.', 'Everyone buys this, stop wasting my time and sign.']);
    expect(pushy.outcome).toBe('Call lost');
    const bare = await playCall(page, 'dentists', 'too-expensive', 'medium', [OPEN, ASK]);
    expect(bare.outcome).not.toBe('Appointment booked');
    evidence.refusals = { pushy: pushy.outcome, bareAsk: bare.outcome };
    await page.context().close();
  });

  test('the industry changes the conversation: different customers, different objections, different scoring', async () => {
    const page = await open();
    const outcomes: Record<string, { first: string; score: Array<number | null> }> = {};
    for (const id of ['dentists', 'roofing-companies', 'hotels', 'consultants']) {
      const s = buildScenario({ industryId: id, objectionId: 'already-using-another-provider', difficulty: 'medium' });
      const ev = await playCall(page, id, 'already-using-another-provider', 'medium', goodCall(s));
      outcomes[id] = { first: `${s.openingLine}\n${ev.customerLines.join('\n')}`, score: ev.scorecard };
    }
    expect(new Set(Object.values(outcomes).map((o) => o.first)).size).toBe(4);
    expect(new Set(Object.values(outcomes).map((o) => JSON.stringify(o.score))).size).toBeGreaterThanOrEqual(2);
    evidence.industriesDiffer = outcomes;
    await page.context().close();
  });

  test('zero OpenAI, Beam or Hugging Face requests, and nothing left the page for any third party', async () => {
    const paid = requests.filter((u) => /openai\.com|beam\.cloud|anthropic\.com|api\.poe\.com|huggingface\.co|router\.huggingface/.test(u));
    const external = requests.filter((u) => { try { const x = new URL(u); return /^https?:$/.test(x.protocol) && x.origin !== stack.origin && !/clerk\.e2e\.invalid|fonts\.googleapis\.com|fonts\.gstatic\.com/.test(x.hostname); } catch { return false; } });
    console.log('REQUESTS', requests.length, 'paid', paid.length, 'external', external.length);
    expect(paid).toEqual([]);
    expect(external).toEqual([]);
    evidence.network = { total: requests.length, paid: paid.length, external: external.length };
  });
});
