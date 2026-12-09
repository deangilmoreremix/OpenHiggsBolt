import { SignUp } from '@clerk/nextjs';
import AuthShell, { AuthHighlight, authCardAppearance } from '@/components/auth/AuthShell';

export default function SignUpPage() {
  return (
    <AuthShell tagline={<>Start making <AuthHighlight>personalized videos for every customer</AuthHighlight></>}>
      <SignUp appearance={authCardAppearance} />
    </AuthShell>
  );
}
