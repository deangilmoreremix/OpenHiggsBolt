// Sanity-checks the caption timing for every reel: every written word gets a time, times only move forward, nothing runs past the
// voiceover, and shows how many written words were matched to a transcribed word. Run: npm run check-captions
import { cuesFromVoiceover, alignWords, type TimedWord } from '../src/captionTiming';
import voiceWords from '../src/voiceWords.json';
import voiceSeconds from '../src/voiceSeconds.json';
import businesses from '../src/businesses.json';

let problems = 0;
for (const b of businesses) {
  const spoken = (voiceWords as Record<string, TimedWord[]>)[b.id];
  const secs = (voiceSeconds as Record<string, number>)[b.id];
  const script = `${b.headline.replace(/[.!?]+$/, '')}. ${b.offer} at ${b.name}. ${b.cta}.`;
  const written = script.split(/\s+/);
  const matched = alignWords(written, spoken.map((w) => w.text)).filter((i) => i >= 0).length;
  const cues = cuesFromVoiceover(script, spoken, secs, 0);
  const words = cues.flatMap((c) => c.words ?? []);
  const issues: string[] = [];
  if (words.length !== written.length) issues.push(`words ${words.length}/${written.length}`);
  words.forEach((w, i) => { if (i && w.start < words[i - 1].start - 1e-6) issues.push(`backwards at ${w.text}`); if (w.end > secs + 0.01) issues.push(`past voiceover ${w.text}`); });
  if (matched < written.length * 0.7) issues.push(`only ${matched}/${written.length} matched`);
  if (issues.length) problems++;
  console.log(`${b.id.padEnd(24)} matched ${String(matched).padStart(2)}/${written.length}  cues ${cues.length}  ${issues.join('; ') || 'ok'}`);
}
console.log(problems ? `${problems} reel(s) need a look` : 'all reels ok');
process.exit(problems ? 1 : 0);
