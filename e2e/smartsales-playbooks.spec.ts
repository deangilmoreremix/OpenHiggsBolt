/**
 * SmartSales AI: the 56-scenario registry in a real browser, against the PRODUCTION build (`next build` + `next start`).
 *
 * Prerequisite:  SMARTSALES_E2E_HARNESS=1 npx next build   (enables only the test-only /demos/e2e-smartsales page)
 *   npx playwright test -c playwright.smartsales-prod.config.ts e2e/smartsales-playbooks.spec.ts
 *
 * What this is, honestly: SCRIPTED PRACTICE (Free Practice). Nothing here is model inference, nothing is mocked and no AI request is made.
 * The page's customer is the dialogue engine. The spec plays the same typed lines through the real page and through the engine in Node
 * and requires the customer's lines, the objective results and the scorecard shown on screen to equal the engine's, for one scenario of
 * each of the eight categories (some run on the existing engine with their own recipe, some on the gate dialogue added for the call
 * shapes the engine did not have). It does NOT prove anything about real OpenAI or on-device AI. It also asserts that no OpenAI, Beam or
 * Hugging Face request is made.
 */
import { test, expect } from '@playwright/test';
import { chromium, type Browser, type Page } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';
import { startProdStack, type ProdStack } from './helpers/prodStack';
import { MODEL } from '../src/lib/smartsales/__tests__/modelAnswers';
import { assessObjectives, buildPlaybookScenario, outcomeLabel, scenarioScorecard, startState, step, type Difficulty, type Scenario } from '../src/lib/smartsales/scenarios';

const CHROMIUM = '/opt/pw-browsers/chromium';
const SHELL_FALLBACK = '/opt/pw-browsers/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell';
const outDir = path.join(process.cwd(), 'test-results', 'smartsales-playbooks');
const evidence: Record<string, unknown> = {};
const money = (n: number) => `$${Math.round(n).toLocaleString('en-US')}`;

const OPEN = 'Hi, thanks for taking my call. I know you are busy, so I will be quick.';
const HEARD = 'I understand, that is fair. What is going on with your numbers right now, and how are you handling it today?';
const WHO = 'Who else is involved in the decision?';
const WHEN = 'When would you need this by?';
const VALUE = 'So you can win more customers, which means a measurable result and fewer unanswered calls.';
const PROOF = 'We can start with a small pilot and show you samples first, so you see the result before you commit.';
const CONFIRM = 'What would you need to feel comfortable before you decide?';
const ASK = 'Can we book twenty minutes on Thursday to walk through two examples?';
/** A good call for a scenario that runs on the existing engine: it names its own deal size, month to month terms and an invoice. */
const stageCall = (s: Scenario) => [OPEN, HEARD, WHO, WHEN, VALUE, PROOF, `The investment is ${money(s.deal.pricing.budgetMax ?? s.deal.pricing.minimum)}${s.deal.pricing.retainer ? ' a month' : ' for the pilot'}, month to month with an invoice each month.`, CONFIRM, ASK];

interface Pick { category: string; scenarioId: string; industry: string; difficulty: Difficulty; dealValue?: number; lines?: string[] }
const PICKS: Pick[] = [
  { category: 'prospecting', scenarioId: 'gatekeeper', industry: 'dentists', difficulty: 'medium' },
  { category: 'discovery', scenarioId: 'qualify-prospect', industry: 'accountants', difficulty: 'medium' },
  { category: 'presentations', scenarioId: 'demo-software', industry: 'marketing-agencies', difficulty: 'medium' },
  { category: 'objections', scenarioId: 'objection-competitor-cheaper', industry: 'roofing-companies', difficulty: 'medium' },
  { category: 'negotiation', scenarioId: 'negotiate-retainer', industry: 'fitness-centers', difficulty: 'medium', dealValue: 3000 },
  { category: 'closing', scenarioId: 'close-10000', industry: 'real-estate-agents', difficulty: 'hard', dealValue: 10000 },
  { category: 'follow-up', scenarioId: 'follow-up-proposal', industry: 'attorneys', difficulty: 'medium' },
  { category: 'account-growth', scenarioId: 'renewal-and-referrals', industry: 'hotels', difficulty: 'easy' },
  { category: 'smartvideo-playbook', scenarioId: 'sv-complete-package', industry: 'dentists', difficulty: 'medium', dealValue: 5000 },
  { category: 'smartvideo-playbook', scenarioId: 'sv-annual-contract', industry: 'hotels', difficulty: 'hard', dealValue: 36000 },
];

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

