import { redirect } from 'next/navigation'

/** No sign-in form here. ClerkGate sends signed-out visitors to Clerk; signed-in ones land on the home page. */
export default function Page() {
  redirect('/')
}
