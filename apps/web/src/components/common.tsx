import { DICTIONARIES, OFFER_STATUSES, type OfferStatus } from '@wc/core';
import { Search } from 'lucide-react';
import { type ReactNode, useEffect, useState } from 'react';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { errorText } from '@/lib/api';
import { cn } from '@/lib/utils';

export const ru = DICTIONARIES.ru;

export function Panel({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <section className={cn('rounded-xl border bg-card p-4 md:p-5', className)}>{children}</section>
  );
}

export function FieldLabel({ children, htmlFor }: { children: ReactNode; htmlFor?: string }) {
  const className = 'mb-1.5 block text-sm font-medium text-muted-foreground';
  return htmlFor ? (
    <label htmlFor={htmlFor} className={className}>
      {children}
    </label>
  ) : (
    <span className={className}>{children}</span>
  );
}

export function EmptyState({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed border-input px-6 py-10 text-center text-muted-foreground">
      {children}
    </div>
  );
}

interface LoadStateProps {
  query: { isPending: boolean; isError: boolean; error: unknown };
  children: ReactNode;
}

export function LoadState({ query, children }: LoadStateProps) {
  if (query.isPending) {
    return (
      <div className="space-y-3" aria-label="Загрузка">
        {[1, 2, 3].map((key) => (
          <Skeleton key={key} className="h-16 w-full" />
        ))}
      </div>
    );
  }
  if (query.isError) return <EmptyState>{errorText(query.error)}</EmptyState>;
  return children;
}

export function SearchInput(props: {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
}) {
  return (
    <div className="relative w-full sm:max-w-xs">
      <Search
        className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
        aria-hidden
      />
      <Input
        type="search"
        className="bg-card pl-9"
        value={props.value}
        placeholder={props.placeholder}
        aria-label={props.placeholder}
        onChange={(event) => props.onChange(event.target.value)}
      />
    </div>
  );
}

export function useDebounced<T>(value: T, ms = 250): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return debounced;
}

const STATUS_COLORS: Record<OfferStatus, string> = {
  draft: 'bg-muted text-foreground',
  sent: 'bg-secondary text-secondary-foreground',
  accepted: 'bg-[#dff3e8] text-[#12613e]',
  declined: 'bg-[#fbe7e2] text-[#9a2b15]',
};

export function StatusSelect(props: {
  value: OfferStatus;
  onChange: (value: OfferStatus) => void;
  disabled?: boolean;
}) {
  return (
    <Select
      value={props.value}
      onValueChange={(value) => props.onChange(value as OfferStatus)}
      disabled={props.disabled}
    >
      <SelectTrigger
        size="sm"
        aria-label="Статус оферты"
        className={cn('w-36 border-transparent font-medium', STATUS_COLORS[props.value])}
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {OFFER_STATUSES.map((status) => (
          <SelectItem key={status} value={status}>
            {ru.statuses[status]}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export function ConfirmDialog(props: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: ReactNode;
  action: string;
  onConfirm: () => void;
}) {
  return (
    <AlertDialog open={props.open} onOpenChange={props.onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{props.title}</AlertDialogTitle>
          <AlertDialogDescription>{props.description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Отмена</AlertDialogCancel>
          <AlertDialogAction onClick={props.onConfirm}>{props.action}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
