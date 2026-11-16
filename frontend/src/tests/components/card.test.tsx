import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import React from 'react';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';

describe('Card component', () => {
  it('renders card with title, description, and content', () => {
    render(
      <Card>
        <CardHeader>
          <CardTitle>কার্ড শিরোনাম</CardTitle>
          <CardDescription>কার্ড বর্ণনা</CardDescription>
        </CardHeader>
        <CardContent>
          <p>কার্ড বিষয়বস্তু</p>
        </CardContent>
      </Card>,
    );

    expect(screen.getByText('কার্ড শিরোনাম')).toBeInTheDocument();
    expect(screen.getByText('কার্ড বর্ণনা')).toBeInTheDocument();
    expect(screen.getByText('কার্ড বিষয়বস্তু')).toBeInTheDocument();
  });
});
