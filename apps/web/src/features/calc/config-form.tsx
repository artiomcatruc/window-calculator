import {
  builtinRow,
  DOOR_BOTTOMS,
  EXTRAS,
  type Extra,
  hasDoor,
  hasSill,
  type Hinge,
  layoutOf,
  type LocalizedText,
  type Opening,
  PART_NAMES,
  partSize,
  type PriceList,
  THRESHOLDS,
  type WindowConfig,
  WINDOW_TYPES,
  type WindowTypeId,
} from '@wc/core';
import { Minus, PencilRuler, Plus } from 'lucide-react';
import { type ReactNode, useMemo } from 'react';
import { Link, useNavigate } from 'react-router';
import { FieldLabel, ru } from '@/components/common';
import { NumberInput } from '@/components/number-input';
import { Sketch } from '@/components/sketch';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { cn } from '@/lib/utils';
import { endGroup, useDraft } from '@/state/draft';

const ON = 'data-[state=on]:bg-primary data-[state=on]:text-primary-foreground';

export function ConfigForm({ prices }: { prices: PriceList }) {
  const config = useDraft((draft) => draft.config);
  const patch = useDraft((draft) => draft.patchConfig);
  const type = WINDOW_TYPES[config.type];

  const setSash = (index: number, opening: Opening) =>
    patch({ sashes: config.sashes.map((sash, i) => (i === index ? opening : sash)) });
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
  const ownHinge = type.sashes.some((sash) => sash.hinge === 'user');

  return (
    <div className="space-y-5">
      <TypePicker />

      <div className="grid grid-cols-2 gap-3">
        {(['width', 'height'] as const).map((side) => (
          <div key={side}>
            <FieldLabel htmlFor={`f-${side}`}>{side === 'width' ? 'Ширина' : 'Высота'}</FieldLabel>
            <NumberInput
              id={`f-${side}`}
              suffix="мм"
              value={config[side]}
              onChange={(value) => patch({ [side]: value }, side)}
              onBlur={endGroup}
            />
          </div>
        ))}
      </div>

      {type.parts.length > 0 && (
        <div className="grid grid-cols-2 gap-3">
          {type.parts.map((part) => (
            <div key={part}>
              <FieldLabel htmlFor={`f-${part}`}>{PART_NAMES[part]}</FieldLabel>
              <NumberInput
                id={`f-${part}`}
                suffix="мм"
                value={partSize(config, part)}
                onChange={(value) => patch({ [part]: value }, part)}
                onBlur={endGroup}
              />
            </div>
          ))}
        </div>
      )}

      {config.type === 'custom' && (
        <Button variant="outline" className="w-full" asChild>
          <Link to="/constructor">
            <PencilRuler /> Изменить в конструкторе
          </Link>
        </Button>
      )}

      <div className="space-y-2">
        {type.sashes.length > 0 && <FieldLabel>Открывание створок</FieldLabel>}
        {type.sashes.map((sash, i) => (
          <Row key={i} label={ru.sashRoles[sash.role]}>
            <ToggleGroup
              type="single"
              variant="outline"
              spacing={0}
              className="w-full"
              value={config.sashes[i]}
              aria-label={ru.sashRoles[sash.role]}
              onValueChange={(value) => value && setSash(i, value as Opening)}
            >
              {sash.openings.map((opening) => (
                <ToggleGroupItem key={opening} value={opening} className={cn('flex-1', ON)}>
                  <OpeningName opening={opening} short={sash.openings.length > 2} />
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </Row>
        ))}
        {ownHinge && (
          <Row label="Петли">
            <ToggleGroup
              type="single"
              variant="outline"
              spacing={0}
              className="w-full"
              value={config.hinge}
              aria-label="Петли"
              onValueChange={(value) => value && patch({ hinge: value as Hinge })}
            >
              <ToggleGroupItem value="left" className={cn('flex-1', ON)}>
                Слева
              </ToggleGroupItem>
              <ToggleGroupItem value="right" className={cn('flex-1', ON)}>
                Справа
              </ToggleGroupItem>
            </ToggleGroup>
          </Row>
        )}
        {type.parts.includes('bottomHeight') && (
          <Choice
            label="Низ двери"
            value={config.doorBottom ?? 'glass'}
            names={DOOR_BOTTOM_NAMES}
            onChange={(doorBottom) => patch({ doorBottom })}
          />
        )}
        {hasDoor(config) && (
          <Choice
            label="Порог"
            value={config.threshold ?? 'standard'}
            names={THRESHOLD_NAMES}
            onChange={(threshold) => patch({ threshold })}
          />
        )}
      </div>

      <div className="space-y-3">
        <PriceSelect
          id="f-profile"
          label="Профиль"
          items={prices.profiles}
          value={config.profileId}
          onChange={(profileId) => patch({ profileId })}
        />
        <PriceSelect
          id="f-glass"
          label="Стеклопакет"
          items={prices.glass}
          value={config.glassId}
          onChange={(glassId) => patch({ glassId })}
        />
        <PriceSelect
          id="f-color"
          label="Цвет"
          items={prices.colors}
          value={config.colorId}
          onChange={(colorId) => patch({ colorId })}
        />
      </div>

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

export function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid items-center gap-1 sm:grid-cols-[6rem_minmax(0,1fr)] sm:gap-3">
      <span className="text-sm font-medium">{label}</span>
      {children}
    </div>
  );
}

const DOOR_BOTTOM_NAMES: Record<(typeof DOOR_BOTTOMS)[number], string> = {
  glass: 'Стекло',
  sandwich: 'Сэндвич-панель',
};
const THRESHOLD_NAMES: Record<(typeof THRESHOLDS)[number], string> = {
  standard: 'Обычный',
  aluminium: 'Алюминиевый',
};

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

const OPENING_NAMES: Record<Opening, string> = {
  fixed: 'Глухая',
  turn: 'Поворотная',
  tiltTurn: 'Поворотно-откидная',
};

/** Three long names in a row do not fit. */
function OpeningName({ opening, short }: { opening: Opening; short: boolean }) {
  const name = OPENING_NAMES[opening];
  return short && opening === 'tiltTurn' ? <span title={name}>Пов.-откидная</span> : name;
}

/** The usual products; the rest, doors with a transom or a side panel among them, are drawn. */
const PICKER_TYPES: WindowTypeId[] = ['single', 'double', 'triple', 'balconyDoor', 'balconyBlock'];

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

function PriceSelect({ id, label, items, value, onChange }: PriceSelectProps) {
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
