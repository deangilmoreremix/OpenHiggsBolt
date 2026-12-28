// The standalone SmartDrama app (NEXT_PUBLIC_SMARTDRAMA_URL, a public https address on a subdomain of this site so the
// Clerk session carries). Empty or not https: '' and SmartDrama stays the built-in tab. Read at build time.
export function smartdramaUrl(value = process.env.NEXT_PUBLIC_SMARTDRAMA_URL) {
  try {
    const u = new URL(value || '');
    return u.protocol === 'https:' ? u.href : '';
  } catch {
    return '';
  }
}
