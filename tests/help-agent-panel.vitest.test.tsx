// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup, within } from '@testing-library/react';
import HelpAgent, { citedSources, linkCitations, STUDIO_SUGGESTIONS } from '@/components/help/HelpAgent';
import { STUDIO_GUIDE_IDS } from '@/data/academyStudioGuides';

const enc = new TextEncoder();
function sseResponse(events: [string, unknown][]) {
  const body = new ReadableStream({
    start(c) { for (const [e, d] of events) c.enqueue(enc.encode(`event: ${e}\ndata: ${JSON.stringify(d)}\n\n`)); c.close(); },
  });
  return new Response(body, { status: 200, headers: { 'content-type': 'text/event-stream' } });
}
const sources = [
  { id: 'S1', title: 'Reseller Setup Walkthrough 8.3 — Create the webhook', url: '/academy/reseller/launch?lesson=8.3', kind: 'reseller' },
  { id: 'S2', title: 'Blogger CMS — launch workshop', url: '/academy/reseller/apps/blogger-cms', kind: 'app' },
];

let fetchMock: ReturnType<typeof vi.fn>;
beforeEach(() => { sessionStorage.clear(); fetchMock = vi.fn(); vi.stubGlobal('fetch', fetchMock); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe('suggested questions', () => {
  it('every studio has its own three suggestions', () => {
    for (const id of STUDIO_GUIDE_IDS) expect(STUDIO_SUGGESTIONS[id]?.length, id).toBe(3);
  });
});

describe('citation helpers', () => {
  it('turns [S1] into numbered links and lists cited sources once', () => {
    expect(linkCitations('Do this [S1] and that [S2][S1].', sources)).toBe('Do this [1](/academy/reseller/launch?lesson=8.3) and that [2](/academy/reseller/apps/blogger-cms) [1](/academy/reseller/launch?lesson=8.3).');
    expect(linkCitations('Unknown [S9]', sources)).toBe('Unknown');
    expect(citedSources('a [S2] b [S2] c [S1]', sources).map((s) => s.id)).toEqual(['S2', 'S1']);
  });
});

describe('HelpAgent popup', () => {
  it('renders nothing when signed out / unavailable', async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ available: false, hasKey: false }), { status: 401 }));
    const { container } = render(<HelpAgent />);
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(container.textContent).toBe('');
  });

  it('does NOT mention the key until the customer tries to ask; then shows the add-key message with a link to the modal', async () => {
    fetchMock.mockImplementation(async (_u: string, init?: RequestInit) =>
      !init || init.method !== 'POST' ? new Response(JSON.stringify({ available: true, hasKey: false }), { status: 200 }) : new Response('{"error":"OPENAI_KEY_REQUIRED"}', { status: 409 }));
    const onKey = vi.fn();
    render(<HelpAgent onRequestApiKey={onKey} />);
    fireEvent.click(await screen.findByRole('button', { name: /Ask GO AI/ }));
    // before any question: normal suggestions, no key prompt, Send works
    expect(screen.queryByTestId('help-needs-key')).toBeNull();
    expect(screen.getByRole('button', { name: /What can I do in this studio/ })).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Your question'), { target: { value: 'How do I generate an image?' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    expect((await screen.findByTestId('help-needs-key')).textContent).toMatch(/Add your OpenAI key/);
    expect(screen.getByText('How do I generate an image?')).toBeTruthy(); // the question is kept
    fireEvent.click(screen.getByRole('button', { name: 'Open API keys' }));
    expect(onKey).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });
  it('without a modal (academy pages) the add-key message links to the studio', async () => {
    fetchMock.mockImplementation(async (_u: string, init?: RequestInit) =>
      !init || init.method !== 'POST' ? new Response(JSON.stringify({ available: true, hasKey: false }), { status: 200 }) : new Response('{}', { status: 409 }));
    render(<HelpAgent />);
    fireEvent.click(await screen.findByRole('button', { name: /Ask GO AI/ }));
    fireEvent.click(screen.getByRole('button', { name: /What can I do in this studio/ }));
    expect((await screen.findByRole('link', { name: /add your key/ })).getAttribute('href')).toBe('/studio');
  });
  it('a rejected key (error event) shows the update-your-key message', async () => {
    fetchMock.mockImplementation(async (_u: string, init?: RequestInit) =>
      !init || init.method !== 'POST' ? new Response(JSON.stringify({ available: true, hasKey: true }), { status: 200 }) : sseResponse([['sources', sources], ['error', { code: 'OPENAI_KEY_INVALID', message: 'x' }]]));
    render(<HelpAgent onRequestApiKey={() => {}} />);
    fireEvent.click(await screen.findByRole('button', { name: /Ask GO AI/ }));
    fireEvent.click(screen.getByRole('button', { name: /What can I do in this studio/ }));
    expect((await screen.findByTestId('help-needs-key')).textContent).toMatch(/rejected/);
  });
  it('opens, asks, streams an answer with source links, and sends studio context', async () => {
    fetchMock.mockImplementation(async (_u: string, init?: RequestInit) => {
      if (!init || init.method !== 'POST') return new Response(JSON.stringify({ available: true }), { status: 200 });
      return sseResponse([['sources', sources], ['delta', { text: 'Register the endpoint ' }], ['delta', { text: 'in Stripe [S1].' }], ['done', { grounded: true }]]);
    });
    render(<HelpAgent studioId="apps" studioLabel="the Reseller Setup Walkthrough" />);
    fireEvent.click(await screen.findByRole('button', { name: /Ask GO AI/ }));
    expect(screen.getByRole('dialog')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Your question'), { target: { value: 'How do I set up the webhook?' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    await screen.findByText(/Register the endpoint in Stripe/);
    const inline = screen.getAllByRole('link').find((a) => a.getAttribute('href') === '/academy/reseller/launch?lesson=8.3');
    expect(inline).toBeTruthy();
    expect(screen.getByText('Sources')).toBeTruthy();
    expect(screen.getByRole('link', { name: /8\.3 — Create the webhook/ }).getAttribute('href')).toBe('/academy/reseller/launch?lesson=8.3');
    const post = fetchMock.mock.calls.find((c) => (c[1] as RequestInit | undefined)?.method === 'POST')!;
    const sent = JSON.parse((post[1] as RequestInit).body as string);
    expect(sent.studioId).toBe('apps');
    expect(sent.messages.at(-1)).toEqual({ role: 'user', content: 'How do I set up the webhook?' });
  });

  it('shows friendly errors (429) and closes with Escape', async () => {
    fetchMock.mockImplementation(async (_u: string, init?: RequestInit) =>
      !init || init.method !== 'POST' ? new Response(JSON.stringify({ available: true }), { status: 200 }) : new Response('{}', { status: 429 }));
    render(<HelpAgent />);
    fireEvent.click(await screen.findByRole('button', { name: /Ask GO AI/ }));
    fireEvent.click(screen.getByRole('button', { name: /What can I do in this studio/ }));
    expect((await screen.findByRole('alert')).textContent).toMatch(/wait a moment/);
    fireEvent.keyDown(window, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });
});