async function open(viewport = { width: 1280, height: 900 }): Promise<Page> {
  const ctx = await browser.newContext({ viewport });
  const page = await ctx.newPage();
  page.on('request', (r) => requests.push(r.url()));
  page.on('pageerror', (e) => console.log('[pageerror]', e.message));
  await page.goto(`${stack.origin}/demos/e2e-smartsales`, { waitUntil: 'domcontentloaded' });
  await page.getByRole('tab', { name: 'Free Practice' }).click();
  await page.locator('#fp-scenario').waitFor({ timeout: 30_000 });
  return page;
}

async function choose(page: Page, p: Pick) {
  await page.locator('#fp-scenario').selectOption(p.scenarioId);
  await page.locator('#fp-industry').selectOption(p.industry);
  await page.locator(`input[name="fp-difficulty"][value="${p.difficulty}"]`).check({ force: true });
  if (p.dealValue) await page.getByTestId('scenario-info').locator(`input[name="fp-deal"][value="${p.dealValue}"]`).check({ force: true });
  const aloud = page.getByLabel('Customer speaks aloud');
  if (await aloud.isChecked()) await aloud.uncheck();
}

interface Played { customerLines: string[]; branches: string[]; outcome: string; objectivesMet: boolean[]; scorecard: Array<number | null>; hangUpAt: number | null }

