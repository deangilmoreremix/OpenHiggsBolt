/**
 * Long-form content for the upgrade pricing pop-up, one entry per product in `upgradePricing.ts`.
 *
 * Written in the same plain, concrete style as the studio demo pages: what each part does, where you find it and
 * why you would use it. Every statement comes from the product's studio guide (src/data/askKb/*.json) and the
 * demo walkthroughs. No testimonials, results, counts of users or scarcity claims. Where something depends on
 * your own accounts or keys, it says so under "Good to know".
 */

export type UpgradeContentItem = { name: string; text: string };
export type UpgradeContentGroup = { title: string; blurb?: string; items: UpgradeContentItem[] };

export type UpgradeContent = {
  /** Opening paragraphs: what it is and what it does. */
  intro: string[];
  /** Who it suits, one line each. */
  forYou: string[];
  /** Every feature, grouped by what you are trying to do. */
  groups: UpgradeContentGroup[];
  /** The path from opening it to a first result. */
  steps: UpgradeContentItem[];
  /** Concrete ways people use it. */
  useCases: UpgradeContentItem[];
  faqs: { q: string; a: string }[];
  /** Honest limits and requirements. */
  goodToKnow: string[];
};

export const UPGRADE_CONTENT: Record<string, UpgradeContent> = {
  'go-viral': {
    intro: [
      'GO-Viral is a feed of AI image and video prompts that already work. Each prompt is collected from a public post on X and shown as a card with a preview, the full prompt text, the model it suits, the author and a link back to the original post.',
      'You do not have to guess what to write. Search or filter the feed, open a card you like and copy the prompt, or send it straight into a creation studio with one click so the settings come across with it. GO-Viral is also known as Smart Video Viral, and one payment covers it.',
    ],
    forYou: [
      'Anyone who does not know what prompt to write and wants proven examples to start from.',
      'Creators who want to recreate the look of a trending video or image style.',
      'Agencies who want to adapt a viral concept for a client business.',
      'Teams that want a searchable library of prompts to learn from and reuse.',
    ],
    groups: [
      {
        title: 'Find the right prompt',
        blurb: 'Thousands of prompts, narrowed down in a few clicks.',
        items: [
          { name: 'Search', text: 'Type in the search box to match prompt titles, prompt text, tags and authors. Press / to jump to the box from anywhere on the page.' },
          { name: 'Filters and sorting', text: 'Combine All, Images or Videos with the Category, Model and Sort lists. Sort by Newest First, Most Popular or Most Likes.' },
          { name: '15 categories', text: 'Animation, Architecture, Camera Moves, Character, Cinematic, Food & Drink, Illustration 3D, Nature, Photography, Poster Design, Product Ads, Product Brand, Travel, UGC and UI Graphics.' },
          { name: 'Trending, Categories and Providers rails', text: 'Three scrolling rows above the feed. Trending shows the 20 prompts with the most likes plus reposts; click a card and the feed scrolls to it.' },
          { name: 'Live counters and trending preview', text: 'The top of the page counts prompts, videos, images and providers, and a trending preview changes by itself every few seconds.' },
        ],
      },
      {
        title: 'Use a prompt',
        blurb: 'From seeing it to making it, without retyping anything.',
        items: [
          { name: 'Copy Prompt', text: 'Copies the full prompt to your clipboard so you can paste it into any studio.' },
          { name: 'Create This Style', text: 'Opens a creation studio with the prompt filled in. Video prompts open Video Studio and image prompts open Image Studio. When the prompt has them, the model, aspect ratio, duration and audio setting are passed along too.' },
          { name: 'Personalize This Demo', text: 'Opens a dialog that adapts a viral demo for a specific business, so you can show a client their own version.' },
          { name: 'View Full Prompt', text: 'Long prompts open in a detail viewer with the title, full prompt, model, author, category, date and tags. A video prompt plays next to its text.' },
          { name: 'Source link', text: 'Every card links to the original post on X, so you can see who made it and how people reacted.' },
          { name: 'Video preview and detail viewer', text: 'Video cards play in place. The detail viewer adds Improve Picture, captions, zoom, frame stepping, a mini-player and frame capture.' },
        ],
      },
      {
        title: 'Stay in control',
        items: [
          { name: 'Exclude Chinese toggle', text: 'Hides prompts marked as Chinese language. It is on by default, and the count line shows how many were hidden.' },
          { name: 'Export as JSON', text: 'Download the currently filtered list as a JSON file.' },
          { name: 'Automatic refresh', text: 'The feed refreshes itself every 5 minutes while the page is open, or whenever you press the refresh button.' },
          { name: 'Keyboard shortcuts', text: '/ focuses search, r refreshes and c toggles Chinese content. They are off while you type in a box.' },
          { name: 'Made for small screens', text: 'On a phone, Filters opens a bottom sheet with media type, category, model, sort and the language toggle.' },
        ],
      },
    ],
    steps: [
      { name: 'Browse or search the feed', text: 'Start from Trending, or search for a subject such as sneaker or rain.' },
      { name: 'Filter it down', text: 'Pick media type, category, model and sort order until a handful of prompts are left.' },
      { name: 'Open a card', text: 'Read the full prompt, see the model and check the source post.' },
      { name: 'Copy it or click Create This Style', text: 'Generate in the studio that opens, or paste the prompt into the studio you already use.' },
      { name: 'Optional: personalize and export', text: 'Adapt a demo for a client business, or export the list as JSON.' },
    ],
    useCases: [
      { name: 'Prompt inspiration for beginners', text: 'Browse Trending, read what a good prompt looks like, then copy it and adapt it in your own studio.' },
      { name: 'Recreate a trending video style', text: 'Click Videos, sort by Most Popular, open a card you like and click Create This Style to start in Video Studio.' },
      { name: 'Pitch a client with their own version', text: 'Find a concept that suits the client, use Personalize This Demo and show it before you quote.' },
    ],
    faqs: [
      { q: 'Does it cost credits to browse?', a: 'No. Browsing, copying and exporting prompts does not generate anything. Generating in a studio uses that studio’s credits.' },
      { q: 'Where do the prompts come from?', a: 'They are collected from public posts on X and shown with the author and a link to the source.' },
      { q: 'Can I use a prompt in any studio?', a: 'Yes. Copy it and paste it anywhere, or use Create This Style to send it to Image Studio or Video Studio.' },
      { q: 'Do I need an API key to browse?', a: 'No. Browsing does not use your key. Generation happens in the studio you open the prompt in.' },
      { q: 'How often does the feed update?', a: 'Automatically every 5 minutes while the page is open, or when you click refresh.' },
      { q: 'Can I export prompts?', a: 'Yes, as a JSON file of the list you have filtered.' },
    ],
    goodToKnow: [
      'GO-Viral shows prompts. It does not generate images or videos itself; you generate in the studio you open the prompt in.',
      'What appears depends on the sources the feed reads from and on the media hosts being reachable.',
      'Export is JSON only.',
    ],
  },

  'smart-warmup': {
    intro: [
      'SmartWarmupAI is a full email outreach dashboard built around one idea: land in the inbox, not the spam folder. Connect your own mailboxes, warm them up automatically, then run campaigns, handle replies and track deliverability from the same place.',
      'It is an add-on to SmartVideo GO and signs you in with your SmartVideo account, so there is no separate login. Warm-up sends natural-looking email between participating mailboxes and records where it lands, so you can spot delivery problems before you send cold outreach.',
    ],
    forYou: [
      'Anyone about to send cold email from a new mailbox or domain.',
      'Agencies running outreach for several clients from their mailboxes.',
      'Sales teams who want warm-up, campaigns, inbox and CRM in one dashboard.',
      'Anyone who wants to see inbox, spam, bounce and complaint rates per mailbox.',
    ],
    groups: [
      {
        title: 'Connect and warm up your mailboxes',
        items: [
          { name: 'Connect mailboxes', text: 'Add Google (sign in, app password or Workspace domain grant), Microsoft (whole organization or one mailbox) or any other mailbox over SMTP / IMAP, or import mailboxes in bulk. Filters show which are Healthy, Warming or Need attention.' },
          { name: 'Invite client to connect', text: 'Send a client a link so they connect their own mailbox, without you handling their sign-in.' },
          { name: 'Automatic warm-up', text: 'Open a mailbox, go to its Warmup tab and click Start warmup. Pause keeps the ramp history, and you can start several mailboxes at once from the list.' },
          { name: 'Ramp configuration', text: 'Set the starting volume, daily increase, maximum volume and reply rate. The Help guide’s default starts at 10 emails a day and rises by 1 a day to 40.' },
          { name: 'Sending window and days', text: 'Choose the start and end time, and Every day, Weekdays, Follow sending plan or single days.' },
          { name: 'Where warm-up mail goes', text: 'Keep it in its own folder, leave it in the inbox or archive it.' },
          { name: 'Domain checks', text: 'The mailbox drawer checks SPF, DKIM and DMARC, and shows warm-up today, reply target, days warming and warm-up reputation.' },
        ],
      },
      {
        title: 'Run campaigns',
        items: [
          { name: 'Campaigns and sequences', text: 'Name a campaign, choose a lead list or import a CSV, write the email steps and set when they send. Add steps and turn on Stop on reply so nobody gets a follow-up after answering.' },
          { name: 'Contacts', text: 'Import a file in four steps (upload, map columns, review, import), sync a sheet, or add people by hand. Use segments, labels and a suppression list.' },
          { name: 'Lead finder', text: 'Search a category or type what you want on a map, then search this area or draw a rectangle, circle or shape to search inside it.' },
          { name: 'Templates and Forms', text: 'Keep reusable subjects and bodies for cold opens, follow-ups and replies, and create hosted lead-capture forms you can embed.' },
        ],
      },
      {
        title: 'Handle replies and deals',
        items: [
          { name: 'Inbox', text: 'Replies from every mailbox in one place, with views for Action required, Hot leads, Needs a reply, Follow up, Declined and Automated, plus Drafts, Sent, Archive, Spam and Trash.' },
          { name: 'CRM', text: 'Pipelines are the stages a deal moves through. Deals, Tasks and Meetings / Calls keep each conversation and its next step together.' },
          { name: 'Automations', text: 'Pick a trigger, such as a meeting being booked, and connect what happens next: ping Slack, create a deal, push to your CRM or fire a webhook.' },
          { name: 'Integrations', text: 'Connect the tools your team already uses, including HubSpot, Salesforce, Pipedrive, Apollo and Clay.' },
        ],
      },
      {
        title: 'Measure and protect deliverability',
        items: [
          { name: 'Analytics', text: 'Emails sent, open rate and reply rate over a period you choose.' },
          { name: 'Deliverability', text: 'Inbox, spam, bounce and complaint rates for each mailbox and campaign.' },
          { name: 'Placement tests', text: 'Send test copies to seed inboxes to see where your mail lands before a real send.' },
          { name: 'Reports', text: 'Share campaign results with clients by link or by email.' },
        ],
      },
      {
        title: 'Run it as a team',
        items: [
          { name: 'Settings', text: 'Profile, notifications and security, plus members, teams, roles and access, and workspace options.' },
          { name: 'API keys', text: 'For people allowed to manage them: active keys, requests, latency and recent calls.' },
          { name: 'Audit log', text: 'See the changes made in the workspace over the last 90 days, with filters.' },
          { name: 'Help', text: 'Guides for mailboxes, warm-up, campaigns, sequences, the inbox, contacts, CRM and deliverability, plus articles on cold email rules, SPF, DKIM and DMARC.' },
        ],
      },
    ],
    steps: [
      { name: 'Connect a mailbox', text: 'Click Add account and connect Google, Microsoft or SMTP / IMAP.' },
      { name: 'Start warm-up', text: 'Open the mailbox, go to Warmup and click Start warmup.' },
      { name: 'Add contacts', text: 'Import a CSV or add people one at a time.' },
      { name: 'Create and launch a campaign', text: 'Add your email steps, turn on Stop on reply and launch.' },
      { name: 'Reply in the Inbox', text: 'Work through Action required and Hot leads.' },
      { name: 'Review Analytics and Deliverability', text: 'Keep warm-up on once campaigns start.' },
    ],
    useCases: [
      { name: 'Warm up a new mailbox before cold outreach', text: 'Connect it, start warm-up and watch the health and placement figures before your first send.' },
      { name: 'Agency outreach for several clients', text: 'Use Invite client to connect, warm each mailbox, create a campaign per client and share results with Reports.' },
      { name: 'One dashboard for a small sales team', text: 'Run sequences, answer replies from the Inbox and track deals in the CRM without switching tools.' },
    ],
    faqs: [
      { q: 'How fast does warm-up ramp up?', a: 'By default it starts at 10 emails a day and rises by 1 a day to 40, according to the Help guide. You can change this in Ramp configuration on the mailbox’s Warmup tab.' },
      { q: 'Do I need a separate login?', a: 'No. The dashboard signs you in with your SmartVideo account.' },
      { q: 'Can I connect my own Gmail or Outlook?', a: 'Yes. Open Accounts, click Add account and choose Google, Microsoft or Other (SMTP / IMAP).' },
      { q: 'Can my clients connect their own mailboxes?', a: 'Yes. Use Invite client to connect to send them a link.' },
      { q: 'Does it work with my CRM?', a: 'Integrations lists HubSpot, Salesforce, Pipedrive, Apollo and Clay, and Automations can push to your CRM.' },
      { q: 'Is it included with SmartVideo GO?', a: 'No. It is an add-on, sold separately.' },
    ],
    goodToKnow: [
      'Warm-up does not guarantee inbox placement. It helps you see and improve how your mailboxes are treated.',
      'You connect your own mailboxes and domains. Results depend on their sending history and settings.',
      'After a quiet period the dashboard can take up to a minute to start.',
    ],
  },

  'video-outreach': {
    intro: [
      'Video Outreach lets you record one video and send a personal version of it to everyone on your list. Each contact gets a link to a page with their name in the greeting, your message, your video and your booking button, and you see who watched and who clicked.',
      'The whole campaign runs in six steps without opening a video editor: record, add an AI intro, design the page, add your prospects, generate, then share. The recorder, captions, editing tools and thumbnail designer are built in.',
    ],
    forYou: [
      'Sales reps and founders who want a personal video for every prospect without recording each one.',
      'Agencies and freelancers pitching local businesses with a video that shows their own website.',
      'Anyone who wants to know who watched, how far they watched and who clicked.',
      'Teams that send from their own mailbox and want the video, page and tracking handled for them.',
    ],
    groups: [
      {
        title: '1. Record your video',
        items: [
          { name: 'Recorder', text: 'Record Screen, Camera, Screen + Camera (a round camera bubble over your screen) or Audio, with a 3-2-1 countdown and a live level meter. Or upload a video you already have.' },
          { name: 'Camera effects', text: 'Blur the background or swap it for Office, Studio, Gradient or your own image. Touch-up softens skin and Mirror flips the camera.' },
          { name: 'Script and teleprompter', text: 'Write your script in the Script card, or let Write with AI draft it from who it is for and what you want to say, in the language you pick.' },
          { name: 'Draw, spotlight and float controls', text: 'While recording your screen, draw with Pen, Arrow or Box, make your camera big in the middle with Spotlight, and use a small always-on-top window for pause and stop in browsers that support it.' },
          { name: 'Audio settings', text: 'Pick your microphone, watch the level, and use noise suppression, echo cancellation and automatic volume. You can include your computer’s sound when sharing a screen or tab.' },
          { name: 'Browser check', text: 'Checks the page, camera, microphone, video format and permissions before you record, so a blocked camera is found early.' },
        ],
      },
      {
        title: '2. Edit and polish',
        items: [
          { name: 'Edit the video', text: 'Set start and end, cut sections out, combine a clip before or after as an intro or a demo, and remove silences while keeping the pause at the start for the greeting. Edits always come from your original recording, so you can change them again.' },
          { name: 'Captions and transcript', text: 'Make captions in your browser, click a line to fix it, search the transcript, and download .srt, .vtt and .txt. Add a translation in another language.' },
          { name: 'Text, graphics and stickers', text: 'Add text with {{firstname}} or {{company}}, name straps, logos, pictures and stickers, and save them as presets for the next video.' },
          { name: 'B-roll and backgrounds', text: 'Add B-roll, including their own website. Put each contact’s own picture, or a map of their address, behind your camera bubble, or use a profile card with their name, job title, company and LinkedIn address.' },
          { name: 'Export presets', text: 'Suggested Light, Balanced or Best quality for your device, plus a Portrait 4:5 option.' },
        ],
      },
      {
        title: '3. Your voice and greeting',
        items: [
          { name: 'Clone your own voice', text: 'Tick “This is my own voice”, then clone from your recording or a short voice sample. Contacts hear the greeting in your voice. You can also choose a stock voice.' },
          { name: 'Greeting with variables', text: 'Write the greeting, for example “Hi {{firstname}}!”, and choose what to say when a first name is missing: “there” or “friend”.' },
          { name: 'Output language', text: 'Choose the language the greeting is spoken in, and translate the greeting, page and email while keeping the {{tokens}}.' },
          { name: 'Lip-sync the greeting', text: 'The first seconds of your recording are lip-synced to each contact’s greeting, so your mouth says their name.' },
          { name: 'Check the personal fields', text: 'Before the first generate, every {{token}} you use in the greeting, page, email and thumbnail text is checked against every prospect.' },
        ],
      },
      {
        title: '4. The landing page',
        items: [
          { name: 'Header and message', text: 'Set the header and message with {{firstname}} and {{company}}, and what to say if the company is missing. A live preview shows how it reads for a sample contact.' },
          { name: '33 landing page designs', text: 'Pick one of your designs or a plain video page, and open the visual editor with your recording in the video.' },
          { name: 'Booking button and calendar', text: 'Add a call-to-action with your booking link, and optionally show your calendar under the video so contacts book without leaving the page.' },
          { name: 'Free suggestions', text: 'Ready-made wording for the header, message (introduction, demo or follow-up) and button.' },
          { name: 'Button text test', text: 'Test two button wordings. Each viewer sees one at random and the page records which gets clicked.' },
          { name: 'Talk live', text: 'Turn on “Let prospects call me live” and they can start a call from the page while you are available.' },
        ],
      },
      {
        title: '5. Your prospects',
        items: [
          { name: 'Import a CSV', text: 'Match your columns (first name, last name, email, company, website), or download a template. Add people one at a time, from Lead Finder, or from your phone’s contacts in Chrome on Android.' },
          { name: 'Check your list', text: 'Counts duplicates, unusual emails, websites that do not look right and contacts without a first name before you generate.' },
          { name: 'Check websites', text: 'Captures every prospect’s website and shows each status: ready, error or no website. Social profile links work as the website column too.' },
          { name: 'Research card', text: 'Pulls details from each prospect’s own pages. Nothing is used in a script, message, thumbnail or page until you approve or type it.' },
          { name: 'Up to 500 contacts per campaign', text: 'Reuse the same video for a new list with New prospects, same video.' },
        ],
      },
      {
        title: '6. Generate and share',
        items: [
          { name: 'Generate campaign', text: 'Voices each contact’s greeting, publishes the video page and lists a personal link for every prospect, with the exact line each one hears.' },
          { name: 'Email and thumbnails', text: 'Choose an animated GIF or still thumbnail, design it with a text overlay and name chips, and let Suggest best moments rank frames by sharpness and lighting.' },
          { name: 'Share from your own mailbox', text: 'Copy the link or email, open Gmail or Outlook, download a mail-merge .csv of links, or download one share pack (.zip) with links, QR codes and emails.' },
          { name: 'Per-contact MP4 and QR code', text: 'Render a contact’s video as an MP4, or give them a QR code of their personal link.' },
        ],
      },
      {
        title: '7. See who watched',
        items: [
          { name: 'Live alerts', text: 'The bell updates the moment a prospect starts watching, reaches 75% or clicks your button. Add email or Slack alerts and browser notifications.' },
          { name: 'Who to follow up first', text: 'Ranks prospects by what their pages recorded: form sent, button clicked, how much they watched.' },
          { name: 'Totals and watch depth', text: 'Campaigns, contacts, watched and button clicks, plus how many reached 25%, 50%, 75% and the end.' },
          { name: 'Campaign history', text: 'Search and sort your videos, open any campaign to see each contact’s views, plays and clicks, and open the video page again.' },
          { name: 'Needs attention and retries', text: 'If a website could not be captured or a lip-sync failed, it is listed with the reason so you can retry.' },
        ],
      },
    ],
    steps: [
      { name: 'Create Dynamic Video', text: 'On Videos, name the campaign and choose the kind: several variables, an AI greeting, or the same audio for everyone.' },
      { name: 'Record', text: 'Record or upload your video.' },
      { name: 'AI intro', text: 'Clone your voice or choose a stock voice and write the greeting with variable chips.' },
      { name: 'Page', text: 'Write the header and message, add your details and the booking button.' },
      { name: 'Prospects', text: 'Add a CSV, Lead Finder leads, or one contact at a time.' },
      { name: 'Generate and share', text: 'Generate, then send each prospect their link by email, Gmail or LinkedIn.' },
      { name: 'Follow up', text: 'Back on Videos, open any campaign and see who watched and clicked.' },
    ],
    useCases: [
      { name: 'Cold outreach', text: 'Record one 60-second video, set an AI greeting such as “Hi {{firstname}}, I made this for {{company}}!”, import a CSV of businesses with their websites and send each link from Gmail.' },
      { name: 'Follow up on who watched', text: 'Open the campaign, read Recent activity and Who to follow up first, then email the top prospects from your own mailbox.' },
      { name: 'Reuse a video for a new list', text: 'Open a saved campaign, add a new list with New prospects, same video, and generate again.' },
      { name: 'Prospect and send in one flow', text: 'Find prospects in Lead Finder, export them as CSV, record once in Video Outreach, import the CSV and send each personal link.' },
    ],
    faqs: [
      { q: 'Does it send the emails for me?', a: 'No. You send from your own mailbox using Copy email, Gmail, Outlook or a mail-merge .csv.' },
      { q: 'What does a contact without a name hear?', a: 'The fallback greeting you chose, for example “Hi there!”.' },
      { q: 'Can I clone someone else’s voice?', a: 'No. You must tick “This is my own voice” and only clone your own.' },
      { q: 'Do the editing tools cost anything?', a: 'No. Silence removal, color, background blur, captions, background removal, stickers and B-roll run in your browser. Only the AI voice and lip-sync use your own key.' },
      { q: 'Can I change my edits after applying them?', a: 'Yes. Edits are always made from your original recording, so you can change or remove any text, caption or graphic and apply again.' },
      { q: 'Do I need to refresh to see who is watching?', a: 'No. The bell and the Alerts card update the moment a prospect watches or clicks.' },
      { q: 'Can I record my computer’s sound?', a: 'Yes, in Screen or Screen + Camera. Turn on Include computer sound in the recorder settings.' },
      { q: 'Does the research card make things up or send anything?', a: 'No. It only uses details found on the prospect’s own pages that you approve or type, and it never sends anything by itself.' },
      { q: 'Is it included with every plan?', a: 'No. It is sold separately. Everyone can see a read-only sample; the purchase unlocks the working studio.' },
    ],
    goodToKnow: [
      'Voice cloning and per-contact greetings use your own MuAPI key and its credit.',
      'Up to 500 contacts per campaign.',
      'Contact details travel inside each personal link.',
      'Your in-progress draft and the last 30 generated campaigns are kept in this browser.',
      'Talk live works only while you have Video Outreach open and set to Available for live calls. Some strict company networks cannot connect, and the page then offers your booking button.',
      'Add from my contacts is only available in Chrome on Android.',
    ],
  },

  'smart-agent-sdr': {
    intro: [
      'SmartAgentSDR is an AI sales development app that opens inside SmartVideo. One workspace holds your lead database, enrichment, email, LinkedIn and WhatsApp outreach, an inbox where the AI drafts every reply, and a CRM to track each conversation to a close.',
      'There is no separate login. SmartVideo checks your account and signs you in to your own private workspace, so leads and campaigns are never shared between customers. The AI drafts; you approve. Nothing it writes as a reply is sent without you.',
    ],
    forYou: [
      'Founders and small teams who want one tool to find leads, contact them and track replies.',
      'Sales teams who want multi-step email, LinkedIn and WhatsApp sequences.',
      'Anyone who wants replies from several mailboxes in one inbox, with AI-drafted answers to approve.',
      'Anyone who wants a pipeline board and a queue of what needs attention today.',
    ],
    groups: [
      {
        title: 'Build your lead list',
        items: [
          { name: 'Leads database', text: 'People and their details in one searchable table, with filters, saved views and import from CSV or Excel. Enrichment can fill in missing details.' },
          { name: 'Companies', text: 'Groups your people by employer, with each company’s details and the contacts found there, so you can reach several people at one company without losing the thread.' },
          { name: 'Tables and enrichment', text: 'Build a spreadsheet-style table from your leads and add AI or lookup columns that enrich each row, such as a company summary or a verified email.' },
        ],
      },
      {
        title: 'Reach out on every channel',
        items: [
          { name: 'Email campaigns', text: 'Create a campaign, write or generate the steps, pick the leads and the sending mailboxes, and start it. Each campaign shows its own sends and replies.' },
          { name: 'LinkedIn campaigns', text: 'Run connection requests and messages as a sequence from a connected LinkedIn account.' },
          { name: 'WhatsApp campaigns', text: 'Send WhatsApp messages as a sequence to leads that have a phone number.' },
          { name: 'Follow-up sequences', text: 'Timed follow-up steps that stop when the lead replies.' },
          { name: 'Tasks', text: 'Manual follow-ups such as calls and manual messages appear with due dates, so nothing falls between automated steps.' },
        ],
      },
      {
        title: 'Reply and close',
        items: [
          { name: 'Email inbox', text: 'Replies from every connected mailbox arrive in one place, classified by what the person meant, with an AI-drafted reply you can edit and approve.' },
          { name: 'Action required queue', text: 'The replies and tasks that need a human decision, such as an AI-drafted reply waiting for approval or a positive reply to book.' },
          { name: 'Pipeline board', text: 'Deals sit in stage columns you can drag between, so a lead that replies moves toward a meeting and a close. Stages are yours to rename.' },
          { name: 'Analytics', text: 'Sends, opens, replies and meetings over time across channels, with the active campaigns beneath.' },
        ],
      },
      {
        title: 'Set it up once',
        items: [
          { name: 'Knowledge base', text: 'Add the facts about your offer, customers and tone. The AI uses them when it writes messages and replies.' },
          { name: 'Connect your mailboxes', text: 'Connect the mailboxes you send from. Sending limits and warm-up settings are per mailbox.' },
          { name: 'Private workspace', text: 'Each customer gets a separate workspace, opened with the SmartVideo account you already have.' },
          { name: 'SmartAgentSDR Help', text: 'A help site with guides for leads, campaigns, the inbox and settings, linked from the top right of the app.' },
        ],
      },
    ],
    steps: [
      { name: 'Connect a mailbox', text: 'In Settings, add the mailbox you send from.' },
      { name: 'Add what the AI should know', text: 'In Knowledge, describe your offer, customers and tone.' },
      { name: 'Import and enrich leads', text: 'Bring in a CSV or Excel file and fill in the gaps.' },
      { name: 'Create and start a campaign', text: 'Write or generate the steps and choose the leads and mailboxes.' },
      { name: 'Approve replies', text: 'Work through the Inbox and the Action required queue.' },
      { name: 'Move deals through the pipeline', text: 'Drag each lead toward a meeting and a close.' },
    ],
    useCases: [
      { name: 'Founder-led outbound', text: 'Import 50 leads, enrich them, start one campaign and answer each reply yourself from the Inbox.' },
      { name: 'Launch a first email campaign', text: 'Connect a mailbox, add facts to the Knowledge base, import a small list and create an email campaign.' },
      { name: 'Reach the same leads on more than one channel', text: 'Run email, LinkedIn and WhatsApp campaigns from one lead list, with sequence steps that stop when someone replies.' },
    ],
    faqs: [
      { q: 'Do I need a separate login?', a: 'No. SmartAgentSDR opens with your SmartVideo account, in your own private workspace.' },
      { q: 'Will the AI send messages on its own?', a: 'Drafted replies wait for your approval. Campaign steps send on the schedule you set.' },
      { q: 'Is my data shared with other customers?', a: 'No. Each customer has a separate workspace.' },
      { q: 'Does it send real email, LinkedIn and WhatsApp messages?', a: 'Yes, from the accounts you connect. The AI drafts replies and a person approves them before they are sent.' },
      { q: 'Can I try it before buying?', a: 'You can open the tab to see a locked preview of the real app with sample data.' },
      { q: 'Can my team share one workspace?', a: 'Not today. Each customer gets one private workspace and invitations are not offered.' },
    ],
    goodToKnow: [
      'It is sold separately and needs the SmartAgentSDR add-on on your account.',
      'Sending needs your own connected mailbox.',
      'LinkedIn and WhatsApp need account connections that depend on your provider setup.',
      'Numbers in Analytics only fill in once campaigns have sent real messages.',
    ],
  },

  'ai-apps': {
    intro: [
      'SmartVideo GO AI Apps is a collection of ready-made AI apps with their full source code and setup guides. Pay once, rebrand them, change the copy, set your own pricing and run them as your own products.',
      'You can search the collection, try any app’s live demo, read its deployment guide, open its source code and, where the app is published as a template, start a deploy to your own Vercel account. The Apps + Training package adds guided workshops.',
    ],
    forYou: [
      'People starting a software or reseller business who want finished apps to build on.',
      'Agencies who want to offer AI tools under their own brand.',
      'Builders who would rather customize working source code than start from nothing.',
      'Anyone who wants to try an app live before choosing it.',
    ],
    groups: [
      {
        title: 'The application collection',
        items: [
          { name: 'Search and categories', text: 'Search by app name, description or category, or filter by Image, Video, Business, Productivity, Audio, Creative, Real Estate, Design, Lifestyle and Marketing. A line shows how many apps match.' },
          { name: 'Try Live Demo', text: 'Opens the app’s hosted demo in a new tab, so you see it working before you decide. Apps without a hosted demo have no button.' },
          { name: 'Deployment Guide', text: 'Opens that app’s instructions in the Reseller Deployment Center, at the section for the app.' },
          { name: 'Source Code', text: 'Opens the app’s repository in a new tab.' },
          { name: 'Deploy on Vercel', text: 'Starts importing the repository into your own Vercel account, for apps that are published as deployable templates.' },
        ],
      },
      {
        title: 'Included in both packages',
        items: [
          { name: 'Every app in the reseller collection', text: 'The whole collection, not a selection.' },
          { name: 'Complete source code for each app', text: 'You get the code, so you can change anything.' },
          { name: 'Setup documentation and the Deployment Center guide', text: 'Step-by-step instructions for each app.' },
          { name: 'Shared Supabase setup and Vercel deployment flow', text: 'A common way to set up the database and deploy the apps.' },
          { name: 'Rebrand and set your own pricing', text: 'Change the copy and name, and charge what you choose.' },
        ],
      },
      {
        title: 'Added with Apps + Training',
        blurb: '$597 one time. Everything above, plus:',
        items: [
          { name: 'Instructor-led training', text: 'Guided training to build and launch.' },
          { name: 'Guided implementation lessons', text: 'Lessons for putting each app to work.' },
          { name: 'Reseller Setup Walkthrough', text: 'A guided course from setup to launch in the Reseller Academy.' },
          { name: 'Launch workshops per app', text: '“Learn How to Launch This App” opens that app’s workshop in the Reseller Academy.' },
          { name: 'Deployment walkthroughs in the Academy', text: 'Walkthroughs for deploying the apps.' },
        ],
      },
    ],
    steps: [
      { name: 'Choose your app', text: 'Browse the collection and try live demos.' },
      { name: 'Customize and build', text: 'Follow the app’s deployment guide, rebrand it and change the copy.' },
      { name: 'Launch your business', text: 'Deploy it and set your own pricing. Apps + Training adds the Reseller Setup Walkthrough.' },
    ],
    useCases: [
      { name: 'Start a reseller business', text: 'Pick an app, brand it and launch it for customers.' },
      { name: 'Offer an AI tool under your agency’s name', text: 'Take a ready-made app, change the branding and deploy it for a client.' },
      { name: 'Learn from working source code', text: 'Read a real app’s code and adapt it to your own idea.' },
    ],
    faqs: [
      { q: 'What do the two packages cost?', a: 'DIY App Builder is $197 one time. Apps + Training is $597 one time. If you already own DIY, upgrading to training is the $400 difference.' },
      { q: 'What is the difference?', a: 'Both include every app, the source code and the deployment guides. Apps + Training adds instructor-led training, guided implementation lessons and the Academy walkthroughs.' },
      { q: 'Can I try an app first?', a: 'Yes. Use Try Live Demo on any app that has a hosted demo.' },
      { q: 'Why is Deploy on Vercel grayed out for some apps?', a: 'It is active only for apps whose repository is published as a deployable template.' },
      { q: 'Is there a subscription?', a: 'No. Both packages are a single payment.' },
      { q: 'Does the collection generate content?', a: 'No. It is a catalog and a route to deployment and training. Each app does its own work once you deploy it.' },
    ],
    goodToKnow: [
      'Deploying uses your own Vercel account, plus the Supabase setup described in the guides.',
      'The launch workshops and the Reseller Setup Walkthrough need you to be signed in with the Apps + Training package.',
      'A live demo and a deployable template are available only for apps that publish them.',
    ],
  },
};

export const upgradeContentFor = (id: string): UpgradeContent | undefined => UPGRADE_CONTENT[id];
