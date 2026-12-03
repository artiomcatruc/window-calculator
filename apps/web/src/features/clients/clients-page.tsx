import type { Client } from '@wc/core';
import {
  Calculator,
  EllipsisVertical,
  FileText,
  Pencil,
  Trash2,
  Undo2,
  UserPlus,
} from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { toast } from 'sonner';
import { ClientDialog } from '@/components/client-dialog';
import { EmptyState, LoadState, SearchInput, useDebounced } from '@/components/common';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useClients, useTrashClient } from '@/lib/queries';
import { useDraft } from '@/state/draft';

export function ClientsPage() {
  const [q, setQ] = useState('');
  const [trash, setTrash] = useState(false);
  const [dialog, setDialog] = useState<{ open: boolean; client: Client | null }>({
    open: false,
    client: null,
  });
  const clients = useClients({ q: useDebounced(q).trim(), trash });
  const list = clients.data ?? [];

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold md:text-2xl">
          {trash ? 'Корзина клиентов' : 'Клиенты'}
        </h1>
        <div className="flex gap-2">
          <Button variant="ghost" onClick={() => setTrash(!trash)}>
            {trash ? 'К списку' : 'Корзина'}
          </Button>
          {!trash && (
            <Button onClick={() => setDialog({ open: true, client: null })}>
              <UserPlus /> Новый клиент
            </Button>
          )}
        </div>
      </div>
      <div className="mb-4">
        <SearchInput value={q} onChange={setQ} placeholder="Имя, телефон, адрес" />
      </div>

      <LoadState query={clients}>
        {list.length === 0 ? (
          <EmptyState>
            {trash ? 'Корзина пуста' : q ? 'Никого не нашлось' : 'Клиентов пока нет'}
          </EmptyState>
        ) : (
          <ul className="divide-y rounded-xl border bg-card">
            {list.map((client) => (
              <ClientRow
                key={client.id}
                client={client}
                onEdit={() => setDialog({ open: true, client })}
              />
            ))}
          </ul>
        )}
      </LoadState>

      <ClientDialog
        open={dialog.open}
        client={dialog.client}
        onOpenChange={(open) => setDialog((previous) => ({ ...previous, open }))}
      />
    </>
  );
}

function ClientRow({ client, onEdit }: { client: Client; onEdit: () => void }) {
  const navigate = useNavigate();
  const trashClient = useTrashClient();
  const patchDraft = useDraft((draft) => draft.patch);
  const deleted = client.deletedAt !== null;

  const restore = () =>
    trashClient.mutate(
      { id: client.id, restore: true },
      { onSuccess: () => toast.success('Клиент возвращён') },
    );
  const remove = () =>
    trashClient.mutate(
      { id: client.id, restore: false },
      {
        onSuccess: () =>
          toast.success('Клиент в корзине, его оферты остались', {
            action: { label: 'Вернуть', onClick: restore },
          }),
      },
    );
  const calculate = () => {
    patchDraft({ clientId: client.id, lang: client.lang });
    void navigate('/');
  };

  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 px-4 py-3 md:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_7rem_auto]">
      <div>
        <p className="font-semibold">{client.name}</p>
        {client.note && <p className="line-clamp-2 text-sm text-muted-foreground">{client.note}</p>}
      </div>
      <div className="col-start-1 text-sm md:col-start-auto">
        {client.phone && <p className="num">{client.phone}</p>}
        {client.address && <p className="text-muted-foreground">{client.address}</p>}
      </div>
      <div className="col-start-1 text-sm md:col-start-auto">
        {client.offersCount > 0 ? (
          <Link
            to={`/offers?client=${client.id}`}
            className="text-primary underline-offset-4 hover:underline"
          >
            оферт: {client.offersCount}
          </Link>
        ) : (
          <span className="text-muted-foreground">оферт нет</span>
        )}
      </div>
      <div className="col-start-2 row-span-3 row-start-1 md:col-start-auto md:row-span-1 md:row-start-auto">
        {deleted ? (
          <Button variant="outline" size="sm" onClick={restore}>
            <Undo2 /> Вернуть
          </Button>
        ) : (
          <div className="flex items-center gap-1">
            <Button variant="outline" size="sm" onClick={calculate}>
              <Calculator /> Расчёт
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" aria-label={`Действия: ${client.name}`}>
                  <EllipsisVertical />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-44">
                <DropdownMenuItem onSelect={onEdit}>
                  <Pencil /> Изменить
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => void navigate(`/offers?client=${client.id}`)}>
                  <FileText /> Оферты
                </DropdownMenuItem>
                <DropdownMenuItem variant="destructive" onSelect={remove}>
                  <Trash2 /> В корзину
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        )}
      </div>
    </li>
  );
}
