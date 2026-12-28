import './globals.css';
import localFont from "next/font/local";
import { ClerkProvider } from '@clerk/nextjs';
import { headers } from 'next/headers';
import { getLocaleConfig } from '@/lib/locales';
import GlobalModalDropBridge from '@/components/GlobalModalDropBridge';
import SmartCutSignOut from '@/components/SmartCutSignOut';
import { NotificationProvider } from '@/components/NotificationProvider';
import { SmartVideoAccessProvider, NoClerkSmartVideoAccessProvider } from '@/access/SmartVideoAccessProvider';

// Inter, served from the repo instead of downloaded from Google Fonts at build time.
// `next/font/google` made every build depend on fonts.googleapis.com; when Netlify could
// not reach it the whole build failed ("Failed to fetch `Inter` from Google Fonts").
// This is the same Inter 4.001 variable Latin file that the personalization templates already
// bundle (public/fonts/personalization-sans-latin.woff2, SIL OFL 1.1, public/fonts/OFL.txt).
// Like the previous `subsets: ["latin"]`, it covers Latin text only; other scripts use the
// system fallback fonts, as before.
const inter = localFont({
  src: "../public/fonts/personalization-sans-latin.woff2",
  variable: "--font-inter",
  weight: "100 900",
  style: "normal",
  display: "swap",
});

// Web Push public key, exposed to the browser via a meta tag (never the private key).
// pushManager.js reads <meta name="vapid-public-key">. It is emitted through the
// metadata API and only when set: an explicit <head> in this layout made React
// discard the server-rendered <head> during hydration (no title, viewport or CSS).
const vapidPublicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || '';

export const metadata = {
  title: 'SmartVideo GO — Free AI Video Studio',
  description: 'Generate videos, VFX, and campaign assets using 200+ models — Flux, Midjourney, Kling, Veo, Seedance and more.',
  icons: {
    icon: [
      { url: '/favicon.ico', sizes: '48x48' },
      { url: '/favicon.svg', type: 'image/svg+xml' },
      { url: '/icon-192.png', type: 'image/png', sizes: '192x192' },
    ],
    apple: [{ url: '/apple-touch-icon.png', sizes: '180x180' }],
  },
  // theme-color is ours (purple play-tile favicon release); vapid-public-key is main's. Both go through the same `other` map.
  other: { 'theme-color': '#0a0a0a', ...(vapidPublicKey ? { 'vapid-public-key': vapidPublicKey } : {}) },
};

const isClerkEnabled = Boolean(process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY);

export default async function RootLayout({ children }) {
  const headerList = await headers();
  const { htmlLang } = getLocaleConfig(headerList.get('x-locale'));

  const tree = (
    <html lang={htmlLang}>
      <body className={inter.variable}>
        <GlobalModalDropBridge />
        {children}
      </body>
    </html>
  );

  const AccessProvider = isClerkEnabled ? SmartVideoAccessProvider : NoClerkSmartVideoAccessProvider;
  const content = isClerkEnabled ? (
    <ClerkProvider
      appearance={{
        variables: {
          colorPrimary: '#22d3ee',
          colorBackground: '#050505',
          colorInputBackground: 'rgba(255,255,255,0.04)',
          colorInputText: '#ffffff',
          colorText: '#ffffff',
          colorTextSecondary: 'rgba(255,255,255,0.65)',
          colorNeutral: 'rgba(255,255,255,0.1)',
          borderRadius: '0.75rem',
          fontFamily: 'Inter, sans-serif',
        },
        elements: {
          card: 'landing-card',
          formButtonPrimary:
            'bg-gradient-to-r from-cyan-400 to-purple-500 text-black font-bold hover:opacity-90',
          formFieldInput:
            'bg-white/5 border border-white/10 text-white placeholder:text-white/40',
          formFieldLabel: 'text-white/80',
          formFieldInputShowPasswordButton:
            'text-white/70 hover:text-white hover:bg-white/70 rounded-md',
          formFieldInputShowPasswordIcon: 'text-white/70 hover:text-white',
          footerActionLink: 'text-cyan-300 hover:text-cyan-200',
          identityPreviewText: 'text-white',
          identityPreviewEditButton: 'text-cyan-300',
        },
      }}
    >
      <AccessProvider>
        <NotificationProvider>{tree}</NotificationProvider>
      </AccessProvider>
      <SmartCutSignOut />
    </ClerkProvider>
  ) : (
    <AccessProvider>
      <NotificationProvider>{tree}</NotificationProvider>
    </AccessProvider>
  );

  return content;
}
