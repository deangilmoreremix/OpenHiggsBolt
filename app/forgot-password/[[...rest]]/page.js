'use client';

import { SignIn } from '@clerk/nextjs';
import AuthShell, { AuthHighlight, authCardAppearance } from '@/components/auth/AuthShell';

export default function ForgotPasswordPage() {
  return (
    <AuthShell tagline={<>Let&apos;s get you <AuthHighlight>back to your videos</AuthHighlight></>}>
      <SignIn appearance={authCardAppearance} routing="path" path="/forgot-password" />
    </AuthShell>
  );
}
