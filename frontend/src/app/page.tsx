import { redirect } from 'next/navigation';

/**
 * Entry point for the shipped application.
 *
 * The design-system galleries that previously lived here are development
 * artefacts; they must never be served to end users. Authenticated users land
 * on the dashboard, everyone else is sent to the login screen by the
 * dashboard layout guard.
 */
export default function HomePage() {
  redirect('/dashboard');
}
