// Case sets for round 18 (preview vs decoded exported MP4 frame).
const LONG = 'The International Association of Certified Heating, Ventilation and Air Conditioning Contractors of Greater Metropolitan Springfield'
const P3 = 'Same day repairs\nTrusted by your neighbours\nCall us today'
const HE = 'שלום עולם\nשירות מהיר ואמין\nהתקשרו היום'
const AR = 'خدمات سريعة\nموثوقة لكل منزל\nاتصل بنا اليوم'.replace('منزل', 'منزل')
const LONGP = 'Reliable comfort for every home and every season of the year, installed by certified local technicians\nBook a visit this week and save'
const base = { frame: 60, durationInFrames: 90 }
const HIDE = { businessName: { visible: false }, headline: { visible: false }, offer: { visible: false }, cta: { visible: false }, tagline: { visible: false }, logo: { visible: false }, productImage: { visible: false }, serviceImage: { visible: false } }
const H = (text, patch = {}, extra = {}) => ({ ...base, aspect: '16:9', brand: { headline: text }, layerPatch: { ...HIDE, headline: { visible: true, color: '#ffffff', x: 0.5, y: 0.3, scale: 0.06, ...patch } }, ...extra })
export const sets = {
  long: ['16:9', '9:16', '1:1', '4:5', '4:3', '21:9'].map((a) => ({ id: `long-${a.replace(':', 'x')}`, ...base, aspect: a, layout: 'business-introduction', images: true, reflow: true,
    brand: { businessName: LONG, headline: 'Reliable comfort for every home and every season of the year', offer: 'Save $250 on any new system installed before the end of the month', cta: 'Request your free in-home estimate today', tagline: 'Since 1985' } })),
  shapes: [
    { id: 'shapes-all-t60', ...base, aspect: '16:9', hideAll: true, shapes: 'all' },
    { id: 'shapes-all-t20', ...base, frame: 20, aspect: '16:9', hideAll: true, shapes: 'all' },
    { id: 'shapes-all-916', ...base, aspect: '9:16', hideAll: true, shapes: 'all' },
    { id: 'shapes-all-11', ...base, aspect: '1:1', hideAll: true, shapes: 'all' },
  ],
  lottie: [
    ...['sample-pulse', 'sample-spinner', 'sample-dots'].flatMap((s) => [false, true].map((r) => ({ id: `lottie-${s}${r ? '-recolor' : ''}`, ...base, aspect: '16:9', hideAll: true, lottie: { sample: s, recolor: r } }))),
  ],
  textbg: (() => { const out = []; const bg = (o, r) => ({ typography: { background: { color: '#0000ff', opacity: o, padding: 0.4, radius: r } } })
    const L1 = 'Same day repairs', L5 = 'Same day repairs\nTrusted by your neighbours\nCall us today\nOpen seven days\nFree quotes always'
    for (const [lt, text] of [['1', L1], ['3', P3], ['5', L5]]) for (const o of [1, 0.85, 0.5]) for (const r of [0, 0.16, 1]) out.push({ id: `l${lt}-o${o * 100}-r${r * 100}`, ...H(text, bg(o, r)) })
    for (const al of ['left', 'center', 'right', 'justify']) out.push({ id: `al-${al}`, ...H(LONGP, { textAlign: al, x: al === 'left' ? 0.1 : al === 'right' ? 0.9 : 0.5, ...bg(0.85, 0.35) }) })
    out.push({ id: 'rtl-he', ...H(HE, bg(0.85, 0.35)) }, { id: 'rtl-ar', ...H(AR, bg(0.5, 1)) }, { id: 'he-right', ...H(HE, { textAlign: 'right', x: 0.9, ...bg(1, 0.16) }) })
    return out })(),
  typo: (() => { const ps = (o = {}) => ({ typography: { paragraphSpacing: 0.6, ...o } })
    return [
      { id: 'j-ps', ...H(LONGP, { textAlign: 'justify', ...ps() }) },
      { id: 'j-ps0', ...H(LONGP, { textAlign: 'justify' }) },
      { id: 'j-ps-bg', ...H(LONGP, { textAlign: 'justify', ...ps({ background: { color: '#0000ff', opacity: 1, padding: 0.4, radius: 0.35 } }) }) },
      { id: 'j-ps-outline', ...H(LONGP, { textAlign: 'justify', ...ps({ outline: { color: '#ff0000', width: 0.05 } }) }) },
      { id: 'j-he', ...H(HE + '\nשירות מהיר ואמין לכל בית ולכל עונה בשנה', { textAlign: 'justify', ...ps() }) },
      { id: 'rtl-he-plain', ...H(HE, { textAlign: 'right', x: 0.8 }) },
      { id: 'rtl-ar-plain', ...H(AR, { x: 0.5 }) },
      { id: 'ps-center', ...H(P3, ps()) },
      { id: 'outline', ...H('Same day repairs', { typography: { outline: { color: '#ff0000', width: 0.05 } } }) },
      { id: 'italic', ...H('Same day repairs', { typography: { italic: true, fontWeight: 700 } }) },
      { id: 'outline-italic', ...H('Same day repairs', { typography: { italic: true, fontWeight: 700, outline: { color: '#ff0000', width: 0.05 } } }) },
      { id: 'italic-bg', ...H(P3, { typography: { italic: true, background: { color: '#0000ff', opacity: 1, padding: 0.4, radius: 0.35 } } }) },
    ] })(),
  // Round 19: plain caption with a line limit (useFitFonts waits for the font before the fit is measured)
  r19: (() => { const T = 'We repair heating and cooling the same day you call us, with free quotes and a friendly local team every time'
    return [1, 2].flatMap((n) => ['16:9', '9:16'].map((a) => ({ id: `capfit-l${n}-${a.replace(':', 'x')}`, ...base, aspect: a, capCues: [{ id: 'c1', start: 0, end: 6, text: T }], capStyle: { maxLines: n } })))
  })(),
  // Round 19b: remix dfcb8d33b..da8e0c3d9 (shape masks / charts / badges, Hebrew digit units, dotted borders)
  r19b: (() => {
    const HD = 'שירות 1,234.5 ₪ ו-24/7 מ-2026'
    return [
      { id: 'shapes-all-t60', ...base, aspect: '16:9', hideAll: true, shapes: 'all' },
      { id: 'shapes-all-t20', ...base, frame: 20, aspect: '16:9', hideAll: true, shapes: 'all' },
      { id: 'mask-main', ...base, aspect: '16:9', hideAll: true, bg: '#2563eb', shapesList: [{ kind: 'star', id: 'mm', x: 0.5, y: 0.5, width: 0.5, height: 0.6, maskTarget: '__main__', fill: '#f59e0b', stroke: '#ffffff', strokeWidth: 6 }] },
      { id: 'chart-multi', ...base, aspect: '16:9', hideAll: true, shapesList: [
        { kind: 'bar-chart', id: 'bc', x: 0.27, y: 0.5, width: 0.4, height: 0.5, values: [40, 65, 50, 90], series: [{ name: 'B', values: [30, 50, 70, 60] }, { name: 'C', values: [20, 80, 40, 45] }], seriesName: 'A', showAxis: true, autoScale: true, fill: '#3b82f6' },
        { kind: 'line-chart', id: 'lc', x: 0.75, y: 0.5, width: 0.4, height: 0.5, values: [30, 55, 45, 80, 70], series: [{ name: 'B', values: [60, 40, 70, 30, 50] }], seriesName: 'A', showAxis: true, stroke: '#22c55e' },
        { kind: 'badge', id: 'bd', x: 0.5, y: 0.1, width: 0.2, height: 0.07, badgeText: 'NEW', badgeStyle: 'ribbon' }] },
      { id: 'he-digit-t12', ...H(HD, { animation: 'slide-up', textAlign: 'right', x: 0.8 }, { frame: 12 }) },
      { id: 'he-digit-t60', ...H(HD, { animation: 'slide-up', textAlign: 'right', x: 0.8 }) },
    ]
  })(),
  // Round 18b: the remix range 2fdebc7d8..934d40f0a (word-entrance span merging, justified gradient word boxes)
  r18b: (() => {
    const HEW = 'שלום abc, (d) abc 1,234.5'
    const grad = { from: '#ff0000', to: '#0000ff', angle: 90 }
    return [
      { id: 'he-word-outline', ...H(HEW, { animation: 'fade', textAlign: 'right', x: 0.8, typography: { outline: { color: '#ff0000', width: 0.05 } } }) },
      { id: 'he-word-plain', ...H(HEW, { animation: 'slide-up', textAlign: 'right', x: 0.8 }) },
      { id: 'j-gradient', ...H(LONGP, { textAlign: 'justify', typography: { gradient: grad } }) },
      { id: 'j-gradient-916', ...H(LONGP, { textAlign: 'justify', typography: { gradient: grad } }, { aspect: '9:16' }) },
      { id: 'lottie-mask', ...base, aspect: '16:9', hideAll: true, lottie: { sample: 'sample-pulse', recolor: false, maskShape: 'circle' } },
    ]
  })(),
  caps: (() => { const cue = (text) => [{ id: 'c1', start: 0, end: 6, text }]
    return [
      { id: 'cap-ar', ...base, aspect: '16:9', language: 'ar', capCues: cue('نقدم خدمات التدفئة والتبريد في نفس اليوم الذي تتصل بنا فيه') },
      { id: 'cap-he', ...base, aspect: '16:9', language: 'he', capCues: cue('אנחנו מתקנים חימום וקירור באותו יום שבו אתם מתקשרים אלינו') },
      { id: 'cap-ja', ...base, aspect: '16:9', language: 'ja', capCues: cue('お電話いただいたその日に暖房と冷房を修理いたします。お気軽にご相談ください') },
      { id: 'cap-ko', ...base, aspect: '16:9', language: 'ko', capCues: cue('전화 주신 당일에 난방과 냉방을 수리해 드립니다. 편하게 문의하세요') },
      { id: 'cap-ar-916', ...base, aspect: '9:16', language: 'ar', capCues: cue('نقدم خدمات التدفئة والتبريد في نفس اليوم الذي تتصل بنا فيه') },
      { id: 'cap-ja-916', ...base, aspect: '9:16', language: 'ja', capCues: cue('お電話いただいたその日に暖房と冷房を修理いたします。お気軽にご相談ください') },
      { id: 'capst-he', ...base, aspect: '16:9', language: 'he', capStudio: { text: 'אנחנו מתקנים חימום וקירור באותו יום שבו אתם מתקשרים אלינו' } },
      { id: 'capst-ko', ...base, aspect: '16:9', language: 'ko', capStudio: { text: '전화 주신 당일에 난방과 냉방을 수리해 드립니다 편하게 문의하세요' } },
    ] })(),
}
