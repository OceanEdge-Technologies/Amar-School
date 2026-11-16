import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import React from 'react';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Checkbox } from '@/components/ui/checkbox';
import { RadioGroup } from '@/components/ui/radio';

describe('Form Controls (Input, Select, Checkbox, RadioGroup)', () => {
  describe('Input', () => {
    it('renders with label, placeholder, and helper text', () => {
      render(<Input label="শিক্ষার্থীর নাম" placeholder="নাম লিখুন" helperText="বাংলা বা ইংরেজিতে" />);
      expect(screen.getByLabelText(/শিক্ষার্থীর নাম/i)).toBeInTheDocument();
      expect(screen.getByPlaceholderText('নাম লিখুন')).toBeInTheDocument();
      expect(screen.getByText('বাংলা বা ইংরেজিতে')).toBeInTheDocument();
    });

    it('displays error message and sets aria-invalid', () => {
      render(<Input label="ইমেইল" error="অবৈধ ইমেইল ঠিকানা" />);
      const input = screen.getByLabelText(/ইমেইল/i);
      expect(input).toHaveAttribute('aria-invalid', 'true');
      expect(screen.getByRole('alert')).toHaveTextContent('অবৈধ ইমেইল ঠিকানা');
    });

    it('renders success state message', () => {
      render(<Input label="ফোন নম্বর" isSuccess successMessage="যাচাইকরণ সম্পন্ন" />);
      expect(screen.getByText('যাচাইকরণ সম্পন্ন')).toBeInTheDocument();
    });
  });

  describe('Select', () => {
    const options = [
      { value: 'class-6', label: 'ষষ্ঠ শ্রেণি' },
      { value: 'class-7', label: 'সপ্তম শ্রেণি' },
      { value: 'class-8', label: 'অষ্টম শ্রেণি', disabled: true },
    ];

    it('renders with options and placeholder', () => {
      render(<Select label="শ্রেণি নির্বাচন" placeholder="শ্রেণি বাছাই করুন" options={options} />);
      expect(screen.getByLabelText(/শ্রেণি নির্বাচন/i)).toBeInTheDocument();
      expect(screen.getByText('ষষ্ঠ শ্রেণি')).toBeInTheDocument();
      expect(screen.getByText('সপ্তম শ্রেণি')).toBeInTheDocument();
      expect(screen.getByText('অষ্টম শ্রেণি')).toBeDisabled();
    });

    it('changes value upon selection', () => {
      const handleChange = vi.fn();
      render(<Select label="শ্রেণি" options={options} onChange={handleChange} />);
      const select = screen.getByLabelText(/শ্রেণি/i);
      fireEvent.change(select, { target: { value: 'class-7' } });
      expect(handleChange).toHaveBeenCalled();
    });
  });

  describe('Checkbox', () => {
    it('handles toggle check and displays description', () => {
      const handleChange = vi.fn();
      render(
        <Checkbox label="এসএমএস পাঠান" description="স্বয়ংক্রিয় নোটিফিকেশন" onChange={handleChange} />,
      );
      const checkbox = screen.getByRole('checkbox', { name: /এসএমএস পাঠান/i });
      expect(checkbox).not.toBeChecked();
      fireEvent.click(checkbox);
      expect(handleChange).toHaveBeenCalled();
      expect(screen.getByText('স্বয়ংক্রিয় নোটিফিকেশন')).toBeInTheDocument();
    });

    it('renders disabled state', () => {
      render(<Checkbox label="অক্ষম চেকবক্স" disabled />);
      const checkbox = screen.getByRole('checkbox', { name: /অক্ষম চেকবক্স/i });
      expect(checkbox).toBeDisabled();
    });
  });

  describe('RadioGroup', () => {
    const radioOptions = [
      { value: 'present', label: 'উপস্থিত', description: 'সময়মত এসেছে' },
      { value: 'absent', label: 'অনুপস্থিত', description: 'ছুটি ছাড়া অনুপস্থিত' },
    ];

    it('renders radio group and allows selection', () => {
      const handleChange = vi.fn();
      render(
        <RadioGroup
          name="attendance"
          label="দৈনিক উপস্থিতি"
          options={radioOptions}
          value="present"
          onChange={handleChange}
        />,
      );

      expect(screen.getByRole('radiogroup', { name: /দৈনিক উপস্থিতি/i })).toBeInTheDocument();
      const presentRadio = screen.getByRole('radio', { name: /উপস্থিত/i });
      const absentRadio = screen.getByRole('radio', { name: /অনুপস্থিত/i });

      expect(presentRadio).toBeChecked();
      expect(absentRadio).not.toBeChecked();

      fireEvent.click(absentRadio);
      expect(handleChange).toHaveBeenCalledWith('absent');
    });
  });
});
