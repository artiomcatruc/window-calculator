import type { ComponentProps } from 'react';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

interface NumberInputProps extends Omit<
  ComponentProps<typeof Input>,
  'value' | 'onChange' | 'type'
> {
  value: number;
  onChange: (value: number) => void;
  suffix?: string;
}

/** Whole numbers only. An empty field is 0, which every schema rejects where it is not allowed. */
export function NumberInput({ value, onChange, suffix, className, ...props }: NumberInputProps) {
  return (
    <div className="relative">
      <Input
        {...props}
        inputMode="numeric"
        autoComplete="off"
        value={value === 0 ? '' : String(value)}
        onChange={(event) => onChange(Number(event.target.value.replace(/\D/g, '').slice(0, 6)))}
        onFocus={(event) => event.target.select()}
        className={cn('tabular-nums', suffix && 'pr-10', className)}
      />
      {suffix && (
        <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-muted-foreground">
          {suffix}
        </span>
      )}
    </div>
  );
}
