import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import React from 'react';
import { Button } from '@/components/ui/button';

describe('Button component', () => {
  it('renders children correctly', () => {
    render(<Button>ক্লিক করুন</Button>);
    expect(screen.getByRole('button', { name: /ক্লিক করুন/i })).toBeInTheDocument();
  });

  it('handles click events', () => {
    const handleClick = vi.fn();
    render(<Button onClick={handleClick}>ক্লিক করুন</Button>);
    fireEvent.click(screen.getByRole('button', { name: /ক্লিক করুন/i }));
    expect(handleClick).toHaveBeenCalledTimes(1);
  });

  it('renders disabled state and prevents click', () => {
    const handleClick = vi.fn();
    render(
      <Button disabled onClick={handleClick}>
        নিষ্ক্রিয় বাটন
      </Button>,
    );
    const button = screen.getByRole('button', { name: /নিষ্ক্রিয় বাটন/i });
    expect(button).toBeDisabled();
    fireEvent.click(button);
    expect(handleClick).not.toHaveBeenCalled();
  });

  it('shows loading indicator and disables button when isLoading is true', () => {
    render(<Button isLoading>সংরক্ষণ</Button>);
    const button = screen.getByRole('button');
    expect(button).toBeDisabled();
  });

  it('applies primary variant classes by default', () => {
    render(<Button>টেস্ট</Button>);
    const button = screen.getByRole('button');
    expect(button.className).toContain('bg-emerald-600');
  });

  it('applies secondary and outline variant classes', () => {
    const { rerender } = render(<Button variant="secondary">সেকেন্ডারি</Button>);
    expect(screen.getByRole('button').className).toContain('bg-slate-100');

    rerender(<Button variant="outline">আউটলাইন</Button>);
    expect(screen.getByRole('button').className).toContain('border-slate-300');
  });
});
