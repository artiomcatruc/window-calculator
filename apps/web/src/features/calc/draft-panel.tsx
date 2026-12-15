import {
  DISCOUNT_PRESETS,
  formatMoney,
  positionSpec,
  positionTitle,
  profileColor,
  repriceOffer,
} from '@wc/core';
import { Copy, Pencil, RefreshCw, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { toast } from 'sonner';
import { ClientPicker } from '@/components/client-picker';
import { ConfirmDialog, EmptyState, FieldLabel, Panel } from '@/components/common';
import { LangToggle } from '@/components/lang-toggle';
import { NumberInput } from '@/components/number-input';
import { Sketch } from '@/components/sketch';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useSaveOffer } from '@/lib/queries';
import { cn } from '@/lib/utils';
import { endGroup, finishDraft, isDraftEmpty, useDraft } from '@/state/draft';
import { type DraftItem, useActivePrices, usePricedDraft } from '@/state/use-pricing';

export function DraftPanel() {
  const draft = useDraft();
  const { ready } = useActivePrices();
  const { rows, totals, complete, prices, items } = usePricedDraft();
  const save = useSaveOffer();
  const navigate = useNavigate();
  const [confirmFree, setConfirmFree] = useState(false);

  const submit = async () => {
    const offer = await save
      .mutateAsync({
        id: draft.offer?.id,
        input: {
          clientId: draft.clientId,
          lang: draft.lang,
          discountPct: draft.discountPct,
          items: draft.items,
          expectedTotal: totals.total,
          reprice: draft.reprice,
        },
      })
      .catch(() => null);
    if (!offer) return;
    finishDraft();
    toast.success(`Оферта ${offer.number} сохранена`);
    await navigate(`/offers/${offer.id}`);
  };

  const trySave = () => {
    if (!draft.clientId) {
      toast.error('Выберите клиента');
      return;
    }
    if (draft.editingItemId) {
      toast.error('Сначала сохраните или отмените правку позиции');
      return;
    }
    if (totals.total === 0) setConfirmFree(true);
    else void submit();
  };

  return (
    <Panel className="mt-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-lg font-semibold">
          {draft.offer ? `Правка оферты ${draft.offer.number}` : 'Новая оферта'}
          {draft.reprice && <Badge variant="secondary">новый прайс</Badge>}
        </h2>
        {draft.offer && !draft.reprice && <RepriceButton />}
      </div>

      <div className="mb-5 grid gap-4 md:grid-cols-[minmax(0,1fr)_auto]">
        <div className="max-w-md">
          <FieldLabel>Клиент</FieldLabel>
          <ClientPicker
            value={draft.clientId}
            fallbackName={draft.offer?.client.name}
            onPick={(client) => draft.patch({ clientId: client.id, lang: client.lang })}
          />
        </div>
        <div>
          <FieldLabel>Язык оферты</FieldLabel>
          <LangToggle
            value={draft.lang}
            onChange={(lang) => draft.patch({ lang })}
            label="Язык оферты"
          />
        </div>
      </div>

      {rows.length === 0 ? (
        <EmptyState>Рассчитайте изделие и нажмите «Добавить в оферту»</EmptyState>
      ) : (
        <ul className="divide-y border-y">
          {rows.map((row, i) => (
            <DraftRow
              key={row.input.id}
              row={row}
              index={i}
              spec={row.item ? positionSpec(row.input.config, prices, 'ru') : null}
              color={profileColor(row.input.config, prices)}
            />
          ))}
        </ul>
      )}

      {rows.length > 0 && (
        <div className="mt-5 grid gap-5 md:grid-cols-[minmax(0,1fr)_auto] md:items-end">
          <DiscountField />
          <dl className="grid min-w-60 grid-cols-[1fr_auto] gap-x-6 gap-y-1">
            <dt className="text-muted-foreground">Сумма</dt>
            <dd className="num text-right">{formatMoney(totals.subtotal, 'ru')}</dd>
            {draft.discountPct > 0 && (
              <>
                <dt className="text-muted-foreground">Скидка {draft.discountPct}%</dt>
                <dd className="num text-right">−{formatMoney(totals.discount, 'ru')}</dd>
              </>
            )}
            <dt className="pt-1 text-lg font-semibold">Итого</dt>
            <dd className="num pt-1 text-right text-2xl font-semibold" data-testid="draft-total">
              {formatMoney(totals.total, 'ru')}
            </dd>
          </dl>
        </div>
      )}

      <div className="mt-5 flex flex-wrap justify-end gap-2">
        {!isDraftEmpty(draft) && (
          <Button variant="outline" onClick={draft.clear}>
            {draft.offer ? 'Закрыть без сохранения' : 'Очистить'}
          </Button>
        )}
        <Button
          disabled={items.length === 0 || !complete || !ready || save.isPending}
          onClick={trySave}
        >
          {draft.offer ? 'Сохранить изменения' : 'Сохранить оферту'}
        </Button>
      </div>

      <ConfirmDialog
        open={confirmFree}
        onOpenChange={setConfirmFree}
        title="Итог 0 лей"
        description="Клиент получит оферту с нулевой суммой. Проверьте скидку."
        action="Всё верно, сохранить"
        onConfirm={() => void submit()}
      />
    </Panel>
  );
}

