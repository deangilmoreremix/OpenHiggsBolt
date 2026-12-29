/**
 * Help text for the newer Video Pages controls. One place, so the words can be tested (every control has text,
 * nothing is empty) and reused. Each line says what the real code does; no promises beyond that.
 * Numbers quoted here come from the code: groups of 5 (CHUNK_SIZE in CampaignPanel), batches of 200 (MAX_BATCH),
 * 3 tries (MAX_ATTEMPTS), 5 rules (MAX_AFTER_RULES), 1000 CSV rows (MAX_CONTACTS_PER_IMPORT).
 */
export type VpTipEntry = { label: string; text: string }

export const VP_TIPS = {
  featuredItem: { label: 'Featured item', text: 'The product or service this page promotes. Its name, text, price, picture and button fill the top of the page. Only items you approved are listed, and text you typed yourself is kept. "Automatic" uses the business\'s main details.' },
  featuredVideo: { label: 'Featured video', text: 'A video found on the website, shown at the top instead of the page\'s own video. Leave it on "The page\'s own video" to keep the one you chose.' },
  brandColor: { label: 'Brand colours', text: 'Type a hex colour such as #2563eb. A value that is not a valid colour is replaced by the design\'s default. Button text switches between light and dark so it stays as readable as possible on the accent.' },
  brandFont: { label: 'Brand fonts', text: 'Pick a font for headings or body text. Leave it empty to use the design\'s own font.' },
  brandLogo: { label: 'Logo', text: 'A link to a logo picture (https). Add a short description, usually the business name, for people who use a screen reader. Width and height are optional and only keep the layout steady while the logo loads.' },
  applyBrand: { label: 'Brand kit', text: 'Copies the colours and fonts from the approved business profile onto this page. You can undo it straight afterwards.' },
  personalLinks: { label: 'Personal links', text: 'Each contact gets their own link. Their name and company fill the page\'s {{tokens}}, and you see who watched. Anyone without that link sees the standard page. Publish the page first so the links work.' },
  personalPageApproval: { label: 'Approve a personal page', text: 'Only approved pages are saved, and each shows only on that contact\'s own link. Untick it to leave that page out of the next save. Remove deletes a saved personal page, and that link then shows the standard page.' },
  bulkSelect: { label: 'Choose which businesses', text: 'Select all or Select none changes every saved business in the list. Only ticked ones are added as contacts, up to 200 per batch.' },
  bulkVideos: { label: 'Videos step', text: 'A video made for a company is matched to the contact with that company. Videos from your library are never matched on their own, so pick one for each contact. A video that cannot be used is listed underneath.' },
  bulkThumbnails: { label: 'Thumbnails step', text: 'Pick one of the 30 thumbnail styles. Each prospect gets their own business name, their approved logo and a frame of their video (or a picture you upload). You can also upload a picture for one prospect. The thumbnail is shown before their video plays; the page\'s sharing card is not changed.' },
  csvImport: { label: 'CSV files', text: 'Up to 1000 rows. Columns such as first name, company and email are matched for you; change any column, or choose Ignore. Rows that cannot be used are skipped and the reason is shown before you import.' },
  bulkRetryCancel: { label: 'Batch controls', text: 'Cancel stops after the group in progress and keeps everything already finished. Resume carries on after an interruption such as a closed tab. Retry failed tries only the failed ones again; each item is tried at most 3 times.' },
  bulkConcurrency: { label: 'How fast it runs', text: 'Contacts are added 5 at a time, one group after the other, so a closed tab or an error loses at most one small group. A batch holds up to 200 contacts.' },
  bulkSameName: { label: 'Same business name', text: 'When two saved businesses have the same name, the tool cannot tell which one a contact means, so their pages are not filled from either. Give them different names.' },
  bulkBusinessLinks: { label: 'Use each business\'s own links', text: 'Off by default. When on, only calendar and hosted-checkout buttons already on the page are changed to that business\'s own booking or checkout link. Other buttons stay as they are.' },
  afterSubmit: { label: 'After the form is sent', text: 'What a visitor sees once they send the form: the thank-you message, a thank-you button that opens your https link, or an automatic redirect to it. Links that are not https are dropped.' },
  afterRules: { label: 'After-send rules', text: 'Send some visitors somewhere else based on what they typed. Up to 5 rules; the first one that matches wins, and answers are compared ignoring capital letters and extra spaces. If no rule matches, the choice under "After the form is sent" applies. Incomplete or unsafe rules are dropped.' },
  statViews: { label: 'Views', text: 'How many times the page was opened. A reload counts again.' },
  statUnique: { label: 'Unique visitors', text: 'One per visit, counted from the stored visit events with no cookies, so a person who comes back later counts again. Shows a dash when there are no visit events.' },
  statPlays: { label: 'Plays', text: 'How many times the video was started.' },
  statPlayRate: { label: 'Play rate', text: 'Plays divided by views.' },
  statCompleted: { label: 'Completed', text: 'Plays where the video was watched to the end.' },
  statCompletion: { label: 'Completion rate', text: 'Completed plays divided by plays.' },
  statClicks: { label: 'Button clicks', text: 'Clicks on the page\'s buttons. Booking and purchase link clicks are listed separately in the Insights click table.' },
  statLeads: { label: 'Leads', text: 'Forms sent through the page\'s lead form.' },
  statLeadRate: { label: 'Lead conversion rate', text: 'Leads divided by views.' },
  statBookingPurchase: { label: 'Booking and purchase clicks', text: 'These show interest only. Bookings and sales are not counted until a connected calendar or checkout confirms them.' },
  publishQr: { label: 'QR code', text: 'Opens the general page for everyone, using the link shown at the top. Personal links get their own QR code from the Personal links tab. Needs an https address.' },
  publishShareCard: { label: 'Branded sharing pictures', text: 'A 1200 x 630 social card and a QR code made from this page\'s colours, title and link. They are downloads only: nothing is uploaded or hosted, so upload the picture where you share the page.' },
  saveConflict: { label: 'This page changed somewhere else', text: 'A newer saved version exists (for example from another tab or device). Your edits are kept on this device, but the saved draft is not overwritten. Reload to see the newer version before saving over it.' },
  scheduleGoLive: { label: 'Go live at', text: 'Before this time the page shows as Scheduled and is not shown to visitors. Times use the time zone chosen above. Leave empty to be live as soon as it is published.' },
  scheduleExpiry: { label: 'Take down at', text: 'After this time visitors see the message or are sent to the link below instead of the page. It must be after the go-live time.' },
  offerWindow: { label: 'Offer dates', text: 'An offer is shown only between its start and end dates, checked each time the page is shown. An ended or not-yet-started offer is removed from the page; the rest of the page and your button stay. A date alone ends at the end of that day (UTC). No end date means it never expires.' },
} as const satisfies Record<string, VpTipEntry>

export type VpTipId = keyof typeof VP_TIPS
