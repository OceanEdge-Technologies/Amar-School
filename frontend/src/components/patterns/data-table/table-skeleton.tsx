import React from 'react';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
  TableContainer,
} from '@/components/ui/table';
import { cn } from '@/lib/utils';

export interface TableSkeletonProps {
  rows?: number;
  columns?: number;
  className?: string;
  hasCheckbox?: boolean;
}

export function TableSkeleton({
  rows = 5,
  columns = 5,
  className,
  hasCheckbox = true,
}: TableSkeletonProps) {
  return (
    <TableContainer className={cn('overflow-hidden', className)}>
      <Table aria-busy="true" aria-label="Loading table records">
        <TableHeader>
          <TableRow>
            {hasCheckbox && (
              <TableHead className="w-12">
                <Skeleton className="h-4 w-4 rounded" />
              </TableHead>
            )}
            {Array.from({ length: columns }).map((_, i) => (
              <TableHead key={`th-skel-${i}`}>
                <Skeleton className="h-4 w-24" />
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {Array.from({ length: rows }).map((_, rowIdx) => (
            <TableRow key={`row-skel-${rowIdx}`}>
              {hasCheckbox && (
                <TableCell className="w-12">
                  <Skeleton className="h-4 w-4 rounded" />
                </TableCell>
              )}
              {Array.from({ length: columns }).map((_, colIdx) => (
                <TableCell key={`cell-skel-${rowIdx}-${colIdx}`}>
                  <Skeleton
                    className={cn('h-4', colIdx === 0 ? 'w-32' : colIdx === 1 ? 'w-20' : 'w-24')}
                  />
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </TableContainer>
  );
}
