import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import React from 'react';
import { EmptyState } from '@/components/feedback/empty-state';

describe('EmptyState component', () => {
  it('renders title, description and calls onAction when button is clicked', () => {
    const handleAction = vi.fn();
    render(
      <EmptyState
        title="কোনো তথ্য নেই"
        description="অনুগ্রহ করে নতুন তথ্য যোগ করুন"
        actionLabel="যোগ করুন"
        onAction={handleAction}
      />,
    );

    expect(screen.getByText('কোনো তথ্য নেই')).toBeInTheDocument();
    expect(screen.getByText('অনুগ্রহ করে নতুন তথ্য যোগ করুন')).toBeInTheDocument();
    const actionBtn = screen.getByRole('button', { name: /যোগ করুন/i });
    expect(actionBtn).toBeInTheDocument();

    fireEvent.click(actionBtn);
    expect(handleAction).toHaveBeenCalledTimes(1);
  });
});
