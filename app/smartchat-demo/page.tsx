'use client'

import SmartChatDemo from '../../src/smartchat/SmartChatDemo'

// Public SmartChat demo: chat to edit, cut the silences, review team and product library on made-up sample data. No sign-in
// (middleware.js protects only the listed routes), no app or API calls beyond one static header image, nothing uploaded, edited or exported.
export default function SmartChatDemoPage() {
  return <SmartChatDemo openUrl="/studio/smartchat" aboutUrl="/studios/smartchat/" accent="#22d3ee" headerSrc="/smartchat/header.webp" />
}
