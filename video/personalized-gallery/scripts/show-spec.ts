import { reelSpecs } from '../src/reels';
const s = reelSpecs().find((x) => x.id === process.argv[2]);
console.log(s ? JSON.stringify({ intro: s.intro, outro: s.outro, headline: s.headlineDesign, logo: s.logoDesign, transition: s.transition }) : 'not found');