describe('Ask GO AI shows the studio how-to video', () => {
  it('shows the deep dive for the studio the visitor is on, and none off a studio', async () => {
    fetchMock.mockImplementation(async () => new Response(JSON.stringify({ available: true, hasKey: true }), { status: 200 }));
    const { unmount } = render(<HelpAgent studioId="cinema" studioLabel="Cinema Studio" />);
    fireEvent.click(await screen.findByRole('button', { name: /Ask GO AI/ }));
    expect(screen.getByTestId('help-howto-video').textContent).toMatch(/Watch how to use Cinema Studio/);
    unmount();
    render(<HelpAgent />);
    fireEvent.click(await screen.findByRole('button', { name: /Ask GO AI/ }));
    expect(screen.queryByTestId('help-howto-video')).toBeNull();
  });

  it('offers that studio\'s quick demo, and each studio gets only its own videos', async () => {
    fetchMock.mockImplementation(async () => new Response(JSON.stringify({ available: true, hasKey: true }), { status: 200 }));
    const { unmount } = render(<HelpAgent studioId="cinema" studioLabel="Cinema Studio" />);
    fireEvent.click(await screen.findByRole('button', { name: /Ask GO AI/ }));
    fireEvent.click(screen.getByRole('button', { name: /Quick demo/ }));
    expect(screen.getByRole('button', { name: 'Play the Cinema Studio demo video' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Image Studio/ })).toBeNull();
    unmount();
    render(<HelpAgent studioId="photo-studio" studioLabel="Photo Studio" />);
    fireEvent.click(await screen.findByRole('button', { name: /Ask GO AI/ }));
    expect(screen.queryByRole('button', { name: /Quick demo/ })).toBeNull(); // no demo for this studio, full how-to only
    expect(screen.getByRole('button', { name: 'Play the Photo Studio how-to video' })).toBeTruthy();
  });

  it('lists related videos in the studios that host Recipes, Video Pages, Social Publishing and Caption Studio', async () => {
    fetchMock.mockImplementation(async () => new Response(JSON.stringify({ available: true, hasKey: true }), { status: 200 }));
    const { unmount } = render(<HelpAgent studioId="image" studioLabel="Image Studio" />);
    fireEvent.click(await screen.findByRole('button', { name: /Ask GO AI/ }));
    const row = within(screen.getByTestId('help-related-videos'));
    for (const n of ['Recipes', 'Video Pages', 'Social Publishing']) expect(row.getByRole('button', { name: `Watch the ${n} how-to video` })).toBeTruthy();
    fireEvent.click(row.getByRole('button', { name: 'Watch the Social Publishing how-to video' }));
    expect(screen.getByTestId('help-howto-video').textContent).toMatch(/Watch how to use Social Publishing/);
    expect(document.querySelector('video[aria-label="Social Publishing how-to video"]')).toBeTruthy();
    unmount();
    render(<HelpAgent studioId="cinema" studioLabel="Cinema Studio" />);
    fireEvent.click(await screen.findByRole('button', { name: /Ask GO AI/ }));
    expect(screen.queryByTestId('help-related-videos')).toBeNull(); // only the hosting studios get the row
  });
});

