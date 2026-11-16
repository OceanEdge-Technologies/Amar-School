import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import React from 'react';
import axe from 'axe-core';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { EmptyState } from '@/components/feedback/empty-state';
import { Badge } from '@/components/ui/badge';
import { TokenShowcase } from '@/components/ui/token-showcase';
import { I18nProvider } from '@/lib/i18n/context';

describe('Accessibility (WCAG 2.2 AA Compliance via axe-core)', () => {
  it('Button primitive has no accessibility violations', async () => {
    const { container } = render(<Button>সংরক্ষণ করুন</Button>);
    const results = await axe.run(container);
    expect(results.violations).toEqual([]);
  });

  it('Card primitive has no accessibility violations', async () => {
    const { container } = render(
      <Card>
        <CardHeader>
          <CardTitle>নোটিশ বোর্ড</CardTitle>
        </CardHeader>
        <CardContent>
          <p>সকল শিক্ষার্থীদের উপস্থিতি নিশ্চিত করতে হবে।</p>
        </CardContent>
      </Card>,
    );
    const results = await axe.run(container);
    expect(results.violations).toEqual([]);
  });

  it('Input with accessible label has no accessibility violations', async () => {
    const { container } = render(
      <Input
        label="মোবাইল নম্বর"
        id="phone"
        placeholder="০১XXXXXXXXX"
        helperText="১১ ডিজিটের মোবাইল নম্বর"
      />,
    );
    const results = await axe.run(container);
    expect(results.violations).toEqual([]);
  });

  it('EmptyState primitive has no accessibility violations', async () => {
    const { container } = render(
      <EmptyState
        title="কোনো শিক্ষার্থী পাওয়া যায়নি"
        description="নতুন শিক্ষার্থী যোগ করতে নিচের বাটনে চাপ দিন।"
        actionLabel="শিক্ষার্থী যোগ করুন"
        onAction={() => {}}
      />,
    );
    const results = await axe.run(container);
    expect(results.violations).toEqual([]);
  });

  it('Badge primitive has no accessibility violations', async () => {
    const { container } = render(<Badge variant="success">সক্রিয়</Badge>);
    const results = await axe.run(container);
    expect(results.violations).toEqual([]);
  });

  it('TokenShowcase component has no accessibility violations', async () => {
    const { container } = render(
      <I18nProvider initialLocale="bn">
        <TokenShowcase />
      </I18nProvider>,
    );
    const results = await axe.run(container);
    expect(results.violations).toEqual([]);
  });
});
