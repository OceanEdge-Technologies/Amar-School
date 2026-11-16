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
    expect(button).toHaveAttribute('aria-busy', 'true');
    expect(screen.getByText('লোড হচ্ছে...')).toBeInTheDocument();
  });

  it('applies primary variant classes by default', () => {
    render(<Button>টেস্ট</Button>);
    const button = screen.getByRole('button');
    expect(button.className).toContain('bg-emerald-600');
  });

  it('applies all variants properly', () => {
    const { rerender } = render(<Button variant="secondary">সেকেন্ডারি</Button>);
    expect(screen.getByRole('button').className).toContain('bg-slate-100');

    rerender(<Button variant="outline">আউটলাইন</Button>);
    expect(screen.getByRole('button').className).toContain('border-slate-300');

    rerender(<Button variant="destructive">মুছুন</Button>);
    expect(screen.getByRole('button').className).toContain('bg-rose-600');

    rerender(<Button variant="ghost">ঘোস্ট</Button>);
    expect(screen.getByRole('button').className).toContain('bg-transparent');

    rerender(<Button variant="link">লিংক</Button>);
    expect(screen.getByRole('button').className).toContain('hover:underline');
  });

  it('renders with left and right icons', () => {
    render(
      <Button
        leftIcon={<span data-testid="left-icon">L</span>}
        rightIcon={<span data-testid="right-icon">R</span>}
      >
        আইকন সহ
      </Button>,
    );
    expect(screen.getByTestId('left-icon')).toBeInTheDocument();
    expect(screen.getByTestId('right-icon')).toBeInTheDocument();
    expect(screen.getByText('আইকন সহ')).toBeInTheDocument();
  });
});
