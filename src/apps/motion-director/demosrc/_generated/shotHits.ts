/**
 * The actions inside each recipe that a sound belongs to (sound-design 6.4), in the recipe's own frames: read from
 * its shot card's timing (.claude/skills/video-shotcraft/references/shots) and its source's frame constants.
 * A recipe with no clear action (a slow drift, a hold) has none. Checked by __tests__/shotSounds.test.ts.
 */
export type ShotHitKind = 'impact' | 'whoosh' | 'sparkle' | 'type';
export interface ShotHit {
  frame: number;
  kind: ShotHitKind;
}

/** Most important action first; frames in the recipe's own numbering (the frame its useCurrentFrame() reports). */
export const SHOT_HITS: Record<string, readonly ShotHit[]> = {
  // ZOOM_END=34 crash stop, 3f negative impact frames / ZOOM_START=28 crash zoom push begins
  AnimeImpact: [{ frame: 34, kind: 'impact' }, { frame: 28, kind: 'whoosh' }],
  // Skeleton parts fly in from 6f, overshoot snap / Text per-character landing starts 58f, headline first / CTA powers to gold, film wipe 118–146
  AssembleThenTypeFlyin: [{ frame: 6, kind: 'whoosh' }, { frame: 58, kind: 'type' }, { frame: 118, kind: 'sparkle' }],
  // LAND=100 final biggest jump lands with squash / Third jump lands (48+22f air), splash ripple / Second jump lands (28+18f air) with squash
  AttentionBounce: [{ frame: 100, kind: 'impact' }, { frame: 70, kind: 'impact' }, { frame: 46, kind: 'impact' }],
  // FLIP t0.57–0.64 background inverts, card's accent hit / B_IN t0.70 sentence blur-in, glow settles
  AuroraBloomBgFlip: [{ frame: 89, kind: 'impact' }, { frame: 109, kind: 'sparkle' }],
  // Source: gap swings 6→104 fast from PRE_END 32 / Source: HOLD_END 86, spring snaps gap back to 12 / Source: GROW_END 66, gap hits max, readout turns gold
  AutolayoutGapDial: [{ frame: 32, kind: 'whoosh' }, { frame: 86, kind: 'whoosh' }, { frame: 66, kind: 'impact' }],
  // First slot switch t=0.24 spring roll (src) / Second slot switch t=0.46 (src) / Third slot switch t=0.68 (src)
  AvatarBracketCarousel: [{ frame: 37, kind: 'whoosh' }, { frame: 71, kind: 'whoosh' }, { frame: 105, kind: 'whoosh' }],
  // ~69f curve pierces ceiling: crack, debris, 10px shake / BEAT=94 axis rescale, ticks fly out/in
  AxisRescaleShockV2: [{ frame: 69, kind: 'impact' }, { frame: 94, kind: 'whoosh' }],
  // Source: SLIDE 40 doors accelerate open ±1000px / Source: CRACK 20 hairline light crack draws
  BarnDoorSplit: [{ frame: 40, kind: 'whoosh' }, { frame: 20, kind: 'sparkle' }],
  // Flight 1→2 starts, ARRIVE/HOLD_END tables, world turns 38° / Flight 2→3, frame rotates 90°, source timeline 96–128 / Final flight to overview pull-out, source timeline 158–190
  Basic3DScene: [{ frame: 36, kind: 'whoosh' }, { frame: 96, kind: 'whoosh' }, { frame: 158, kind: 'whoosh' }],
  // Source: FIRST_BEAT 30, list jumps with squash / Source: second beat (BEAT_LEN 18) / Source: third beat jump
  BeatStepListThemeCycle: [{ frame: 30, kind: 'impact' }, { frame: 48, kind: 'impact' }, { frame: 66, kind: 'impact' }],
  // T0=14 fast fling to 76% in 12f
  BeforeAfterSliderScrub: [{ frame: 14, kind: 'whoosh' }],
  // First cell lights with comet stroke FIRST=20 (src) / Second cell lights, GAP=12 (src) / Sixth cell lights, wall fully lit (src)
  BentoLightUp: [{ frame: 20, kind: 'sparkle' }, { frame: 32, kind: 'sparkle' }, { frame: 80, kind: 'sparkle' }],
  // Hub swallows nodes, ripple at t=0.72 (src) / Bezier lines draw on from t=0.04 (src)
  BezierSourceConvergeMerge: [{ frame: 120, kind: 'impact' }, { frame: 7, kind: 'whoosh' }],
  // Source: WAVE0 24 blinds wave starts flipping
  BlindsSlice: [{ frame: 24, kind: 'whoosh' }],
  // Title words start blur-slide entrance at 10f (card)
  BlurSlide: [{ frame: 10, kind: 'whoosh' }],
  // Source: PUSH_STARTS 22 heavy push of chapter 01 / Source: push chapter 02 at 66 / Source: push chapter 03 at 110
  BottomPushStackWipe: [{ frame: 22, kind: 'whoosh' }, { frame: 66, kind: 'whoosh' }, { frame: 110, kind: 'whoosh' }],
  // Braces spring open at EXPAND=14 (src) / Braces hard-cut replace cursor at APPEAR=6 (src)
  BraceExpand: [{ frame: 14, kind: 'whoosh' }, { frame: 6, kind: 'impact' }],
  // BRAKE=59 hard stop, brackets fly in and lock / SCROLL_START=12 list accelerates upward
  BrakeReticleLock: [{ frame: 59, kind: 'impact' }, { frame: 12, kind: 'whoosh' }],
  // FLIP=84 color flip with 3f white flash / Window springs into frame from 660px below
  BrandFrameSnap: [{ frame: 84, kind: 'impact' }, { frame: 10, kind: 'whoosh' }],
  // Source: first letter lands delay+12, glint flashes / Source: kickStart 28 kicker typewriter / Source: brandOut 97–104 exit rise and shrink
  BrandInkOpen: [{ frame: 22, kind: 'impact' }, { frame: 28, kind: 'type' }, { frame: 97, kind: 'whoosh' }],
  // Time freezes, camera orbits to -52° from 46f
  BulletTimeFreezeOrbit: [{ frame: 46, kind: 'whoosh' }],
  // Source: card 0 flips 26–42 after 4f anticipation / Source: card 1 flip, STAGGER 12 / Source: card 2 flip, STAGGER 12
  CardFlipReveal: [{ frame: 26, kind: 'whoosh' }, { frame: 38, kind: 'whoosh' }, { frame: 50, kind: 'whoosh' }],
  // Source: TEXT_T0 74 giant word slams in / Source: RING_T0 70 white-hot flash core / Source: CARD_OUT 62–72 cards sucked to center
  CardFlockTumble: [{ frame: 74, kind: 'impact' }, { frame: 70, kind: 'sparkle' }, { frame: 62, kind: 'whoosh' }],
  // Stack springs open into fan at 68f (src) / First card lands, start 2f, ~6f to cross (card) / Center card pulls out with shine sweep 102–122 (src)
  CardStack: [{ frame: 68, kind: 'whoosh' }, { frame: 8, kind: 'impact' }, { frame: 102, kind: 'sparkle' }],
  // Carousel step push after 8f dwell, BEAT=21 (src) / Next 45° step push, 21f later (src) / Third 45° step push (src)
  Carousel3D: [{ frame: 8, kind: 'whoosh' }, { frame: 29, kind: 'whoosh' }, { frame: 50, kind: 'whoosh' }],
  // SCROLL0=14 fast 2400px scroll begins / LIFT0=68 target row lifts with accent outline
  ChangelogScrollBrake: [{ frame: 14, kind: 'whoosh' }, { frame: 68, kind: 'sparkle' }],
  // Source: FS 56 single-frame press flash, then blackout / Source: 128f Save 18% pill overshoot pops / Source: 118f strike-through line swipes old price
  ChipGridSingleSelectBlackout: [{ frame: 56, kind: 'impact' }, { frame: 128, kind: 'sparkle' }, { frame: 118, kind: 'whoosh' }],
  // Source: 47–75 avatar hollows into ring, iris expands / Source: 18f avatar pulse plus ripple
  CircleMatchIris: [{ frame: 47, kind: 'whoosh' }, { frame: 18, kind: 'sparkle' }],
  // Merge thump after 10f suck-back from 76 (card) / Clones suck back MERGE=76, card wants whoosh / Clones pop out staggered from SPREAD=24 (src)
  ClonerDepthEcho: [{ frame: 86, kind: 'impact' }, { frame: 76, kind: 'whoosh' }, { frame: 24, kind: 'impact' }],
  // Source: SPLIT 20 first diagonal slash, panel pops / Source: EXP0 64 last panel sweeps full screen / Source: 27/31/35 caption boxes stamp in
  ComicPanelSplit: [{ frame: 20, kind: 'impact' }, { frame: 64, kind: 'whoosh' }, { frame: 27, kind: 'impact' }],
  // Third card picked and lifted PICK=86 (src) / First card lifts SCANS[0]=16 (src) / Second card lifts SCANS[1]=50 (src)
  ContactShadowLift: [{ frame: 86, kind: 'whoosh' }, { frame: 16, kind: 'whoosh' }, { frame: 50, kind: 'whoosh' }],
  // Dial sweep stops, overshoots past 0° ~24f (card) / Hero '5' lands in title slot 32→52f (card) / Dial spring sweep starts after 5f anticipation (card)
  CountdownArcScatter: [{ frame: 24, kind: 'impact' }, { frame: 52, kind: 'impact' }, { frame: 5, kind: 'whoosh' }],
  // Source: HOLD 24, crane rise fast segment with blur / Source: FLIP 134 row status springs to Rendered
  CraneRiseReveal: [{ frame: 24, kind: 'whoosh' }, { frame: 134, kind: 'impact' }],
  // HIT=46 crash-stop impact frame plus shockwave rings / PUSH=40 six-frame crash zoom push begins
  CrashImpactReal: [{ frame: 46, kind: 'impact' }, { frame: 40, kind: 'whoosh' }],
  // HIT=46 zoom lands with warm exposure flash / PUSH=40 six-frame ease-in crash push begins
  CrashZoomReal: [{ frame: 46, kind: 'impact' }, { frame: 40, kind: 'whoosh' }],
  // Source: 2–30 four cursors spring fly in / Source: TYPE0 48, Rita types title 48–104 / Source: 104–112 card status flips Draft→Ready
  CursorCastEnsemble: [{ frame: 2, kind: 'whoosh' }, { frame: 48, kind: 'type' }, { frame: 104, kind: 'sparkle' }],
  // Stop 1 cursor click with ripple, source timeline / Stop 2 click (+44f), card: four evenly spaced clicks / Stop 3 click toggles switch, LEG=44 cadence
  CursorFlyover: [{ frame: 44, kind: 'impact' }, { frame: 88, kind: 'impact' }, { frame: 132, kind: 'impact' }],
  // Card: f0 trunk draw-on, camera already flying forward / Card: labels pin in with overshoot from f44
  DatavizLandscapeOpen: [{ frame: 0, kind: 'whoosh' }, { frame: 44, kind: 'impact' }],
  // First deal fires DEAL_START=36 after anticipation (src) / First card lands after 8f deal flight (card) / Deal accelerates, camera chase anchor f62 (card)
  DeckDealFlyin: [{ frame: 36, kind: 'whoosh' }, { frame: 44, kind: 'impact' }, { frame: 62, kind: 'whoosh' }],
  // Source timetable: 48f submit key pressed, scale bounce / Source: TYPE_START 8, prompt typed 8–44 / Source: 62f root node pops from port (spring)
  DiagramCascadeBuild: [{ frame: 48, kind: 'impact' }, { frame: 8, kind: 'type' }, { frame: 62, kind: 'impact' }],
  // First pill dealt lands, t 0.26+0.035 (src) / Second pill dealt, t 0.48 (src) / Third pill dealt, t 0.70 (src)
  DocParkLeftPillDeal: [{ frame: 51, kind: 'impact' }, { frame: 89, kind: 'impact' }, { frame: 127, kind: 'impact' }],
  // Keyboard SFX over writing 8→57f (card) / History items pop in every 5f from 66 (card)
  DocumentTypewriterReveal: [{ frame: 8, kind: 'type' }, { frame: 66, kind: 'impact' }],
  // Trace closes with black flash TRACE1=50 (src) / Pen trace starts TRACE0=10 (src) / Marker underline under 100% at 74–92f (card)
  DrawSvgTrace: [{ frame: 50, kind: 'impact' }, { frame: 10, kind: 'whoosh' }, { frame: 74, kind: 'whoosh' }],
  // DIVE_START=24 ease-in cubic dive toward hero card / LAND_END=69 cushioned landing, then true stillness
  DroneDiveLanding: [{ frame: 24, kind: 'whoosh' }, { frame: 69, kind: 'impact' }],
  // Last layer seats at 132, card's hammer-drop settle / EXPLODE=24 layers spring apart, staggered 5f / Light sweep across page 136–160 per source
  ExplodedView: [{ frame: 132, kind: 'impact' }, { frame: 24, kind: 'whoosh' }, { frame: 136, kind: 'sparkle' }],
  // Line 1 (start 10, DUR 22) lands, pulse ring / Line 2 (start 46) lands with pulse ring / Line 1 arc shoots out with comet head
  FlylineArc: [{ frame: 32, kind: 'impact' }, { frame: 68, kind: 'impact' }, { frame: 10, kind: 'whoosh' }],
  // Drop beat DROP=128, max weight pump (src) / First beat hit BEATS[0]=16 (src) / Bar two accent downbeat BEATS[4]=72 (src)
  FontWeightPump: [{ frame: 128, kind: 'impact' }, { frame: 16, kind: 'impact' }, { frame: 72, kind: 'impact' }],
  // Source: last corner tiles land t=0.52, click settle / Card: tiles fly out from t=0.7, inCubic / Source: typeOn t=0.42 title lights up
  Fracture: [{ frame: 81, kind: 'impact' }, { frame: 109, kind: 'whoosh' }, { frame: 65, kind: 'sparkle' }],
  // Source: FREEZE 45 shutter flash, viewfinder snaps in / Source: THAW 112 cards rush off, ease-in
  FreezeAnnotateReal: [{ frame: 45, kind: 'impact' }, { frame: 112, kind: 'whoosh' }],
  // Source: TYPE0 8, dictation typed 2f/char to 64 / Source: 0–20 pill drops scale 1.25→1, snappy
  GlassPillDictationTyping: [{ frame: 8, kind: 'type' }, { frame: 0, kind: 'whoosh' }],
  // Phrase switch glitch burst, SLOT=38 boundary (src) / Second phrase switch glitch at 2×SLOT (src) / Final phrase switch glitch at 3×SLOT (src)
  GlitchCycle: [{ frame: 38, kind: 'impact' }, { frame: 76, kind: 'impact' }, { frame: 114, kind: 'impact' }],
  // Source: TEAR_IN 44 strips tear and jitter / Source: CUT 54 hard cut with exposure punch
  GlitchDisplace: [{ frame: 44, kind: 'whoosh' }, { frame: 54, kind: 'impact' }],
  // Fast gradient sweep fill FILL_START=12→30 (src) / First scheduled lightning flash at 33f (card)
  GradientWordSweep: [{ frame: 12, kind: 'whoosh' }, { frame: 33, kind: 'sparkle' }],
  // cond t0.71 condense glow peak, card's beat point / burst t0.13 text breaks into grain
  GrainDissolve: [{ frame: 42, kind: 'sparkle' }, { frame: 8, kind: 'whoosh' }],
  // Source: MORPH 48 one-frame hard cut into pill / Source: TYPE_START 8, '#shots' typed / Source: REVEAL 83 hard-cut reveal of finished page
  HashtagToPillMaterialize: [{ frame: 48, kind: 'impact' }, { frame: 8, kind: 'type' }, { frame: 83, kind: 'sparkle' }],
  // HITS_REAL[0]=30 first card slams, hit-stop / HITS_REAL[1]=60 second card slam, combo x2 / HITS_REAL[2]=90 third card slam, biggest damage
  HitCounter: [{ frame: 30, kind: 'impact' }, { frame: 60, kind: 'impact' }, { frame: 90, kind: 'impact' }],
  // Source: 66–96 color waves flip with white flash
  IconFieldColorize: [{ frame: 66, kind: 'sparkle' }],
  // FLIP_MID=46 logo springs open from thin line / FLIP_START=34 icon flips flat with ghosts / Amber cut slashes in along 45° at 53f
  IconFlipBloomLogo: [{ frame: 46, kind: 'sparkle' }, { frame: 34, kind: 'whoosh' }, { frame: 53, kind: 'whoosh' }],
  // IMPACT=22 card slams slot, ring, debris, shake / DROP0=16 six-frame ease-in slam begins / Shockwave hits neighbors at 25f, pushed outward
  ImpactBurstKit: [{ frame: 22, kind: 'impact' }, { frame: 16, kind: 'whoosh' }, { frame: 25, kind: 'impact' }],
  // Source: 14–22 ink drop falls with overshoot / Source: 20–98 ink bleed radius expands
  InkBleedReveal: [{ frame: 14, kind: 'impact' }, { frame: 20, kind: 'whoosh' }],
  // CLICK=20 send button press with flash / DROPS[0]=58 piece springs into slot ~66 / DROPS[2]=86 last piece lands ~94f
  InputMorphsIntoLogo: [{ frame: 20, kind: 'impact' }, { frame: 66, kind: 'impact' }, { frame: 94, kind: 'impact' }],
  // Five app icons pop same frame tIcon=52 (src) / Page flips 180° after 0.5s prewind; edge flash 21 (src) / Five light pipes connect tPipe=62 (src)
  IntegrationHubMap: [{ frame: 52, kind: 'impact' }, { frame: 15, kind: 'whoosh' }, { frame: 62, kind: 'sparkle' }],
  // Source: SW_START 32 foreground occluder sweeps past / Source: PRESS 24 Render button pressed / Source: 46–64 stamp springs into place
  InvisibleCut: [{ frame: 32, kind: 'whoosh' }, { frame: 24, kind: 'impact' }, { frame: 46, kind: 'impact' }],
  // Source: frame 35 hard jump to 1.6x with pulse / Source: frame 70 hard jump to 2.6x
  JumpCutPunchIn: [{ frame: 35, kind: 'impact' }, { frame: 70, kind: 'impact' }],
  // SNAP=20 card lands, shake and speed lines / T0=2 perspective swing-in from left
  KanadaPerspectiveSnap: [{ frame: 20, kind: 'impact' }, { frame: 2, kind: 'whoosh' }],
  // Lead word recedes, line slides after intro+hold 18f (src) / End crash zoom, last 12f (card)
  LeadWordZoomAssemble: [{ frame: 18, kind: 'whoosh' }, { frame: 72, kind: 'whoosh' }],
  // First letter hits floor, 4f + T_FALL 24 (src) / Collective snap upright SNAP=110 (src) / Last letter lands, start 40f + 24 (card)
  LetterDropPhysics: [{ frame: 28, kind: 'impact' }, { frame: 110, kind: 'impact' }, { frame: 64, kind: 'impact' }],
  // First letter locks with pulse, start+TRAVEL=45 (src) / Last letter locks, lastLock=69 (src) / Letters drift in from scattered seeds (src)
  LetterformDriftAssembly: [{ frame: 45, kind: 'impact' }, { frame: 69, kind: 'impact' }, { frame: 0, kind: 'whoosh' }],
  // Source: PUSH0 34 zoom through letter hole / Source: 76–86 takeover, page exposure flash
  LetterformZoom: [{ frame: 34, kind: 'whoosh' }, { frame: 76, kind: 'sparkle' }],
  // Source: START 16 + DUR 52, all strokes complete together
  LetterspaceMaterialize: [{ frame: 68, kind: 'sparkle' }],
  // Source: PEAK 52 light leak burns white, hidden cut / Source: 54–68 mode slider swipes to GOLDEN HOUR
  LightLeakBurn: [{ frame: 52, kind: 'sparkle' }, { frame: 54, kind: 'whoosh' }],
  // Source: 46–56 line shoots out past card edge / Source: 40f progress full, check springs in
  LineCarryTransition: [{ frame: 46, kind: 'whoosh' }, { frame: 40, kind: 'impact' }],
  // First menu item scales in, start 2+i·10f (card)
  ListReveal: [{ frame: 2, kind: 'whoosh' }],
  // First card lands, cue 6 + 22f flight (src) / Glaze shine sweeps stack 74→87 (src)
  ListStackPress: [{ frame: 28, kind: 'impact' }, { frame: 74, kind: 'sparkle' }],
  // Shrink lands t0.28, brake overshoot plus shockwave / Mark swaps in t0.24–0.32 with halo
  LogoShrinkWordmarkLockup: [{ frame: 37, kind: 'impact' }, { frame: 42, kind: 'sparkle' }],
  // Source: 57 hard freeze, light pulse fires / Source: TAKEOFF 9, card catapults spinning / Source: 0–9 star glint flash
  MagicianCardFlourish: [{ frame: 57, kind: 'impact' }, { frame: 9, kind: 'whoosh' }, { frame: 0, kind: 'sparkle' }],
  // Marker underline stroke f32–42 (card)
  MarkerUnderlineTitle: [{ frame: 32, kind: 'whoosh' }],
  // Source: 56–92 tiles reshuffle grid to mosaic / Source: 132–176 tiles fan into cascade / Source: T_AB 52 control pill snaps to Mosaic
  MosaicReframe: [{ frame: 56, kind: 'whoosh' }, { frame: 132, kind: 'whoosh' }, { frame: 52, kind: 'impact' }],
  // Hero card lifts, ring/In focus badge ramp at 128
  MultiplaneReal: [{ frame: 128, kind: 'sparkle' }],
  // f12 ignition, needles whip full 270° arc
  NeedleSweepSelftest: [{ frame: 12, kind: 'whoosh' }],
  // Neon heads meet, impact-point flash at 21 (src) / Neon heads race around frame from 2f (src) / First UI pieces land at 54f (card)
  NeonFrameForerun: [{ frame: 21, kind: 'sparkle' }, { frame: 2, kind: 'whoosh' }, { frame: 54, kind: 'impact' }],
  // All elements land together LAND t=0.52 (src) / Neon frame traces in 0–14f (src) / All elements start falling at LAND−FALL (src)
  NeonFrameForerunOrbit: [{ frame: 72, kind: 'impact' }, { frame: 0, kind: 'whoosh' }, { frame: 31, kind: 'whoosh' }],
  // Rows ignite with flicker at 0/5/10f / Power-down flicker row by row from 124f
  NeonTripleMarquee: [{ frame: 0, kind: 'sparkle' }, { frame: 124, kind: 'sparkle' }],
  // LIT_B=48 line lands, node lights, orb surge / LIT_C=82 node C lights with shock ring / Line 1 A→B flies out 22–48
  OrbFlylineRelay: [{ frame: 48, kind: 'impact' }, { frame: 82, kind: 'impact' }, { frame: 22, kind: 'whoosh' }],
  // Source: 50–64 highlighter block springs across title / Source: 0–24 ring snaps open 0.62→full
  OrbitRingTitleOpen: [{ frame: 50, kind: 'whoosh' }, { frame: 0, kind: 'whoosh' }],
  // Gaussian spike peak SC written at f57 (46+88/8)
  OscilloscopeStreamV2: [{ frame: 57, kind: 'impact' }],
  // Hard-cut fill POP=54; card demands short hit / Outline word snaps 3.2→1 scale from 2f (card)
  OutlineWordFill: [{ frame: 54, kind: 'impact' }, { frame: 2, kind: 'whoosh' }],
  // Logo stamp at 38f; card: impact-deep-whoosh on stamp / Rule grows 58–70f; card: sparkle on rule / Nine elements fly in from cue 4
  OutroGroupPhotoLaunch: [{ frame: 38, kind: 'impact' }, { frame: 58, kind: 'sparkle' }, { frame: 4, kind: 'whoosh' }],
  // DROP_END=86 dive lands page full-screen / DROP=58 camera dives into chosen card
  OverheadTabletopDrop: [{ frame: 86, kind: 'impact' }, { frame: 58, kind: 'whoosh' }],
  // Card/source: 61–95 dark ripple bursts from point / Source: ENTER 46, enter key pressed / Source: 24–37 typing d-a-r-k
  PaletteThemeRipple: [{ frame: 61, kind: 'whoosh' }, { frame: 46, kind: 'impact' }, { frame: 24, kind: 'type' }],
  // Source: ~104–112 three cards land with squash bounce / Source: PRESS 52, Add-to-board button pressed / Source: LIFT_AT 56/62/68, rows fly along arc
  PanelToCanvasMaterialize: [{ frame: 104, kind: 'impact' }, { frame: 52, kind: 'impact' }, { frame: 56, kind: 'whoosh' }],
  // Source: F1 30 first camera flash freeze / Source: F2 52 second flash, card crop / Source: F3 70 third flash, Take 1 close-up
  PaparazziFlash: [{ frame: 30, kind: 'sparkle' }, { frame: 52, kind: 'sparkle' }, { frame: 70, kind: 'sparkle' }],
  // Card entrance swoosh; first word delay 4f (card)
  PaperTitleCard: [{ frame: 4, kind: 'whoosh' }],
  // Source: first outQuint snap lands (~t 0.05+0.18·9/14) / Source: second picker step snaps into pill / Source: third picker step snaps into pill
  PickerCarouselFeatureCycle: [{ frame: 18, kind: 'impact' }, { frame: 37, kind: 'impact' }, { frame: 56, kind: 'impact' }],
  // First pill swap lands, t 0.25+0.12 (src) / Second swap lands, t 0.47+0.12 (src) / Third swap lands, t 0.69+0.12 (src)
  PillChipSlotCycleHandled: [{ frame: 55, kind: 'impact' }, { frame: 88, kind: 'impact' }, { frame: 121, kind: 'impact' }],
  // Pill swap settles, INTRO+BEAT+SWAP=41 (src) / Next pill swap settles, beat 21f later (src) / Third pill swap settles at 83 (src)
  PillSlotCycle: [{ frame: 41, kind: 'impact' }, { frame: 62, kind: 'impact' }, { frame: 83, kind: 'impact' }],
  // Source: 26–66 card zooms into fullscreen portal
  PortalWipeV2: [{ frame: 26, kind: 'whoosh' }],
  // Price struck through PRICE_DROP=62, Free springs in (src) / Marker highlight swipes at f86 (card) / Button fill sweeps left to right f116 (card)
  ProductCardProgressiveAssemble: [{ frame: 62, kind: 'impact' }, { frame: 86, kind: 'whoosh' }, { frame: 116, kind: 'whoosh' }],
  // Fast out-cubic pull-back scale 2.2→0.62 starts f0
  PullBackIsolation: [{ frame: 0, kind: 'whoosh' }],
  // Source: TR 37–47 whip push-in 1→1.85 / Source: BR 25 click on Approve / Source: 0–40 address bar and command typing
  QuadSplitParallelScenes: [{ frame: 37, kind: 'whoosh' }, { frame: 25, kind: 'impact' }, { frame: 0, kind: 'type' }],
  // Left chip spring pop at 37f / Right chip spring pop at 67f / Phone rises 90px snappy 0–26f
  RadialRipplePhoneChips: [{ frame: 37, kind: 'impact' }, { frame: 67, kind: 'impact' }, { frame: 0, kind: 'whoosh' }],
  // Second wave peak glow hard-switch, t≈0.69 (src) / First wave spreads from center at t=0 (src)
  RadialWave: [{ frame: 79, kind: 'sparkle' }, { frame: 0, kind: 'whoosh' }],
  // Card lands with squash at e=0, PER=12 (src) / Next card lands, 12f beat (src) / Third card lands, 12f beat (src)
  ResearchCardStackScroll: [{ frame: 0, kind: 'impact' }, { frame: 12, kind: 'impact' }, { frame: 24, kind: 'impact' }],
  // LOCK_END=46 brackets snap shut, white flash / FLY_IN=14 brackets fly in from offscreen
  ReticleLockOn: [{ frame: 46, kind: 'impact' }, { frame: 14, kind: 'whoosh' }],
  // HIT=28 title slams in, plates split / SNAP=72 hard register snap plus stamp / Title ease-in flies in from right 20–28
  RisoMisregistrationHit: [{ frame: 28, kind: 'impact' }, { frame: 72, kind: 'impact' }, { frame: 20, kind: 'whoosh' }],
  // First row flies in CUES[0]=12; transition-soft (card) / Last row lands, accent seam flash (card)
  RowEmbed: [{ frame: 12, kind: 'whoosh' }, { frame: 58, kind: 'impact' }],
  // Source: SWITCH 48 impact frame, inverted with speed lines / Source: 50–68 sprint dash with speed lines / Source: SETTLE 74 landing squash
  SakugaTimingShift: [{ frame: 48, kind: 'impact' }, { frame: 50, kind: 'whoosh' }, { frame: 74, kind: 'impact' }],
  // Corner brackets snap into place t≈0.055 / Scan pass 1 begins t0.17 of five sweeps
  ScanBracketSweep: [{ frame: 8, kind: 'impact' }, { frame: 25, kind: 'whoosh' }],
  // H1 bbox triggers ~47f, brackets lock, focus flash / Label typed out ft+5 at ~2.2 chars/frame / LOGO trigger ~19f, first bracket lock
  ScanlineAnnotateFocus: [{ frame: 47, kind: 'impact' }, { frame: 52, kind: 'type' }, { frame: 19, kind: 'impact' }],
  // H1 lands ~54f as scanline crosses slot / NAV lands ~19f, first snap-in / MEDIA card lands ~75f with corner flash
  ScanlineAssembleFlyin: [{ frame: 54, kind: 'impact' }, { frame: 19, kind: 'impact' }, { frame: 75, kind: 'impact' }],
  // IMPACT=15 slam with ring, shards, shake, flash / SLAM0=9 card drops from lens / Score digits second landing at 18f/21f
  ScoreSlam: [{ frame: 15, kind: 'impact' }, { frame: 9, kind: 'whoosh' }, { frame: 18, kind: 'impact' }],
  // Source: CLICK 48 cursor presses control / Source: SLIDE 52–60 thumb slides left to right
  SegmentedThumbHero: [{ frame: 48, kind: 'impact' }, { frame: 52, kind: 'whoosh' }],
  // SWEEP_START=58 highlight band sweeps metal card
  SheenSweepRetry: [{ frame: 58, kind: 'sparkle' }],
  // Letters rise from cut line, START=12 (src) / First letter overshoot settle at START+RISE (src)
  SplitTextStagger: [{ frame: 12, kind: 'whoosh' }, { frame: 26, kind: 'impact' }],
  // Source: f2–6 stage light slams on / Source: 142 card touches down, landing light ring / Source: 68–82 rim light beam lap1, fast bright
  SpotlightHeroCard: [{ frame: 2, kind: 'impact' }, { frame: 142, kind: 'impact' }, { frame: 68, kind: 'sparkle' }],
  // Iris opens 121–141, title fully lit / Lamp tungsten flicker turns on at 4–10f
  SpotlightSweepReveal: [{ frame: 121, kind: 'sparkle' }, { frame: 4, kind: 'sparkle' }],
  // Source: 105 reveal, power surge and bloom / Source: 86/93/99 key segments drop in / Source: third key segment P bowl lands
  StrokeSegmentBuild: [{ frame: 105, kind: 'sparkle' }, { frame: 86, kind: 'impact' }, { frame: 99, kind: 'impact' }],
  // Sprint ends 83, spring brake overshoot 'clang' / Tape sprint 61–83 at ~100px/f
  TapeScrollFixedPointer: [{ frame: 83, kind: 'impact' }, { frame: 61, kind: 'whoosh' }],
  // TYPE_AT[0]=8 typing motion-studio init / FLY [62,92] camera flight to window 2 / ~220 READY title pops with bloom, card
  Terminal3D: [{ frame: 8, kind: 'type' }, { frame: 62, kind: 'whoosh' }, { frame: 220, kind: 'sparkle' }],
  // Source: 104–128 exponential dive into letter mask
  TextAsMask: [{ frame: 104, kind: 'whoosh' }],
  // Single converge slide starts LAST_START+10 = 100 (src) / Glow ramps as converge locks, cvT 30 (src) / Machine-rhythm word hard cuts begin START=8 (src)
  TextColumnConverge: [{ frame: 100, kind: 'whoosh' }, { frame: 130, kind: 'sparkle' }, { frame: 8, kind: 'type' }],
  // Text races along curve T0=4, 60f travel (src) / Head-dot pulse at curve top, T0+TRAVEL+2 (src) / Letters lift into title after 8f hold (src)
  TextOnPath: [{ frame: 4, kind: 'whoosh' }, { frame: 66, kind: 'sparkle' }, { frame: 72, kind: 'whoosh' }],
  // Source: CLICK 8 pointer presses, knob springs right / Source: SWEEP0 14, night edge sweeps across frame / Source: LIGHTS 76, UI lights switch on
  ThemeSweepToggle: [{ frame: 8, kind: 'impact' }, { frame: 14, kind: 'whoosh' }, { frame: 76, kind: 'sparkle' }],
  // Fast tilt-up 20–60, fastest frames get motion blur / Chart endpoint glow lights at 80f per source
  TiltReveal: [{ frame: 28, kind: 'whoosh' }, { frame: 80, kind: 'sparkle' }],
  // TRAVEL_END=104 hard stop plus 1.28x push-in / TRAVEL_START=12 fast timeline travel begins
  TimelineTravel: [{ frame: 104, kind: 'impact' }, { frame: 12, kind: 'whoosh' }],
  // Title A demotes to label, demote=36 (src) / Title B demotes to label, demote=166 (src) / Red period overshoot pop, reveal+10 (src)
  TitleDemoteToLabel: [{ frame: 36, kind: 'whoosh' }, { frame: 166, kind: 'whoosh' }, { frame: 10, kind: 'impact' }],
  // Source: CUT_3 18 punch-in 2.2x close-up cut / Source: CUT_2 9 hard speed cut / Source: CUT_1 0 first speed cut
  TrailerBumper: [{ frame: 18, kind: 'whoosh' }, { frame: 9, kind: 'impact' }, { frame: 0, kind: 'impact' }],
  // Source: CLICK 58 ripple click confirms target card / Source: TYPE_START 10, 3f per char typing / Source: FILTER_START 42, target card slides to slot
  TypeAndFilter: [{ frame: 58, kind: 'impact' }, { frame: 10, kind: 'type' }, { frame: 42, kind: 'whoosh' }],
  // Fast retype of selling words RS=68 (src) / First typing pass starts T1=2, 2f/char (src) / Backspace delete starts DS=48 (src)
  TypewriterErrorRetype: [{ frame: 68, kind: 'type' }, { frame: 2, kind: 'type' }, { frame: 48, kind: 'type' }],
  // CLICK=34 Publish button pressed / Layers evaporate from CLICK+4, staggered 4f / LOGO_IN=CLICK+62 wordmark springs in
  UiStripAwayOutro: [{ frame: 34, kind: 'impact' }, { frame: 38, kind: 'whoosh' }, { frame: 96, kind: 'sparkle' }],
  // M1=24 dots swarm into three clusters / M2=62 dots regroup into bars / M3=100 dots sweep into numbers
  UnitDotSwarmRegroupV2: [{ frame: 24, kind: 'whoosh' }, { frame: 62, kind: 'whoosh' }, { frame: 100, kind: 'whoosh' }],
  // Bars stagger rise from t=0.06 (src) / Center-out pulse wave at t=0.56 (src)
  ValueStaggerGradient: [{ frame: 9, kind: 'whoosh' }, { frame: 83, kind: 'sparkle' }],
  // Source: IMPACT 28 halves collide, flash and shake / Source: RUSH 18 halves rush in ease-in
  VersusSlam: [{ frame: 28, kind: 'impact' }, { frame: 18, kind: 'whoosh' }],
  // First word roll lands, t 0.16+0.11 (src) / Second roll lands, t 0.36+0.11 (src) / Third roll lands, t 0.56+0.11 (src)
  VerticalWordRollBlurCycle: [{ frame: 40, kind: 'impact' }, { frame: 70, kind: 'impact' }, { frame: 100, kind: 'impact' }],
  // Source: 126 submit button press, waveform collapses / Source: 128–150 transcript flies up into bubble
  VoiceWaveformLive: [{ frame: 126, kind: 'impact' }, { frame: 128, kind: 'whoosh' }],
  // Source: 24–36 full-speed whip past cards / Source: brake tail ends 84, counter clicks at 09
  WhipBrakeReal: [{ frame: 24, kind: 'whoosh' }, { frame: 84, kind: 'impact' }],
  // Source: WHITE 50 full white flash scene change / Source: FLASH0 44 radial white burst expands
  WhiteFlashLogoSimplifyCut: [{ frame: 50, kind: 'sparkle' }, { frame: 44, kind: 'whoosh' }],
  // Solid layer wipe with glowing scanline 88–118f (card) / Blueprint lines start drawing at 20f (card)
  WireframeDrawOn: [{ frame: 88, kind: 'sparkle' }, { frame: 20, kind: 'whoosh' }],
  // Filmstrip rolls one card, SWITCHES[1]=66 (src) / Final filmstrip roll SWITCHES[2]=114 (src) / First filmstrip roll SWITCHES[0]=16 (src)
  WordRelayFilmstrip: [{ frame: 66, kind: 'whoosh' }, { frame: 114, kind: 'whoosh' }, { frame: 16, kind: 'whoosh' }],
  // Stronger whites out with bloom pulse 146–158f (card) / Tighter word enters at 56f (card) / Stronger word enters at 116f (card)
  WordRelayGeometry: [{ frame: 146, kind: 'sparkle' }, { frame: 56, kind: 'whoosh' }, { frame: 116, kind: 'whoosh' }],
};
