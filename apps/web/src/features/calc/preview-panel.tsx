import {
  findPriceItems,
  formatMoney,
  formatNumber,
  hasDoor,
  lineDetails,
  type PriceLine,
  positionTitle,
  type PriceList,
  profileColor,
  sashesText,
  SIZE_LIMITS,
  sizeWarnings,
  TYPICAL_SIZE,
  type WindowConfig,
  WINDOW_TYPES,
} from '@wc/core';
import { Check, Plus } from 'lucide-react';
import { useMemo } from 'react';
import { toast } from 'sonner';
import { Panel, ru } from '@/components/common';
import { Sketch } from '@/components/sketch';
import { Button } from '@/components/ui/button';
import { useDraft } from '@/state/draft';
import { type ConfigPrice, priceConfig } from '@/state/use-pricing';

const clamp = (value: number, { min, max }: { min: number; max: number }) =>
  Math.min(max, Math.max(min, value));

/** While a size is being typed the sketch is drawn with the nearest possible one. */
export const drawable = (config: WindowConfig): WindowConfig => ({
  ...config,
  width: clamp(config.width, SIZE_LIMITS.width),
  height: clamp(config.height, SIZE_LIMITS.height),
});

export function PreviewPanel({ prices }: { prices: PriceList }) {
  const config = useDraft((draft) => draft.config);
  const sketched = useMemo(() => drawable(config), [config]);
  const result = useMemo(() => priceConfig(config, prices), [config, prices]);
  const warnings = result.ok ? sizeWarnings(config) : [];

  return (
    <>
      <Panel>
        <Sketch
          config={sketched}
          color={profileColor(config, prices)}
          dims
          className="mx-auto aspect-[4/3] max-h-[46dvh] w-full rounded-lg bg-muted/60 p-2"
        />
        {result.ok ? (
          <>
            <div className="mt-4 flex flex-wrap items-baseline justify-between gap-x-4">
              <p
                className="num text-3xl font-semibold tracking-tight md:text-4xl"
                data-testid="price"
              >
                {formatMoney(result.price.total, 'ru')}
              </p>
              <p className="num text-sm text-muted-foreground">
                {result.price.qty > 1
                  ? `${formatMoney(result.price.unitPrice, 'ru')} × ${result.price.qty} шт.`
                  : `${formatNumber(result.price.areaM2, 2)} м²`}
              </p>
            </div>
            {warnings.map((side) => (
              <p key={side} className="mt-2 text-sm text-seal">
                {side === 'width' ? 'Ширина' : 'Высота'} вне обычных {TYPICAL_SIZE[side].min}–
                {TYPICAL_SIZE[side].max} мм — проверьте замер
              </p>
            ))}
            <Facts config={config} prices={prices} />
            <div className="mt-3 hidden md:block">
              <PriceLines lines={result.price.lines} />
            </div>
            <details className="mt-3 md:hidden">
              <summary className="py-2 text-sm font-medium text-primary">Из чего цена</summary>
              <PriceLines lines={result.price.lines} />
            </details>
          </>
        ) : (
          <p className="mt-4 rounded-lg bg-[#fbe7e2] px-3 py-2 text-[#9a2b15]" role="alert">
            {result.problem}
          </p>
        )}
        <div className="mt-4 hidden md:block">
          <Actions result={result} />
        </div>
      </Panel>

      <div className="fixed inset-x-0 bottom-[calc(3.5rem+env(safe-area-inset-bottom))] z-30 flex items-center justify-between gap-3 border-t bg-card px-4 py-2 md:hidden">
        <p className="num text-lg font-semibold">
          {result.ok ? formatMoney(result.price.total, 'ru') : '—'}
        </p>
        <Actions result={result} short />
      </div>
    </>
  );
}

/** What the product is made of: everything set in the constructor, at a glance. */
function Facts({ config, prices }: { config: WindowConfig; prices: PriceList }) {
  const { profile, glass, color } = findPriceItems(config, prices);
  const facts: [string, string][] = [
    ['Изделие', positionTitle(config, 'ru')],
    ['Профиль', [profile.name.ru, profile.note.ru].filter(Boolean).join(' — ')],
    ['Стеклопакет', glass.name.ru],
    ['Цвет', color.percent > 0 ? `${color.name.ru} (+${color.percent}%)` : color.name.ru],
    ['Створки', sashesText(config, 'ru')],
  ];
  if (WINDOW_TYPES[config.type].parts.includes('bottomHeight')) {
    facts.push(['Низ двери', ru.doorBottoms[config.doorBottom ?? 'glass']]);
  }
  if (hasDoor(config)) facts.push(['Порог', ru.thresholds[config.threshold ?? 'standard']]);
  return (
    <dl className="mt-3 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 rounded-lg bg-muted/60 px-3 py-2 text-sm">
      {facts.map(([label, value]) => (
        <div key={label} className="contents">
          <dt className="text-muted-foreground">{label}</dt>
          <dd>
            {label === 'Цвет' && (
              <span
                className="mr-1.5 inline-block size-3 rounded-full border align-[-1px]"
                style={{ background: color.hex ?? '#ffffff' }}
              />
            )}
            {value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

function PriceLines({ lines }: { lines: PriceLine[] }) {
  return (
    <table className="w-full text-sm">
      <tbody>
        {lines.map((line, i) => (
          <tr key={i} className="border-b last:border-0">
            <td className="py-1.5">{line.name?.ru ?? ru.lines[line.key]}</td>
            <td className="num px-2 text-muted-foreground">{lineDetails(line, 'ru')}</td>
            <td className="num text-right">{formatMoney(line.amount, 'ru')}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Actions({ result, short = false }: { result: ConfigPrice; short?: boolean }) {
  const editing = useDraft((draft) =>
    draft.editingItemId ? draft.items.findIndex((item) => item.id === draft.editingItemId) : -1,
  );
  const { addItem, saveItem, cancelEdit } = useDraft.getState();

  if (editing >= 0) {
    return (
      <div className="flex flex-wrap gap-2">
        <Button
          disabled={!result.ok}
          onClick={() => {
            saveItem();
            toast.success('Позиция обновлена');
          }}
        >
          <Check /> {short ? 'Сохранить' : `Сохранить позицию ${editing + 1}`}
        </Button>
        <Button variant="outline" onClick={cancelEdit}>
          Отмена
        </Button>
      </div>
    );
  }
  return (
    <Button
      disabled={!result.ok}
      onClick={() => {
        addItem();
        toast.success(`Позиция ${useDraft.getState().items.length} добавлена в оферту`);
      }}
    >
      <Plus /> {short ? 'В оферту' : 'Добавить в оферту'}
    </Button>
  );
}
