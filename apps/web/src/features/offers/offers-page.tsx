import {
  formatDate,
  formatMoney,
  OFFER_STATUSES,
  type OfferStatus,
  type OfferSummary,
} from '@wc/core';
import { Copy, EllipsisVertical, Pencil, Trash2, Undo2, X } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { toast } from 'sonner';
import {
  EmptyState,
  LoadState,
  ru,
  SearchInput,
  StatusSelect,
  useDebounced,
} from '@/components/common';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { errorText } from '@/lib/api';
import {
  offerQuery,
  queryClient,
  useDuplicateOffer,
  useOffers,
  usePatchOffer,
  useTrashOffer,
} from '@/lib/queries';
import { useEditOffer } from './offer-page';

export function OffersPage() {
  const [search, setSearch] = useSearchParams();
  const clientId = search.get('client') ?? undefined;
  const trash = search.get('trash') === '1';
  const [q, setQ] = useState('');
  const [status, setStatus] = useState<OfferStatus | 'all'>('all');
  const offers = useOffers({
    q: useDebounced(q).trim(),
    status: status === 'all' ? undefined : status,
    clientId,
    trash,
  });
  const list = offers.data ?? [];
  const accepted = list.filter((offer) => offer.status === 'accepted');

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold md:text-2xl">{trash ? 'Корзина оферт' : 'Оферты'}</h1>
        <Button variant="ghost" onClick={() => setSearch(trash ? {} : { trash: '1' })}>
          {trash ? 'К списку' : 'Корзина'}
        </Button>
      </div>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <SearchInput value={q} onChange={setQ} placeholder="Номер, клиент, телефон" />
        <Select value={status} onValueChange={(value) => setStatus(value as OfferStatus | 'all')}>
          <SelectTrigger className="w-40 bg-card" aria-label="Статус">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Все статусы</SelectItem>
            {OFFER_STATUSES.map((value) => (
              <SelectItem key={value} value={value}>
                {ru.statuses[value]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {clientId && (
          <Button variant="secondary" onClick={() => setSearch({})}>
            {list[0]?.client.name ?? 'Один клиент'} <X />
          </Button>
        )}
      </div>

      <LoadState query={offers}>
        {list.length === 0 ? (
          <EmptyState>
            {trash
              ? 'Корзина пуста'
              : q || clientId || status !== 'all'
                ? 'Ничего не нашлось'
                : 'Оферт пока нет. Сделайте расчёт и сохраните оферту'}
          </EmptyState>
        ) : (
          <>
            {!trash && (
              <p className="num mb-2 text-sm text-muted-foreground">
                Оферт: {list.length} · принято {accepted.length} на{' '}
                {formatMoney(
                  accepted.reduce((sum, offer) => sum + offer.total, 0),
                  'ru',
                )}
              </p>
            )}
            <ul className="divide-y rounded-xl border bg-card">
              {list.map((offer) => (
                <OfferRow key={offer.id} offer={offer} />
              ))}
            </ul>
          </>
        )}
      </LoadState>
    </>
  );
}

function OfferRow({ offer }: { offer: OfferSummary }) {
  const patchOffer = usePatchOffer();
  const trashOffer = useTrashOffer();
  const deleted = offer.deletedAt !== null;

  const restore = () =>
    trashOffer.mutate(
      { id: offer.id, restore: true },
      { onSuccess: () => toast.success(`Оферта ${offer.number} возвращена`) },
    );

  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 px-4 py-3 md:grid-cols-[8rem_minmax(0,1fr)_9rem_auto_auto]">
      <div>
        {deleted ? (
          <span className="font-semibold">{offer.number}</span>
        ) : (
          <Link
            to={`/offers/${offer.id}`}
            className="font-semibold text-primary underline-offset-4 hover:underline"
          >
            {offer.number}
          </Link>
        )}
        <p className="num text-sm text-muted-foreground">{formatDate(offer.date)}</p>
      </div>
      <p className="num order-none text-right font-semibold md:order-3">
        {formatMoney(offer.total, 'ru')}
        {offer.discountPct > 0 && (
          <span className="block text-sm font-normal text-muted-foreground">
            скидка {offer.discountPct}%
          </span>
        )}
      </p>
      <div className="col-span-2 md:order-2 md:col-span-1">
        <p className="truncate">{offer.client.name}</p>
        <p className="truncate text-sm text-muted-foreground">
          позиций: {offer.itemsCount}
          {offer.client.phone && ` · ${offer.client.phone}`}
          {offer.lang === 'ro' && ' · RO'}
        </p>
      </div>
      <div className="md:order-4">
        {deleted ? (
          <span className="text-sm text-muted-foreground">{ru.statuses[offer.status]}</span>
        ) : (
          <StatusSelect
            value={offer.status}
            onChange={(status) => patchOffer.mutate({ id: offer.id, patch: { status } })}
          />
        )}
      </div>
      <div className="text-right md:order-5">
        {deleted ? (
          <Button variant="outline" size="sm" onClick={restore}>
            <Undo2 /> Вернуть
          </Button>
        ) : (
          <OfferMenu offer={offer} onRestore={restore} />
        )}
      </div>
    </li>
  );
}

function OfferMenu({ offer, onRestore }: { offer: OfferSummary; onRestore: () => void }) {
  const navigate = useNavigate();
  const editOffer = useEditOffer();
  const duplicate = useDuplicateOffer();
  const trashOffer = useTrashOffer();

  const edit = () =>
    queryClient
      .fetchQuery(offerQuery(offer.id))
      .then(editOffer, (error: unknown) => toast.error(errorText(error)));

  const copy = () =>
    duplicate.mutate(offer.id, {
      onSuccess: (created) => {
        toast.success(`Создана копия: оферта ${created.number}`);
        void navigate(`/offers/${created.id}`);
      },
    });

  const remove = () =>
    trashOffer.mutate(
      { id: offer.id, restore: false },
      {
        onSuccess: () =>
          toast.success(`Оферта ${offer.number} в корзине`, {
            action: { label: 'Вернуть', onClick: onRestore },
          }),
      },
    );

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" aria-label={`Действия с офертой ${offer.number}`}>
          <EllipsisVertical />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-48">
        <DropdownMenuItem onSelect={() => void edit()}>
          <Pencil /> Изменить
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={copy}>
          <Copy /> Копия по новому прайсу
        </DropdownMenuItem>
        <DropdownMenuItem variant="destructive" onSelect={remove}>
          <Trash2 /> В корзину
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
