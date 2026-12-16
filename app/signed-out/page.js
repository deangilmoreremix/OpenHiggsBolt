import Link from 'next/link';
import AuthShell, { AuthHighlight } from '@/components/auth/AuthShell';

export const metadata = { title: 'Signed out' };

export default function SignedOutPage() {
  return (
    <AuthShell tagline={<>See you soon. <AuthHighlight>Your videos will be here.</AuthHighlight></>}>
      <div className="landing-card rounded-[1.1rem] !bg-[rgba(12,12,16,0.72)] px-7 py-8 text-center backdrop-blur-xl">
        <h1 className="text-xl font-bold text-white">You&apos;re signed out</h1>
        <p className="mt-2 text-sm text-white/60">Thanks for using SmartVideo GO.</p>
        <div className="mt-6 flex flex-col gap-3">
          <Link
            href="/sign-in"
            className="rounded-[0.75rem] bg-gradient-to-r from-cyan-400 to-purple-500 py-3 text-sm font-bold text-black shadow-[0_0_24px_rgba(34,211,238,0.35)] hover:opacity-90"
          >
            Sign back in
          </Link>
          <Link href="/" className="rounded-[0.75rem] border border-white/15 bg-white/[0.03] py-3 text-sm text-white/85 hover:bg-white/[0.07]">
            Back to home
          </Link>
        </div>
      </div>
    </AuthShell>
  );
}
