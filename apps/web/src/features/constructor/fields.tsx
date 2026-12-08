import type { LocalizedText } from '@wc/core';
import type { ReactNode } from 'react';
import { FieldLabel } from '@/components/common';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { cn } from '@/lib/utils';

const ON = 'data-[state=on]:bg-primary data-[state=on]:text-primary-foreground';

export function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid items-center gap-1 sm:grid-cols-[6rem_minmax(0,1fr)] sm:gap-3">
      <span className="text-sm font-medium">{label}</span>
      {children}
    </div>
  );
}

interface ChoiceProps<T extends string> {
  label: string;
  value: T;
  names: Record<T, string>;
  onChange: (value: T) => void;
}

export function Choice<T extends string>({ label, value, names, onChange }: ChoiceProps<T>) {
  return (
    <Row label={label}>
      <ToggleGroup
        type="single"
        variant="outline"
        spacing={0}
        className="w-full"
        value={value}
        aria-label={label}
        onValueChange={(next) => next && onChange(next as T)}
      >
        {(Object.keys(names) as T[]).map((key) => (
          <ToggleGroupItem key={key} value={key} className={cn('flex-1', ON)}>
            {names[key]}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </Row>
  );
}

interface PriceSelectProps {
  id: string;
  label: string;
  items: {
    id: string;
    name: LocalizedText;
    note?: LocalizedText;
    percent?: number;
    active: boolean;
  }[];
  value: string;
  onChange: (id: string) => void;
}

export function PriceSelect({ id, label, items, value, onChange }: PriceSelectProps) {
  // Switched off items stay visible only where they are already chosen.
  const visible = items.filter((item) => item.active || item.id === value);
  const known = visible.some((item) => item.id === value);
  return (
    <div>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Select value={known ? value : ''} onValueChange={onChange}>
        <SelectTrigger id={id} className="w-full" aria-invalid={!known}>
          <SelectValue placeholder="Выберите" />
        </SelectTrigger>
        <SelectContent>
          {visible.map((item) => (
            <SelectItem key={item.id} value={item.id}>
              <span>
                {item.name.ru}
                {item.note?.ru && <span className="text-muted-foreground"> — {item.note.ru}</span>}
                {item.percent ? (
                  <span className="text-muted-foreground"> (+{item.percent}%)</span>
                ) : null}
              </span>
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