/** Plays `lines` through the real page and through the engine, requiring them to agree, then reads the debrief. */
async function play(page: Page, p: Pick, lines: string[], shot?: string): Promise<Played> {
  const s = buildPlaybookScenario({ scenarioId: p.scenarioId, industryId: p.industry, difficulty: p.difficulty, dealValue: p.dealValue });
  await choose(page, p);
  await page.getByRole('button', { name: 'Start call' }).click();

  // Before the call: the scenario, its own three objectives and the stage are visible, and nothing hidden is.
  const brief = page.locator('details', { hasText: 'Your brief' });
  await brief.locator('summary').click();
  const briefText = (await brief.innerText()).replace(/\s+/g, ' ');
  expect(await brief.getByTestId('playbook-brief').innerText()).toContain(s.playbook!.name);
  const listed = await brief.getByTestId('objectives').getByRole('listitem').allInnerTexts();
  expect(listed).toHaveLength(3);
  s.objectives.forEach((o, i) => expect(listed[i]).toContain(o.label));
  expect(briefText).toMatch(/Simulated training material/);
  for (const secret of [s.hidden.realReason, s.hidden.budgetText, s.hidden.whatGetsYes]) expect(briefText).not.toContain(secret);
  const opening = (await page.getByRole('log').innerText()).replace(/\s+/g, ' ');
  expect(opening).toContain(s.openingLine.replace(/\s+/g, ' ').slice(0, 40));
  if (shot) await page.screenshot({ path: path.join(outDir, `${shot}-brief.png`) });

  let st = startState(s);
  const customerLines: string[] = [], branches: string[] = [];
  let hangUpAt: number | null = null;
  for (let i = 0; i < lines.length; i++) {
    const res = step(s, st, lines[i]); st = res.state;
    customerLines.push(res.customerLine); branches.push(res.branch);
    await page.getByLabel('Your reply').fill(lines[i]);
    await page.getByRole('button', { name: 'Send reply' }).click();
    await expect(page.getByRole('log')).toContainText(res.customerLine.replace(/\s+/g, ' ').slice(0, 60), { timeout: 10_000 });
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
  expect(marks.map((m) => !/not achieved/.test(m))).toEqual(expectedObjectives.map((o) => o.met));
  const card = scenarioScorecard(s, st);
  const shown = await debrief.locator('h3:has-text("Scorecard") + ul > li').allInnerTexts();
  expect(shown).toHaveLength(card.length);
  card.forEach((it, i) => expect(shown[i]).toContain(it.score == null ? 'n/a' : `${Math.round(it.score)}/100`));
  await expect(debrief).toContainText('Simulated training material');
  const label = outcomeLabel(s, st.outcome);
  await expect(page.getByText(label, { exact: true }).first()).toBeVisible();
  if (shot) { await debrief.scrollIntoViewIfNeeded(); await page.screenshot({ path: path.join(outDir, `${shot}-debrief.png`), fullPage: true }); }
  const out: Played = { customerLines, branches, outcome: label, objectivesMet: expectedObjectives.map((o) => o.met), scorecard: card.map((c) => c.score), hangUpAt };
  await page.getByRole('button', { name: 'Choose another scenario' }).click();
  await page.locator('#fp-scenario').waitFor();
  return out;
}

const goodLines = (p: Pick): string[] => MODEL[p.scenarioId] ?? stageCall(buildPlaybookScenario({ scenarioId: p.scenarioId, industryId: p.industry, difficulty: p.difficulty, dealValue: p.dealValue }));

test.describe.configure({ mode: 'serial' });

test.describe('SmartSales AI: the 56 sales scenarios in the production build (scripted practice)', () => {
  test('the picker lists all 56 in eight stages plus the SmartVideo Sales Playbook, with the original industry practice still the default', async () => {
    const page = await open();
    const groups = await page.locator('#fp-scenario optgroup').evaluateAll((els) => els.map((g) => ({ label: g.getAttribute('label'), n: g.querySelectorAll('option').length })));
    expect(groups.map((g) => g.label)).toEqual(['Prospecting (5)', 'Discovery (5)', 'Sales presentations (5)', 'Objection handling (12)', 'Negotiation (5)', 'Closing (5)', 'Follow-up (3)', 'Account growth (2)', 'SmartVideo Sales Playbook (14)']);
    expect(groups.reduce((n, g) => n + g.n, 0)).toBe(56);
    expect(await page.locator('#fp-scenario').inputValue()).toBe('');
    await expect(page.locator('#fp-objection')).toBeVisible();
    await page.locator('#fp-scenario').selectOption('gatekeeper');
    await expect(page.getByTestId('scenario-info')).toContainText('Your objective:');
    await expect(page.locator('#fp-objection')).toBeHidden();
    await page.screenshot({ path: path.join(outDir, 'picker.png') });
    evidence.picker = groups;
    await page.context().close();
  });

  for (const p of PICKS) {
    test(`${p.category}: ${p.scenarioId} on a ${p.difficulty} ${p.industry} customer: the page matches the engine and the debrief judges the scenario's own objectives`, async () => {
      test.setTimeout(240_000);
      const page = await open();
      const res = await play(page, p, goodLines(p), p.category);
      // A good call on a gate scenario earns everything; on the stage scenarios the engine decides, and the page agrees with it.
      if (MODEL[p.scenarioId]) { expect(res.objectivesMet).toEqual([true, true, true]); expect(res.outcome).toBe('Objective achieved'); }
      (evidence.categories as Record<string, unknown>) ??= {};
      (evidence.categories as Record<string, unknown>)[p.category] = { scenario: p.scenarioId, industry: p.industry, difficulty: p.difficulty, dealValue: p.dealValue ?? null, outcome: res.outcome, objectivesMet: res.objectivesMet, customerLines: res.customerLines.length, hangUpAt: res.hangUpAt };
      await page.context().close();
    });
  }

  test('the customer does not agree just because the seller asks: a bare ask wins none of them', async () => {
    test.setTimeout(240_000);
    const page = await open();
    const refusals: Record<string, string> = {};
    for (const p of [PICKS[0], PICKS[3], PICKS[7]]) {
      const r = await play(page, p, ['Please just say yes and sign today.', 'Come on, do we have a deal?', 'I need an answer now. Will you buy?']);
      expect(r.objectivesMet).toEqual([false, false, false]);
      expect(r.outcome).not.toBe('Objective achieved');
      refusals[p.scenarioId] = r.outcome;
    }
    evidence.bareAsk = refusals;
    await page.context().close();
  });

  test('the deal size chosen changes what the customer will pay: $1,000 and $25,000 get different reactions to the same price', async () => {
    test.setTimeout(240_000);
    const page = await open();
    const lines = [OPEN, HEARD, WHO, VALUE, PROOF, 'The investment is $9,000 for the pilot.'];
    const small = await play(page, { category: 'closing', scenarioId: 'close-1000', industry: 'dentists', difficulty: 'medium', dealValue: 1000 }, lines);
    const big = await play(page, { category: 'closing', scenarioId: 'close-25000', industry: 'dentists', difficulty: 'medium', dealValue: 25000 }, lines);
    expect(small.branches.at(-1)).not.toBe(big.branches.at(-1));
    expect(small.customerLines.at(-1)).not.toBe(big.customerLines.at(-1));
    evidence.dealSize = { price: '$9,000', at1000: small.branches.at(-1), at25000: big.branches.at(-1) };
    await page.context().close();
  });

  test('the Library lists the 56 scenarios and hands one to Free Practice, already chosen with its business, difficulty and deal size', async () => {
    const page = await open();
    await page.getByRole('tab', { name: 'Library' }).click();
    await page.getByRole('tab', { name: 'Sales scenarios (56)' }).click();
    await expect(page.locator('[data-scenario-card]')).toHaveCount(56);
    await expect(page.locator('[data-scenario-category]')).toHaveCount(9);
    await page.screenshot({ path: path.join(outDir, 'library.png') });
    await page.getByLabel('Search scenarios').fill('25,000');
    const card = page.locator('[data-scenario-id="close-25000"]');
    await page.getByLabel("The customer's business").selectOption('restaurants');
    await page.getByLabel('Difficulty').selectOption('hard');
    await card.getByRole('button', { name: 'Practise this' }).click();
    await page.locator('#fp-scenario').waitFor();
    expect(await page.locator('#fp-scenario').inputValue()).toBe('close-25000');
    expect(await page.locator('#fp-industry').inputValue()).toBe('restaurants');
    await expect(page.locator('input[name="fp-difficulty"][value="hard"]')).toBeChecked();
    await expect(page.getByTestId('scenario-info').locator('input[name="fp-deal"][value="25000"]')).toBeChecked();
    evidence.libraryHandoff = { scenario: 'close-25000', industry: 'restaurants', difficulty: 'hard', dealValue: 25000 };
    await page.context().close();
  });

  test('on a phone the picker, the deal size and the call fit without sideways scrolling', async () => {
    const page = await open({ width: 390, height: 844 });
    await page.locator('#fp-scenario').selectOption('close-5000');
    await expect(page.getByTestId('scenario-info')).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    await page.screenshot({ path: path.join(outDir, 'mobile-picker.png'), fullPage: true });
    await page.getByRole('button', { name: 'Start call' }).click();
    const overflow2 = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow2).toBeLessThanOrEqual(0);
    await page.screenshot({ path: path.join(outDir, 'mobile-call.png'), fullPage: true });
    evidence.mobile = { pickerOverflow: overflow, callOverflow: overflow2 };
    await page.context().close();
  });

  test('none of this made an OpenAI, Beam or Hugging Face request', () => {
    const bad = requests.filter((u) => /openai|beam\.cloud|huggingface|api\.anthropic|decroche|smartsales\/(session|key)/i.test(u));
    evidence.paidOrExternalRequests = bad;
    expect(bad).toEqual([]);
  });
});