interface DraftRowProps {
  row: DraftItem;
  index: number;
  spec: string | null;
  color: string | undefined;
}

function DraftRow({ row, index, spec, color }: DraftRowProps) {
  const { config, id } = row.input;
  const editing = useDraft((draft) => draft.editingItemId === id);
  const { editItem, duplicateItem, removeItem } = useDraft.getState();
  return (
    <li
      className={cn(
        'grid grid-cols-[3.5rem_minmax(0,1fr)] items-center gap-x-3 gap-y-2 py-3 sm:grid-cols-[4rem_minmax(0,1fr)_auto_auto]',
        editing && 'bg-accent/60',
      )}
    >
      <Sketch config={config} color={color} className="size-14 sm:size-16" />
      <div>
        <p className="font-medium">
          {index + 1}. {positionTitle(config, 'ru')}
        </p>
        {spec && <p className="text-sm text-muted-foreground">{spec}</p>}
        {row.problem && <p className="text-sm text-destructive">{row.problem}</p>}
      </div>
      <p className="num col-start-2 sm:col-start-auto sm:text-right">
        {row.item && (
          <>
            <span className="font-semibold">{formatMoney(row.item.total, 'ru')}</span>
            {config.qty > 1 && (
              <span className="text-sm text-muted-foreground sm:block">
                {' '}
                {config.qty} × {formatMoney(row.item.unitPrice, 'ru')}
              </span>
            )}
          </>
        )}
      </p>
      <div className="col-start-2 -ml-2 flex gap-1 sm:col-start-auto sm:ml-0">
        <Button
          variant="ghost"
          size="icon"
          aria-label={`Изменить позицию ${index + 1}`}
          title="Изменить"
          onClick={() => {
            editItem(id);
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
        >
          <Pencil />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          aria-label={`Копировать позицию ${index + 1}`}
          title="Копия"
          onClick={() => duplicateItem(id)}
        >
          <Copy />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          aria-label={`Убрать позицию ${index + 1}`}
          title="Убрать"
          onClick={() => removeItem(id)}
        >
          <Trash2 />
        </Button>
      </div>
    </li>
  );
}

function DiscountField() {
  const value = useDraft((draft) => draft.discountPct);
  const patch = useDraft((draft) => draft.patch);
  return (
    <div>
      <FieldLabel htmlFor="d-discount">Скидка на всю оферту</FieldLabel>
      <div className="flex flex-wrap items-center gap-1.5">
        {[0, ...DISCOUNT_PRESETS].map((percent) => (
          <Button
            key={percent}
            type="button"
            size="sm"
            variant={value === percent ? 'default' : 'outline'}
            aria-pressed={value === percent}
            onClick={() => patch({ discountPct: percent })}
            className="num"
          >
            {percent === 0 ? 'Нет' : `${percent}%`}
          </Button>
        ))}
        <div className="w-20">
          <NumberInput
            id="d-discount"
            suffix="%"
            placeholder="0"
            aria-label="Своя скидка, %"
            value={value}
            onChange={(percent) => patch({ discountPct: Math.min(100, percent) }, 'discount')}
            onBlur={endGroup}
          />
        </div>
      </div>
    </div>
  );
}

function RepriceButton() {
  const [open, setOpen] = useState(false);
  const { current } = useActivePrices();
  const { items } = usePricedDraft();
  const discountPct = useDraft((draft) => draft.discountPct);
  const patch = useDraft((draft) => draft.patch);

  const result = open ? repriceOffer(items, discountPct, current) : null;
  const missing = result && !result.ok;

  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}>
        <RefreshCw /> Пересчитать по новому прайсу
      </Button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title="Пересчитать по новому прайсу?"
        description={
          result?.ok ? (
            <span className="grid grid-cols-[1fr_auto] gap-x-6 gap-y-1 text-base text-foreground">
              <span>Сейчас</span>
              <span className="num text-right">{formatMoney(result.before.total, 'ru')}</span>
              <span>По новому прайсу</span>
              <span className="num text-right font-semibold">
                {formatMoney(result.after.total, 'ru')}
              </span>
              <span className="col-span-2 mt-2 text-sm text-muted-foreground">
                После сохранения срок действия оферты начнётся заново, с сегодняшней даты.
              </span>
            </span>
          ) : (
            'Некоторых материалов из этой оферты больше нет в прайсе. Замените их в позициях и попробуйте снова.'
          )
        }
        action={missing ? 'Понятно' : 'Пересчитать'}
        onConfirm={() => {
          if (!missing) patch({ reprice: true });
        }}
      />
    </>
  );
}
