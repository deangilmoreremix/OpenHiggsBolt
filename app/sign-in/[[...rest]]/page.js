'use client';

import { SignIn } from '@clerk/nextjs';
import AuthShell, { AuthHighlight, authCardAppearance } from '@/components/auth/AuthShell';

export default function SignInPage() {
  return (
    <AuthShell tagline={<>Welcome back to <AuthHighlight>one video, made for every customer</AuthHighlight></>}>
      <SignIn appearance={authCardAppearance} />
    </AuthShell>
  );
}
