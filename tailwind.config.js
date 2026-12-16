/** @type {import('tailwindcss').Config} */
module.exports = {
    content: [
        "./index.html",
        "./src/**/*.{js,ts,jsx,tsx}",
        "./app/**/*.{js,ts,jsx,tsx}",
        "./components/**/*.{js,ts,jsx,tsx}",
        "./packages/studio/src/**/*.{js,jsx}",
        "./src/apps/design-agent/**/*.{js,jsx,tsx}",
        "./packages/Open-Poe-AI/packages/agents/src/**/*.{js,jsx,ts,tsx}",
        "./packages/workflow-builder/src/**/*.{js,jsx,ts,tsx}",
    ],
    theme: {
        extend: {
            colors: {
                primary: {
                    DEFAULT: '#22d3ee',
                    hover: '#06b6d4',
                },
                'app-bg': '#050505',
                'panel-bg': '#0a0a0a',
                'card-bg': '#141414',
                secondary: '#a1a1aa',
                muted: '#52525b',
                // SmartSales AI studio palette (this app's own cyan on dark). Values are CSS variables declared on `.ss-theme`
                // (src/components/SmartSales/smartsales-theme.css), as space-separated RGB channels so opacity modifiers work.
                ss: {
                    bg: 'rgb(var(--ss-bg) / <alpha-value>)',
                    surface: 'rgb(var(--ss-surface) / <alpha-value>)',
                    sunken: 'rgb(var(--ss-sunken) / <alpha-value>)',
                    ink: 'rgb(var(--ss-ink) / <alpha-value>)',
                    ink2: 'rgb(var(--ss-ink-2) / <alpha-value>)',
                    ink3: 'rgb(var(--ss-ink-3) / <alpha-value>)',
                    line: 'rgb(var(--ss-line) / <alpha-value>)',
                    line2: 'rgb(var(--ss-line-2) / <alpha-value>)',
                    action: 'rgb(var(--ss-action) / <alpha-value>)',
                    brand: 'rgb(var(--ss-brand) / <alpha-value>)',
                    onaction: 'rgb(var(--ss-on-action) / <alpha-value>)',
                    brandtext: 'rgb(var(--ss-brand-text) / <alpha-value>)',
                    good: 'rgb(var(--ss-good) / <alpha-value>)',
                    warn: 'rgb(var(--ss-warn) / <alpha-value>)',
                    bad: 'rgb(var(--ss-bad) / <alpha-value>)',
                },
            },
            fontFamily: {
                sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
                'ss-display': ['"Space Grotesk"', 'Inter', 'system-ui', 'sans-serif'],
                'ss-mono': ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
            },
            borderRadius: {
                'xl': '1rem',
                '2xl': '1.5rem',
                '3xl': '2rem',
            },
            boxShadow: {
                'glow': '0 0 20px rgba(34, 211, 238, 0.4)',
                'glow-accent': '0 0 20px rgba(168, 85, 247, 0.4)',
                '3xl': '0 35px 60px -15px rgba(0, 0, 0, 0.8)',
            }
        },
    },
    plugins: [],
}
