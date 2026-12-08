import {
  builtinRow,
  EXTRAS,
  type Extra,
  hasSill,
  layoutOf,
  type PriceList,
  type WindowConfig,
  WINDOW_TYPES,
  type WindowTypeId,
} from '@wc/core';
import { Minus, PencilRuler, Plus } from 'lucide-react';
import { type ReactNode, useMemo } from 'react';
import { useNavigate } from 'react-router';
import { FieldLabel, ru } from '@/components/common';
import { NumberInput } from '@/components/number-input';
import { Sketch } from '@/components/sketch';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { endGroup, useDraft } from '@/state/draft';

/**
 * What is chosen for a position in the calculation: a product to start from, works, quantity
 * and room. Sizes, openings, profile, glass, colour and threshold are set in the constructor.
 */
export function ConfigForm({ prices }: { prices: PriceList }) {
  const config = useDraft((draft) => draft.config);
  const patch = useDraft((draft) => draft.patchConfig);

  const setExtra = (extra: Extra, on: boolean) =>
    patch({ extras: { ...config.extras, [extra]: on } });
  const chosen = config.works ?? [];
  const setWork = (id: string, on: boolean) => {
    const others = chosen.filter((work) => work !== id);
    patch({ works: on ? [...others, id] : others });
  };
  // Switched off rows stay visible only where they are already chosen.
  const works = (prices.works ?? []).filter((work) => work.active || chosen.includes(work.id));

  const hasOpening = layoutOf(config).panels.some((panel) => panel.opening !== 'fixed');
  const sill = hasSill(config);
  const extras = EXTRAS.filter(
    (extra) =>
      (builtinRow(prices, extra).active || config.extras[extra]) &&
      (sill || (extra !== 'sill' && extra !== 'drain')),
  );

  return (
    <div className="space-y-5">
      <TypePicker />

      <div>
        <FieldLabel>Работы и комплектация</FieldLabel>
        <div className="grid grid-cols-1 gap-x-4 sm:grid-cols-2">
          {extras.map((extra) => {
            const disabled = extra === 'net' && !hasOpening;
            return (
              <CheckRow
                key={extra}
                checked={config.extras[extra] && !disabled}
                disabled={disabled}
                onChange={(on) => setExtra(extra, on)}
              >
                {builtinRow(prices, extra).name.ru}
              </CheckRow>
            );
          })}
          {works.map((work) => (
            <CheckRow
              key={work.id}
              checked={chosen.includes(work.id)}
              onChange={(on) => setWork(work.id, on)}
            >
              {work.name.ru}
            </CheckRow>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <FieldLabel htmlFor="f-qty">Количество</FieldLabel>
          <div className="flex gap-1.5">
            <Button
              type="button"
              variant="outline"
              size="icon"
              aria-label="Меньше"
              disabled={config.qty <= 1}
              onClick={() => patch({ qty: config.qty - 1 })}
            >
              <Minus />
            </Button>
            <NumberInput
              id="f-qty"
              className="text-center"
              value={config.qty}
              onChange={(qty) => patch({ qty }, 'qty')}
              onBlur={endGroup}
            />
            <Button
              type="button"
              variant="outline"
              size="icon"
              aria-label="Больше"
              onClick={() => patch({ qty: config.qty + 1 })}
            >
              <Plus />
            </Button>
          </div>
        </div>
        <div>
          <FieldLabel htmlFor="f-room">Помещение</FieldLabel>
          <Input
            id="f-room"
            autoComplete="off"
            maxLength={120}
            placeholder="Кухня, спальня…"
            value={config.room}
            onChange={(event) => patch({ room: event.target.value }, 'room')}
            onBlur={endGroup}
          />
        </div>
      </div>
    </div>
  );
}

interface CheckRowProps {
  checked: boolean;
  disabled?: boolean;
  onChange: (on: boolean) => void;
  children: ReactNode;
}

function CheckRow({ checked, disabled = false, onChange, children }: CheckRowProps) {
  return (
    <label
      className={cn(
        'flex min-h-10 items-center gap-2.5 pointer-coarse:min-h-11',
        disabled && 'opacity-50',
      )}
    >
      <Checkbox
        checked={checked}
        disabled={disabled}
        onCheckedChange={(state) => onChange(state === true)}
      />
      {children}
    </label>
  );
}

/** A window and a door to start from; everything else is drawn in the constructor. */
const PICKER_TYPES: WindowTypeId[] = ['double', 'door'];

function TypePicker() {
  const current = useDraft((draft) => draft.config.type);
  const setType = useDraft((draft) => draft.setType);
  const openConstructor = useDraft((draft) => draft.openConstructor);
  const navigate = useNavigate();
  return (
    <div>
      <FieldLabel>Тип изделия</FieldLabel>
      <div className="grid grid-cols-3 gap-2" role="group" aria-label="Тип изделия">
        {PICKER_TYPES.map((id) => (
          <TypeButton key={id} pressed={id === current} onClick={() => setType(id)}>
            <TypeSketch id={id} />
            {ru.types[id]}
          </TypeButton>
        ))}
        <TypeButton
          pressed={current === 'custom'}
          onClick={() => {
            openConstructor();
            void navigate('/constructor');
          }}
        >
          <PencilRuler className="size-14 p-2.5 text-muted-foreground" strokeWidth={1.25} />
          Конструктор
        </TypeButton>
      </div>
      <p className="mt-2 text-sm text-muted-foreground">
        Размеры, открывание, профиль, стеклопакет, цвет и порог меняются в конструкторе.
      </p>
    </div>
  );
}

interface TypeButtonProps {
  pressed: boolean;
  onClick: () => void;
  children: [ReactNode, ReactNode];
}

export function TypeButton({ pressed, onClick, children: [picture, name] }: TypeButtonProps) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={cn(
        'flex flex-col items-center gap-1.5 rounded-lg border p-2 text-center text-xs leading-tight transition-colors hover:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none sm:text-[0.8rem]',
        pressed && 'border-primary bg-accent ring-1 ring-primary',
      )}
    >
      {picture}
      <span className="flex flex-1 items-center">{name}</span>
    </button>
  );
}

/** A product of the given type at its usual size. */
export function TypeSketch({ id }: { id: WindowTypeId }) {
  const config = useMemo(() => {
    const { width, height, sashes } = WINDOW_TYPES[id].defaults;
    return { ...PREVIEW, type: id, width, height, sashes };
  }, [id]);
  return <Sketch config={config} className="h-14 w-full" />;
}

const PREVIEW: WindowConfig = {
  type: 'single',
  width: 700,
  height: 1400,
  sashes: ['tiltTurn'],
  hinge: 'left',
  profileId: '',
  glassId: '',
  colorId: '',
  extras: { mount: false, demount: false, sill: false, drain: false, slopes: false, net: false },
  qty: 1,
  room: '',
};
