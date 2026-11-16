import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import React from 'react';
import {
  Dialog,
  DialogTrigger,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { Drawer, DrawerTrigger, DrawerContent, DrawerTitle } from '@/components/ui/drawer';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from '@/components/ui/dropdown-menu';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import {
  TableContainer,
  Table,
  TableHeader,
  TableRow,
  TableHead,
  TableBody,
  TableCell,
} from '@/components/ui/table';
import {
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationLink,
  PaginationPrevious,
  PaginationNext,
  toBengaliNumeral,
} from '@/components/ui/pagination';
import {
  Breadcrumb,
  BreadcrumbList,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbPage,
} from '@/components/ui/breadcrumb';
import { Alert } from '@/components/ui/alert';
import { Tooltip } from '@/components/ui/tooltip';
import { StatusIndicator } from '@/components/ui/status-indicator';
import { Badge } from '@/components/ui/badge';
import { ToastProvider, useToast } from '@/components/ui/toast';

describe('Overlays and Navigation Components', () => {
  describe('Dialog', () => {
    it('opens dialog when trigger is clicked and closes on dismiss', () => {
      render(
        <Dialog>
          <DialogTrigger>
            <button type="button">ডায়ালগ খুলুন</button>
          </DialogTrigger>
          <DialogContent>
            <DialogTitle>ভর্তি নিশ্চিতকরণ</DialogTitle>
            <DialogDescription>আপনি কি নিশ্চিত?</DialogDescription>
          </DialogContent>
        </Dialog>,
      );

      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: /ডায়ালগ খুলুন/i }));

      const dialog = screen.getByRole('dialog');
      expect(dialog).toBeInTheDocument();
      expect(screen.getByText('ভর্তি নিশ্চিতকরণ')).toBeInTheDocument();

      // Close using the close button
      const closeButton = screen.getByRole('button', { name: /বন্ধ করুন/i });
      fireEvent.click(closeButton);
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    it('closes on Escape key press', () => {
      render(
        <Dialog defaultOpen>
          <DialogContent>
            <DialogTitle>এস্কেপ টেস্ট</DialogTitle>
          </DialogContent>
        </Dialog>,
      );

      expect(screen.getByRole('dialog')).toBeInTheDocument();
      fireEvent.keyDown(window, { key: 'Escape' });
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
  });

  describe('Drawer', () => {
    it('opens drawer and displays title and content', () => {
      render(
        <Drawer>
          <DrawerTrigger>
            <button type="button">ড্রয়ার ওপেন</button>
          </DrawerTrigger>
          <DrawerContent side="right">
            <DrawerTitle>শিক্ষার্থী প্রোফাইল</DrawerTitle>
            <p>প্রোফাইল তথ্য</p>
          </DrawerContent>
        </Drawer>,
      );

      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: /ড্রয়ার ওপেন/i }));

      expect(screen.getByRole('dialog')).toBeInTheDocument();
      expect(screen.getByText('শিক্ষার্থী প্রোফাইল')).toBeInTheDocument();
    });
  });

  describe('DropdownMenu', () => {
    it('toggles menu items on trigger click', () => {
      const handleAction = vi.fn();
      render(
        <DropdownMenu>
          <DropdownMenuTrigger>
            <button type="button">অ্যাকশন মেনু</button>
          </DropdownMenuTrigger>
          <DropdownMenuContent>
            <DropdownMenuItem onClick={handleAction}>সম্পাদনা</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>,
      );

      expect(screen.queryByRole('menu')).not.toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: /অ্যাকশন মেনু/i }));

      expect(screen.getByRole('menu')).toBeInTheDocument();
      const item = screen.getByRole('menuitem', { name: /সম্পাদনা/i });
      fireEvent.click(item);

      expect(handleAction).toHaveBeenCalledTimes(1);
      expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    });
  });

  describe('Tabs', () => {
    it('switches tab content when trigger clicked', () => {
      render(
        <Tabs defaultValue="tab1">
          <TabsList>
            <TabsTrigger value="tab1">প্রথম ট্যাব</TabsTrigger>
            <TabsTrigger value="tab2">দ্বিতীয় ট্যাব</TabsTrigger>
          </TabsList>
          <TabsContent value="tab1">প্রথম কন্টেন্ট</TabsContent>
          <TabsContent value="tab2">দ্বিতীয় কন্টেন্ট</TabsContent>
        </Tabs>,
      );

      expect(screen.getByText('প্রথম কন্টেন্ট')).toBeInTheDocument();
      expect(screen.queryByText('দ্বিতীয় কন্টেন্ট')).not.toBeInTheDocument();

      fireEvent.click(screen.getByRole('tab', { name: /দ্বিতীয় ট্যাব/i }));
      expect(screen.queryByText('প্রথম কন্টেন্ট')).not.toBeInTheDocument();
      expect(screen.getByText('দ্বিতীয় কন্টেন্ট')).toBeInTheDocument();
    });
  });

  describe('Table', () => {
    it('renders accessible semantic table structure', () => {
      render(
        <TableContainer>
          <Table zebra>
            <TableHeader>
              <TableRow>
                <TableHead>রোল</TableHead>
                <TableHead>নাম</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              <TableRow>
                <TableCell>০১</TableCell>
                <TableCell>আহমেদ</TableCell>
              </TableRow>
            </TableBody>
          </Table>
        </TableContainer>,
      );

      expect(screen.getByRole('table')).toBeInTheDocument();
      expect(screen.getAllByRole('columnheader')).toHaveLength(2);
      expect(screen.getAllByRole('cell')).toHaveLength(2);
    });
  });

  describe('Pagination & Bengali Numerals', () => {
    it('formats Bengali digits correctly', () => {
      expect(toBengaliNumeral(123)).toBe('১২৩');
      expect(toBengaliNumeral('2026')).toBe('২০২৬');
      expect(toBengaliNumeral('Grade 10')).toBe('Grade ১০');
    });

    it('renders pagination with accessible navigation', () => {
      render(
        <Pagination>
          <PaginationContent>
            <PaginationItem>
              <PaginationPrevious locale="bn" />
            </PaginationItem>
            <PaginationItem>
              <PaginationLink isActive>১</PaginationLink>
            </PaginationItem>
            <PaginationItem>
              <PaginationLink>২</PaginationLink>
            </PaginationItem>
            <PaginationItem>
              <PaginationNext locale="bn" />
            </PaginationItem>
          </PaginationContent>
        </Pagination>,
      );

      expect(screen.getByRole('navigation', { name: /pagination/i })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: '১' })).toHaveAttribute('aria-current', 'page');
    });
  });

  describe('Breadcrumb', () => {
    it('renders semantic breadcrumb navigation', () => {
      render(
        <Breadcrumb>
          <BreadcrumbList>
            <BreadcrumbItem>
              <BreadcrumbLink href="/">হোম</BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbItem>
              <BreadcrumbPage>দশম শ্রেণি</BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>,
      );

      expect(screen.getByRole('navigation', { name: /breadcrumb/i })).toBeInTheDocument();
      expect(screen.getByRole('link', { name: 'হোম' })).toBeInTheDocument();
      expect(screen.getByText('দশম শ্রেণি')).toHaveAttribute('aria-current', 'page');
    });
  });

  describe('Alert & Tooltip & StatusIndicator & Badge', () => {
    it('renders Alert with correct role', () => {
      render(
        <Alert variant="destructive" title="ত্রুটি">
          সার্ভার সংযোগ বিচ্ছিন্ন
        </Alert>,
      );
      expect(screen.getByRole('alert')).toBeInTheDocument();
      expect(screen.getByText('ত্রুটি')).toBeInTheDocument();
      expect(screen.getByText('সার্ভার সংযোগ বিচ্ছিন্ন')).toBeInTheDocument();
    });

    it('renders StatusIndicator with icon and text', () => {
      render(<StatusIndicator status="active" label="সক্রিয় শিক্ষার্থী" />);
      expect(screen.getByText('সক্রিয় শিক্ষার্থী')).toBeInTheDocument();
    });

    it('renders Badge with roleTheme', () => {
      render(<Badge roleTheme="HEAD_TEACHER">প্রধান শিক্ষক</Badge>);
      expect(screen.getByText('প্রধান শিক্ষক')).toBeInTheDocument();
    });

    it('displays tooltip on hover/focus', async () => {
      render(
        <Tooltip content="সহায়তা তথ্য">
          <button type="button">হেল্প</button>
        </Tooltip>,
      );

      const trigger = screen.getByRole('button', { name: 'হেল্প' });
      fireEvent.mouseEnter(trigger);

      await waitFor(() => {
        expect(screen.getByRole('tooltip')).toHaveTextContent('সহায়তা তথ্য');
      });
    });
  });

  describe('Toast Notifications', () => {
    function TestToastComponent() {
      const { addToast } = useToast();
      return (
        <button
          type="button"
          onClick={() =>
            addToast({
              title: 'সফলতা',
              description: 'ডাটা সেভ হয়েছে',
              variant: 'success',
            })
          }
        >
          টোস্ট দেখান
        </button>
      );
    }

    it('triggers and displays toast notification', () => {
      render(
        <ToastProvider>
          <TestToastComponent />
        </ToastProvider>,
      );

      expect(screen.queryByText('ডাটা সেভ হয়েছে')).not.toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: /টোস্ট দেখান/i }));
      expect(screen.getByText('ডাটা সেভ হয়েছে')).toBeInTheDocument();
    });
  });
});
