'use client';

import React from 'react';
import { Check, Copy, Link2, School } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { useI18n } from '@/lib/i18n/context';
import { useOptionalSession } from '@/lib/session/session-context';
import { resolveMediaUrl } from '@/lib/utils';

export function SchoolJoinCodeCard() {
  const { locale } = useI18n();
  const session = useOptionalSession();
  const isBn = locale === 'bn';

  const [copiedCode, setCopiedCode] = React.useState(false);
  const [copiedLink, setCopiedLink] = React.useState(false);

  const joinCode = session?.activeMembership?.institution_code;
  if (!joinCode) {
    return null;
  }

  const institutionName = session?.institutionName || session?.activeMembership?.institution_name;
  const logoUrl = resolveMediaUrl(session?.institutionLogo);

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(joinCode);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      // Clipboard unavailable.
    }
  };

  const handleCopyLink = async () => {
    if (typeof window === 'undefined') return;
    const url = `${window.location.origin}/register?school_code=${encodeURIComponent(joinCode)}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      // Clipboard unavailable.
    }
  };

  return (
    <Card className="border-emerald-200 bg-emerald-50/70 shadow-xs dark:border-emerald-900/60 dark:bg-emerald-950/30">
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-sm font-bold text-emerald-950 dark:text-emerald-200">
          {logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={logoUrl}
              alt={institutionName || 'School logo'}
              className="h-6 w-6 rounded-md border border-emerald-200 object-cover dark:border-emerald-800"
            />
          ) : (
            <School className="h-4 w-4 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
          )}
          <span>{isBn ? 'প্রতিষ্ঠানের জয়েন কোড' : 'School Join Code'}</span>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <p className="text-xs text-emerald-900/80 dark:text-emerald-200/80">
          {isBn
            ? 'শিক্ষার্থী, শিক্ষক ও স্টাফ যুক্ত করতে নিচের কোড বা লিংক শেয়ার করুন।'
            : 'Share this code or invite link to add students, teachers, and staff.'}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <code className="rounded-lg border border-emerald-200 bg-white px-3 py-1.5 font-mono text-sm font-bold text-emerald-800 dark:border-emerald-800 dark:bg-slate-900 dark:text-emerald-300">
            {joinCode}
          </code>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={handleCopyCode}
            className="gap-1"
          >
            {copiedCode ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            <span>{copiedCode ? (isBn ? 'কপি হয়েছে' : 'Copied') : isBn ? 'কপি' : 'Copy'}</span>
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={handleCopyLink}
            className="gap-1"
          >
            {copiedLink ? <Check className="h-3.5 w-3.5" /> : <Link2 className="h-3.5 w-3.5" />}
            <span>
              {copiedLink ? (isBn ? 'লিংক কপি' : 'Copied') : isBn ? 'লিংক' : 'Invite Link'}
            </span>
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
