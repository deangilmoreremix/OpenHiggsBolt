/**
 * FreeDemoDetails: the plain-language explanation under the free "Find My Brand" tool on /demo.
 *
 * Every statement here mirrors how the free pipeline really behaves (see `app/api/demo/discover/route.ts`
 * and `src/server/demoDiscovery.ts`): it reads the landing page and its own sitemap, shows up to 12 assets,
 * calls no paid provider, saves nothing, and allows 10 requests per 10 minutes per visitor.
 * It is a server component with no state, so the text is in the page HTML for search engines.
 */

const STEPS = [
  {
    title: 'Paste a website or search a business',
    text: 'Paste the address of a business website, or search for a local business by niche and city. Local search uses OpenStreetMap data. You do not need to sign in or create an account.',
  },
  {
    title: 'SmartVideo reads the page',
    text: 'The free demo reads the business landing page and that site’s own sitemap. It looks for the logo, photos, product shots and branding that the business already published. It does not follow links to the rest of the site, so a result comes back quickly.',
  },
  {
    title: 'Review what was found',
    text: 'The assets appear in the same Personalization window that signed-in users see. Browse them, see what is available, and decide whether they are good enough to build a video from.',
  },
]

const GOOD_TO_KNOW = [
  {
    title: 'It is free and nothing is generated',
    text: 'The demo only finds assets that already exist on the page. It does not create images or video, so it never uses paid AI and never charges you.',
  },
  {
    title: 'Nothing is saved to an account',
    text: 'The demo creates no project and no saved record of you. Results for a website may be cached so that the same address loads faster, and only public assets are kept.',
  },
  {
    title: 'It shows up to 12 assets',
    text: 'To keep the demo fast and fair, each search returns up to 12 assets. A full project in the app can look much deeper than this preview.',
  },
  {
    title: 'There is a usage limit',
    text: 'Each visitor can run 10 searches in 10 minutes. If you reach the limit, wait a few minutes and try again.',
  },
]

const FAQ = [
  {
    q: 'Do I need an account to try it?',
    a: 'No. The demo works without signing in. You only need an account when you want to start a real project.',
  },
  {
    q: 'Which websites can I paste?',
    a: 'Any public business website. Private network addresses and other unsafe addresses are not allowed, and the demo tells you when it cannot use an address.',
  },
  {
    q: 'Who owns the logos and photos it finds?',
    a: 'The business that published them. The demo only shows what is on the public page, and the assets remain the property of their owners.',
  },
  {
    q: 'What happens after I find a brand?',
    a: 'Sign in and start a project. The full Personalization tool can use the brand you found to build a video for that business.',
  },
]

export default function FreeDemoDetails() {
  return (
    <section aria-labelledby="free-demo-details" className="mx-auto w-full max-w-4xl px-5 py-14 text-left sm:px-8">
      <h2 id="free-demo-details" className="text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
        How the free demo works
      </h2>
      <p className="mt-4 max-w-prose text-base leading-7 text-white/70">
        Find My Brand shows what SmartVideo can learn about a business from its public website. It takes a minute to try, and it
        costs nothing. Here is what happens at each step, and what to expect from the results.
      </p>

      <ol className="mt-8 grid gap-4 sm:grid-cols-3">
        {STEPS.map((s, i) => (
          <li key={s.title} className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
            <span className="text-xs font-extrabold uppercase tracking-[0.14em] text-cyan-300">Step {i + 1}</span>
            <h3 className="mt-2 text-lg font-bold text-white">{s.title}</h3>
            <p className="mt-2 text-sm leading-6 text-white/70">{s.text}</p>
          </li>
        ))}
      </ol>

      <h2 className="mt-14 text-2xl font-extrabold tracking-tight text-white sm:text-3xl">Good to know</h2>
      <dl className="mt-6 grid gap-4 sm:grid-cols-2">
        {GOOD_TO_KNOW.map((g) => (
          <div key={g.title} className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
            <dt className="text-base font-bold text-white">{g.title}</dt>
            <dd className="mt-2 text-sm leading-6 text-white/70">{g.text}</dd>
          </div>
        ))}
      </dl>

      <h2 className="mt-14 text-2xl font-extrabold tracking-tight text-white sm:text-3xl">Questions</h2>
      <div className="mt-6 divide-y divide-white/10 rounded-2xl border border-white/10">
        {FAQ.map((f) => (
          <details key={f.q} className="group p-5">
            <summary className="cursor-pointer list-none text-base font-semibold text-white">{f.q}</summary>
            <p className="mt-3 max-w-prose text-sm leading-6 text-white/70">{f.a}</p>
          </details>
        ))}
      </div>
    </section>
  )
}
