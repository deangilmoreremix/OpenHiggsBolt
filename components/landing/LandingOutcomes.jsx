// The landing page's outcomes section: the /outcomes data, collapsed per goal. A server component (see app/page.js).
import Link from 'next/link';
import { OUTCOME_PATHS, STUDIO_GOALS, outcomeTiles, stepApps } from '../../src/studioGuides/outcomes.js';
import { getAllDemos } from '../../src/studioGuides/loadDemoPages.js';
import { getAllGuides } from '../../src/studioGuides/loadGuides.js';

const LISTS = [['need', 'What you need'], ['get', 'What you walk away with'], ['limits', "What it won't do"]];

export default function LandingOutcomes() {
  const guides = getAllGuides();
  const demos = getAllDemos();
  const apps = stepApps(outcomeTiles(guides, demos), guides, demos);
  return (
    <section id="outcomes" className="scroll-mt-24 mx-auto max-w-5xl px-6 py-24">
      <div className="mx-auto max-w-3xl text-center">
        <p className="text-sm font-semibold uppercase tracking-[0.3em] text-cyan-300">Outcomes</p>
        <h2 className="mt-4 text-4xl font-black tracking-tight md:text-5xl">Pick your outcome. See how you get there.</h2>
      </div>
      <div className="mt-10 grid gap-3">
        {STUDIO_GOALS.map((goal) => {
          const path = OUTCOME_PATHS[goal.id];
          return (
            <details key={goal.id} className="group rounded-2xl border border-white/10 bg-white/[0.03]">
              <summary className="flex cursor-pointer list-none items-start justify-between gap-4 p-5 [&::-webkit-details-marker]:hidden">
                <span>
                  <span className="block text-lg font-bold text-white">{goal.title}</span>
                  <span className="mt-1 block text-sm text-white/55">{goal.promise}</span>
                </span>
                <span aria-hidden="true" className="text-2xl leading-none text-cyan-300 group-open:rotate-45">+</span>
              </summary>
              <div className="border-t border-white/10 p-5">
                <h3 className="text-sm font-bold uppercase tracking-widest text-cyan-300">How you get there</h3>
                <ol className="mt-3 grid list-decimal gap-4 pl-5 text-sm leading-6 text-white/70">
                  {path.steps.map(([ids, does, hands]) => (
                    <li key={does}>
                      <span className="font-bold text-white">
                        {ids.map((id, i) => (
                          <span key={id}>{i > 0 && ' + '}<a href={apps[id].href} className="text-cyan-300 hover:underline">{apps[id].name}</a></span>
                        ))}
                      </span>
                      <span className="block">{does}</span>
                      <span className="block text-white/50">You get: {hands}</span>
                      {ids.filter((id) => apps[id].watch).map((id) => (
                        <a key={id} data-watch="" href={apps[id].watch.href} aria-label={`Watch the ${apps[id].name} demo, ${apps[id].watch.length}`} className="mr-2 mt-1.5 inline-block rounded-full border border-cyan-400/40 px-2.5 text-xs font-semibold text-cyan-200 hover:bg-cyan-400/10">
                          ▶ Watch {ids.length > 1 ? `${apps[id].name} · ` : ''}{apps[id].watch.length}
                        </a>
                      ))}
                    </li>
                  ))}
                </ol>
                <div className="mt-6 grid gap-5 md:grid-cols-3">
                  {LISTS.map(([key, title]) => (
                    <div key={key}>
                      <h3 className="text-sm font-bold text-white">{title}</h3>
                      <ul className="mt-2 grid list-disc gap-1 pl-5 text-sm leading-6 text-white/60">
                        {path[key].map((item) => <li key={item}>{item}</li>)}
                      </ul>
                    </div>
                  ))}
                </div>
              </div>
            </details>
          );
        })}
      </div>
      <p className="mt-8 text-center">
        <Link href="/outcomes" className="text-sm font-bold text-cyan-300 hover:underline">Open the full outcomes page →</Link>
      </p>
    </section>
  );
}
