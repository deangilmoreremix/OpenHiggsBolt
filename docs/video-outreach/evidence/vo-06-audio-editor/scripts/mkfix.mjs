import fs from 'node:fs';
import { noisyClip } from '/tmp/claude-0/ohb-vo06-b/tests/video-outreach/outreach/rnnoiseFixture.js';
const c = noisyClip({ seconds: 8, seed: 7, noiseRms: 0.02 });
function wav(x, rate = 48000) { const b = Buffer.alloc(44 + x.length * 2); b.write('RIFF', 0); b.writeUInt32LE(36 + x.length * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(x.length * 2, 40); for (let i = 0; i < x.length; i += 1) b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, x[i])) * 32767), 44 + i * 2); return b; }
fs.writeFileSync('files/noisy.wav', wav(c.mix)); fs.writeFileSync('files/speech.wav', wav(c.speech));
fs.writeFileSync('files/spans.json', JSON.stringify(c.spans));
console.log(c.spans.speech.length, c.spans.pause.length);
