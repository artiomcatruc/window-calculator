import type { Client } from '@wc/core';
import { ChevronsUpDown, UserPlus } from 'lucide-react';
import { useState } from 'react';
import { ClientDialog } from '@/components/client-dialog';
import { SearchInput, useDebounced } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { useClients } from '@/lib/queries';

interface ClientPickerProps {
  value: string;
  /** Shown when the client is not in the list, for example after it went to the trash. */
  fallbackName?: string;
  onPick: (client: Client) => void;
}

export function ClientPicker({ value, fallbackName, onPick }: ClientPickerProps) {
  const [open, setOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [query, setQuery] = useState('');
  const { data: all } = useClients();
  const { data: found = [] } = useClients({ q: useDebounced(query).trim() });
  const selected = all?.find((client) => client.id === value);
  const name = selected?.name ?? (value ? fallbackName : undefined);

  const pick = (client: Client) => {
    onPick(client);
    setOpen(false);
    setQuery('');
  };

  return (
    <div className="flex gap-2">
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            variant="outline"
            role="combobox"
            aria-expanded={open}
            aria-label="Клиент"
            className="min-w-0 flex-1 justify-between font-normal"
          >
            <span className={name ? 'truncate' : 'text-muted-foreground'}>
              {name ?? 'Выберите клиента'}
            </span>
            <ChevronsUpDown className="text-muted-foreground" aria-hidden />
          </Button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-(--radix-popover-trigger-width) min-w-72 p-2">
          <SearchInput value={query} onChange={setQuery} placeholder="Имя, телефон, адрес" />
          <div className="mt-2 max-h-64 overflow-y-auto">
            {found.map((client) => (
              <button
                key={client.id}
                type="button"
                onClick={() => pick(client)}
                className="flex min-h-11 w-full flex-col justify-center rounded-md px-3 py-1.5 text-left hover:bg-accent focus-visible:bg-accent focus-visible:outline-none"
              >
                <span className="truncate font-medium">{client.name}</span>
                <span className="truncate text-xs text-muted-foreground">
                  {[client.phone, client.address].filter(Boolean).join(' · ')}
                </span>
              </button>
            ))}
            {found.length === 0 && (
              <p className="px-3 py-4 text-sm text-muted-foreground">Никого не нашлось</p>
            )}
          </div>
        </PopoverContent>
      </Popover>
      <Button
        variant="outline"
        size="icon"
        aria-label="Новый клиент"
        title="Новый клиент"
        onClick={() => setCreating(true)}
      >
        <UserPlus />
      </Button>
      <ClientDialog open={creating} onOpenChange={setCreating} onSaved={pick} />
    </div>
  );
}
