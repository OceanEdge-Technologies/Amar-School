import React from 'react';
import { LandingPage } from '@/components/landing/landing-page';

/**
 * Public root landing page served at `/`.
 * Unauthenticated visitors see "Get Started"; authenticated users see "Go to Dashboard".
 */
export default function HomePage() {
  return <LandingPage />;
}