describe('studio guide (the Ask SmartVideo layout)', () => {
  it('shows what the Academy teaches for the studio: workflows, lessons, courses and example videos', async () => {
    fetchMock.mockImplementation(async () => new Response(JSON.stringify({ available: true, hasKey: false }), { status: 200 }));
    render(<HelpAgent studioId="audio" studioLabel="Audio Studio" />);
    fireEvent.click(await screen.findByRole('button', { name: /Ask GO AI/ }));
    const academy = await screen.findByTestId('help-academy');
    expect(academy.textContent).toMatch(/Create with Audio Studio/);
    expect(within(academy).getByRole('link', { name: /Academy guide/ }).getAttribute('href')).toMatch(/^\/academy\?view=studio-reference&studio=audio/);
    // example workflows are collapsed dropdowns with numbered steps
    const workflows = academy.querySelectorAll('[data-testid="help-academy-workflows"] details');
    expect(workflows.length).toBeGreaterThanOrEqual(3);
    expect((workflows[0] as HTMLDetailsElement).open).toBe(false);
    expect(workflows[0].querySelectorAll('li').length).toBeGreaterThan(2);
    // lessons link into the Academy, each with the reason to take it
    const lessons = academy.querySelectorAll('[data-testid="help-academy-lessons"] a');
    expect(lessons.length).toBeGreaterThanOrEqual(2);
    expect(lessons[0].getAttribute('href')).toMatch(/^\/academy\?track=/);
    expect(academy.querySelectorAll('[data-testid="help-academy-courses"] a').length).toBeGreaterThan(0);
    const videos = academy.querySelectorAll('[data-testid="help-academy-videos"] video');
    expect(videos.length).toBeGreaterThan(0);
    expect(videos[0].getAttribute('src')).toMatch(/^\/academy\/.+\.mp4$/);
  });

  it('switches the Academy content with the studio', async () => {
    fetchMock.mockImplementation(async () => new Response(JSON.stringify({ available: true, hasKey: false }), { status: 200 }));
    const { unmount } = render(<HelpAgent studioId="image" studioLabel="Image Studio" />);
    fireEvent.click(await screen.findByRole('button', { name: /Ask GO AI/ }));
    expect((await screen.findByTestId('help-academy')).textContent).toMatch(/Create with Image Studio/);
    unmount();
    render(<HelpAgent studioId="cinema" studioLabel="Cinema Studio" />);
    fireEvent.click(await screen.findByRole('button', { name: /Ask GO AI/ }));
    const second = await screen.findByTestId('help-academy');
    expect(second.textContent).toMatch(/Create with Cinema Studio/);
    expect(second.textContent).not.toMatch(/Create with Image Studio/);
  });

  const noKey = () => fetchMock.mockImplementation(async (_u: string, init?: RequestInit) =>
    !init || init.method !== 'POST' ? new Response(JSON.stringify({ available: true, hasKey: false }), { status: 200 }) : new Response('{}', { status: 409 }));

  it('shows the studio guide straight away: a header with the feature count, the full guide link and a card per feature, with no AI call', async () => {
    fetchMock.mockImplementation(async () => new Response(JSON.stringify({ available: true, hasKey: false }), { status: 200 }));
    render(<HelpAgent studioId="smartdownloader" studioLabel="SmartDownloader" />);
    fireEvent.click(await screen.findByRole('button', { name: /Ask GO AI/ }));
    const guide = await screen.findByTestId('help-studio-steps');
    expect(guide.textContent).toMatch(/guide · \d+ features/);
    expect(within(guide).getByRole('link', { name: /Full guide/ }).getAttribute('href')).toBe('/studios/smartdownloader/');
    // the how-to steps are one collapsed dropdown, not a long list above the cards
    const howTo = guide.querySelector('[data-testid="help-how-to-steps"]') as HTMLDetailsElement;
    expect(howTo).toBeTruthy();
    expect(howTo.open).toBe(false);
    expect(howTo.textContent).toMatch(/How to use /);
    expect(howTo.querySelectorAll('li').length).toBeGreaterThan(2);
    const cards = guide.querySelectorAll('[data-testid="help-feature-card"]');
    expect(cards.length).toBeGreaterThan(3);
    // order: guide header, then the how-to video, then the dropdowns
    const text = guide.textContent ?? '';
    const header = text.search(/guide · \d+ features/);
    const video = text.search(/Watch how to use/i);
    expect(video).toBeGreaterThan(header);
    expect(video).toBeLessThan(text.indexOf(howTo.querySelector('summary')!.textContent ?? '#'));
    expect(within(guide).queryByRole('link', { name: 'Open SmartDownloader' })).toBeNull(); // you are already there
    const posts = fetchMock.mock.calls.filter(([, init]) => init && (init as RequestInit).method === 'POST');
    expect(posts).toHaveLength(0);
  });

  it('a feature card gives what it is, why to use it, what you need, the limits, the steps, a tip and a link to its guide section', async () => {
    fetchMock.mockImplementation(async () => new Response(JSON.stringify({ available: true, hasKey: false }), { status: 200 }));
    render(<HelpAgent studioId="smartdownloader" />);
    fireEvent.click(await screen.findByRole('button', { name: /Ask GO AI/ }));
    const guide = await screen.findByTestId('help-studio-steps');
    const card = guide.querySelector('[data-testid="help-feature-card"]') as HTMLElement;
    for (const label of ['Why use it:', 'What you need:', 'Limits:', 'Steps', 'Tip:']) expect(card.textContent, label).toContain(label);
    expect(card.querySelectorAll('ol li').length).toBeGreaterThan(1);
    const link = within(card).getByRole('link', { name: 'Feature guide' });
    expect(link.getAttribute('href')).toMatch(/^\/studios\/smartdownloader\/#feature-/);
  });

  it('every studio has a guide with a page to open and steps on every feature', async () => {
    const data = (await import('@/data/studioSteps.json')).default as Record<string, { slug: string; features: { steps: string[] }[] }>;
    expect(Object.keys(data)).toHaveLength(32);
    for (const [id, g] of Object.entries(data)) {
      expect(g.slug, id).toBeTruthy();
      expect(g.features.length, id).toBeGreaterThan(0);
      for (const f of g.features) expect(f.steps.length, `${id} / ${f.name}`).toBeGreaterThan(0);
    }
  });

  it('without an OpenAI key, a question is answered from the studio guides and offers the key', async () => {
    noKey();
    render(<HelpAgent studioId="smartdownloader" />);
    fireEvent.click(await screen.findByRole('button', { name: /Ask GO AI/ }));
    fireEvent.change(screen.getByLabelText('Your question'), { target: { value: 'How do I analyze a link before I download it?' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    const local = await screen.findByTestId('help-local-answer');
    expect(local.textContent).toMatch(/Matching features, Academy lessons and workflows from the studio guides/);
    expect(local.textContent).toMatch(/Analyze a link/);
    expect(local.querySelector('details')?.hasAttribute('open')).toBe(true); // the best match is open
    expect((await screen.findByTestId('help-needs-key')).textContent).toMatch(/answers come from the studio guides/);
  });

  it('a lesson in the Academy section opens to its content: time, outcome, steps, checks and mistakes', async () => {
    noKey();
    render(<HelpAgent studioId="photo-studio" studioLabel="Photo Studio" />);
    fireEvent.click(await screen.findByRole('button', { name: /Ask GO AI/ }));
    const academy = await screen.findByTestId('help-academy');
    const rows = academy.querySelectorAll('[data-testid="help-academy-lessons"] [data-testid="help-academy-lesson"]');
    expect(rows.length).toBeGreaterThanOrEqual(2);
    const row = rows[0] as HTMLDetailsElement;
    expect(row.open).toBe(false);
    expect(row.textContent).toMatch(/You will finish with:/);
    for (const heading of ['What you do', 'Check yourself', 'Common mistakes']) expect(row.textContent).toContain(heading);
    expect(row.querySelectorAll('ol li').length).toBeGreaterThan(2);
    expect(within(row as HTMLElement).getByRole('link', { name: /Open the lesson/ }).getAttribute('href')).toMatch(/^\/academy\?track=.+&lesson=/);
  });

  it('without a key, "which lessons cover ..." answers with the Academy lesson and its content', async () => {
    noKey();
    render(<HelpAgent studioId="photo-studio" studioLabel="Photo Studio" />);
    fireEvent.click(await screen.findByRole('button', { name: /Ask GO AI/ }));
    fireEvent.change(screen.getByLabelText('Your question'), { target: { value: 'Which lessons cover product photography?' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    const local = await screen.findByTestId('help-local-answer');
    const first = local.querySelector('[data-testid="help-academy-lesson"]') as HTMLDetailsElement | null;
    expect(first, 'an Academy lesson is among the matches').not.toBeNull();
    expect(first!.open).toBe(true); // the best match is open
    expect(first!.textContent).toMatch(/You will finish with:/);
    expect(first!.textContent).toMatch(/product/i);
  });

  it('without a key, a question about an example workflow answers with its steps', async () => {
    noKey();
    render(<HelpAgent studioId="audio" studioLabel="Audio Studio" />);
    fireEvent.click(await screen.findByRole('button', { name: /Ask GO AI/ }));
    fireEvent.change(screen.getByLabelText('Your question'), { target: { value: 'Show me the short song with vocals workflow' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    const local = await screen.findByTestId('help-local-answer');
    const wf = local.querySelector('[data-testid="help-academy-workflow"]') as HTMLDetailsElement | null;
    expect(wf, 'the workflow is among the matches').not.toBeNull();
    expect(wf!.textContent).toMatch(/Short song with vocals/);
    expect(wf!.querySelectorAll('li').length).toBeGreaterThan(2);
  });

  it('Clear returns to the guide, and the conversation is kept for the tab', async () => {
    noKey();
    const first = render(<HelpAgent studioId="smartdownloader" />);
    fireEvent.click(await screen.findByRole('button', { name: /Ask GO AI/ }));
    fireEvent.change(screen.getByLabelText('Your question'), { target: { value: 'How do I analyze a link?' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    await screen.findByTestId('help-local-answer');
    expect(screen.queryByTestId('help-studio-steps')).toBeNull(); // the guide gives way to the conversation
    first.unmount();
    render(<HelpAgent studioId="smartdownloader" />);
    fireEvent.click(await screen.findByRole('button', { name: /Ask GO AI/ }));
    expect(await screen.findByText('How do I analyze a link?')).toBeTruthy(); // restored
    fireEvent.click(screen.getByRole('button', { name: 'Clear' }));
    expect(await screen.findByTestId('help-studio-steps')).toBeTruthy();
    expect(screen.queryByText('How do I analyze a link?')).toBeNull();
    expect(sessionStorage.getItem('askGoAi:v1')).toBe('[]');
  });
});

describe('"Make a video" walkthroughs (the Ask SmartVideo journeys)', () => {
  const open = async (props: { studioId?: string } = {}) => {
    fetchMock.mockImplementation(async () => new Response(JSON.stringify({ available: true, hasKey: false }), { status: 200 }));
    render(<HelpAgent {...props} />);
    fireEvent.click(await screen.findByRole('button', { name: /Ask GO AI/ }));
    return screen.findByTestId('help-journeys');
  };

  it('lists every walkthrough under "Make a video" on the start screen, with no AI call', async () => {
    const { default: journeys } = await import('@/data/studioJourneys.json');
    const section = await open();
    expect(section.textContent).toMatch(/Make a video/);
    expect(within(section).getAllByTestId('help-journey')).toHaveLength((journeys as unknown[]).length);
    const posts = fetchMock.mock.calls.filter(([, init]) => init && (init as RequestInit).method === 'POST');
    expect(posts).toHaveLength(0);
  });

  it('a walkthrough shows its goal, what you need, each step with its studio and buttons, and how to carry the result on', async () => {
    const section = await open();
    const card = within(section).getAllByTestId('help-journey').find((c) => /photo into an animated video clip/i.test(c.textContent ?? '')) as HTMLElement;
    expect(card).toBeTruthy();
    for (const t of ['What you need', 'Step 1 ·', 'Step 2 ·', 'Result:', 'Next:', 'Check before moving on']) expect(card.textContent, t).toContain(t);
    expect(await within(card).findByRole('link', { name: 'Open Image Studio' })).toBeTruthy();
    expect(within(card).getByRole('link', { name: 'Open Image Studio' }).getAttribute('href')).toBe('/studio/image');
  });

  it('does not offer to open the studio you are already in', async () => {
    const section = await open({ studioId: 'image' });
    const card = within(section).getAllByTestId('help-journey').find((c) => /photo into an animated video clip/i.test(c.textContent ?? '')) as HTMLElement;
    await within(card).findByRole('link', { name: /Open Video Studio/ });
    expect(within(card).queryByRole('link', { name: 'Open Image Studio' })).toBeNull();
  });
});

describe('back and forth', () => {
  it('keeps the conversation: the second question is sent with the first exchange', async () => {
    let answers = 0;
    fetchMock.mockImplementation(async (_u: string, init?: RequestInit) => {
      if (!init || init.method !== 'POST') return new Response(JSON.stringify({ available: true, hasKey: true }), { status: 200 });
      answers += 1;
      return sseResponse([['delta', { text: `Answer ${answers}` }], ['done', {}]]);
    });
    render(<HelpAgent studioId="smartdownloader" />);
    fireEvent.click(await screen.findByRole('button', { name: /Ask GO AI/ }));
    fireEvent.change(screen.getByLabelText('Your question'), { target: { value: 'How do I download a video?' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    expect(await screen.findByText('Answer 1')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Your question'), { target: { value: 'What about the format?' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    expect(await screen.findByText('Answer 2')).toBeTruthy();
    expect(screen.getByText('How do I download a video?')).toBeTruthy();
    expect(screen.getByText('What about the format?')).toBeTruthy();
    const posts = fetchMock.mock.calls.filter(([, init]) => init && (init as RequestInit).method === 'POST');
    const second = JSON.parse(String((posts[1][1] as RequestInit).body));
    expect(second.messages.map((m: { content: string }) => m.content)).toEqual(['How do I download a video?', 'Answer 1', 'What about the format?']);
  });
});
