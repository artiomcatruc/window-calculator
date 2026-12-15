import {
  type Cell,
  cellAt,
  type CellPath,
  cellRects,
  changeType,
  formatMoney,
  hasDoor,
  type Opening,
  type PriceList,
  profileColor,
  removeSection,
  sectionSizes,
  setCell,
  setSectionSize,
  sketchScale,
  splitCell,
  toCustom,
  type WindowConfig,
  type WindowTypeId,
  WINDOW_TYPES,
} from '@wc/core';
import { ArrowLeft, ArrowUp, Columns2, PencilRuler, Rows2, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { EmptyState, FieldLabel, Panel, ru } from '@/components/common';
import { NumberInput } from '@/components/number-input';
import { Sketch } from '@/components/sketch';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { HistoryButtons, useHistoryKeys } from '@/features/calc/calc-page';
import { TypeButton, TypeSketch } from '@/features/calc/config-form';
import { drawable } from '@/features/calc/preview-panel';
import { cn } from '@/lib/utils';
import { endGroup, useDraft } from '@/state/draft';
import { priceConfig, useActivePrices } from '@/state/use-pricing';
import { Choice, PriceSelect, Row } from './fields';

/** Ready products to start from: everything with one frame. */
const TEMPLATES = (Object.keys(WINDOW_TYPES) as WindowTypeId[]).filter(
  (id) => id !== 'custom' && WINDOW_TYPES[id].design,
);

/**
 * The product of the form drawn by hand. It lives in the same draft as the form, so it is kept
 * when the page is left and goes back and forward with the rest of the history.
 */
export function ConstructorPage() {
  const { active } = useActivePrices();
  const config = useDraft((draft) => draft.config);
  useHistoryKeys();

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="icon" asChild>
            <Link to="/" aria-label="К расчёту" title="К расчёту">
              <ArrowLeft />
            </Link>
          </Button>
          <h1 className="text-xl font-semibold md:text-2xl">Конструктор</h1>
        </div>
        <HistoryButtons />
      </div>
      {config.type === 'custom' && config.design ? (
        <Editor config={config} design={config.design} prices={active} />
      ) : (
        <EmptyState>
          <p>В расчёте сейчас готовое изделие.</p>
          <Button className="mt-4" onClick={() => useDraft.getState().openConstructor()}>
            <PencilRuler /> Открыть его в конструкторе
          </Button>
        </EmptyState>
      )}
    </>
  );
}

interface EditorProps {
  config: WindowConfig;
  design: Cell;
  prices: PriceList;
}

function Editor({ config, design, prices }: EditorProps) {
  const [chosen, setChosen] = useState<CellPath>([]);
  // After "back" the chosen part may be gone: then the whole frame is chosen.
  const path = cellAt(design, chosen) ? chosen : [];
  const result = useMemo(() => priceConfig(config, prices), [config, prices]);

  return (
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
      <Panel className="lg:sticky lg:top-4">
        <Drawing
          config={config}
          design={design}
          path={path}
          onChoose={setChosen}
          color={profileColor(config, prices)}
        />
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          {result.ok ? (
            <p className="num text-2xl font-semibold md:text-3xl" data-testid="price">
              {formatMoney(result.price.unitPrice, 'ru')}
            </p>
          ) : (
            <p className="rounded-lg bg-[#fbe7e2] px-3 py-2 text-[#9a2b15]" role="alert">
              {result.problem}
            </p>
          )}
          <Button asChild className="hidden md:inline-flex">
            <Link to="/">Готово</Link>
          </Button>
        </div>
      </Panel>

      <Panel className="space-y-5">
        <Sizes config={config} />
        <Materials config={config} prices={prices} />
        <PartForm config={config} design={design} path={path} onChoose={setChosen} />
        <Templates config={config} onChoose={setChosen} />
      </Panel>

      <div className="fixed inset-x-0 bottom-[calc(3.5rem+env(safe-area-inset-bottom))] z-30 flex items-center justify-between gap-3 border-t bg-card px-4 py-2 md:hidden">
        <p className="num text-lg font-semibold">
          {result.ok ? formatMoney(result.price.unitPrice, 'ru') : '—'}
        </p>
        <Button asChild>
          <Link to="/">Готово</Link>
        </Button>
      </div>
    </div>
  );
}

interface DrawingProps {
  config: WindowConfig;
  design: Cell;
  path: CellPath;
  onChoose: (path: CellPath) => void;
  color: string | undefined;
}

/** The sketch with a layer on top: a tap chooses a part, the chosen one is outlined. */
/** The sketch with a layer on top: a tap chooses a part, the chosen one is outlined. */
function Drawing({ config, design, path, onChoose, color }: DrawingProps) {
  const sketched = useMemo(() => drawable(config), [config]);
  const { viewBox, font, frame } = sketchScale(sketched, { dims: true });
  const parts = cellRects(design, sketched.width, sketched.height);
  const chosen = parts.find((part) => samePath(part.path, path));
  const label = font * 0.62;

  // The whole product fits; on a computer it takes the height of the screen.
  return (
    <div className="h-[55dvh] w-full rounded-lg bg-muted/60 p-2 lg:h-[calc(100dvh-15rem)] lg:min-h-96">
      <div className="relative size-full">
        <Sketch config={sketched} dims color={color} className="size-full" />
        <svg
          viewBox={viewBox}
          preserveAspectRatio="xMidYMid meet"
          className="absolute inset-0 size-full"
        >
          {parts
            .filter((part) => !part.cell.split)
            .map(({ path: at, rect }) => {
              const text = `${Math.round(rect.width)} × ${Math.round(rect.height)}`;
              return (
                <g
                  key={at.join('.')}
                  role="button"
                  tabIndex={0}
                  aria-label={`Часть ${partName(design, at)}, ${text} мм`}
                  className="cursor-pointer outline-none [&:focus-visible>rect]:fill-primary/15 [&:hover>rect]:fill-primary/10"
                  onClick={() => onChoose(at)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault();
                      onChoose(at);
                    }
                  }}
                >
                  <rect {...rect} fill="transparent" />
                  {rect.width > label * text.length * 0.6 && rect.height > label * 2 && (
                    <text
                      x={rect.x + rect.width / 2}
                      y={rect.y + rect.height / 2}
                      fontSize={label}
                      textAnchor="middle"
                      dominantBaseline="middle"
                      className="pointer-events-none fill-foreground"
                      paintOrder="stroke"
                      stroke="white"
                      strokeWidth={label * 0.25}
                    >
                      {text}
                    </text>
                  )}
                </g>
              );
            })}
          {chosen && (
            <rect
              {...chosen.rect}
              fill="none"
              stroke="#e4572e"
              strokeWidth={frame * 0.12}
              strokeDasharray={`${frame * 0.5} ${frame * 0.3}`}
              className="pointer-events-none"
            />
          )}
        </svg>
      </div>
    </div>
  );
}

const samePath = (a: CellPath, b: CellPath) =>
  a.length === b.length && a.every((v, i) => v === b[i]);

/** "колонка 2, ряд 1" from the frame down; "вся рама" for the frame itself. */
function partName(design: Cell, path: CellPath): string {
  if (path.length === 0) return 'вся рама';
  return path
    .map((index, depth) => {
      const owner = cellAt(design, path.slice(0, depth));
      return `${owner?.split?.dir === 'cols' ? 'колонка' : 'ряд'} ${index + 1}`;
    })
    .join(', ');
}

function Sizes({ config }: { config: WindowConfig }) {
  const patch = useDraft((draft) => draft.patchConfig);
  return (
    <div className="grid grid-cols-2 gap-3">
      {(['width', 'height'] as const).map((side) => (
        <div key={side}>
          <FieldLabel htmlFor={`d-${side}`}>{side === 'width' ? 'Ширина' : 'Высота'}</FieldLabel>
          <NumberInput
            id={`d-${side}`}
            suffix="мм"
            value={config[side]}
            onChange={(value) => patch({ [side]: value }, side)}
            onBlur={endGroup}
          />
        </div>
      ))}
    </div>
  );
}

/** Profile, glass, colour and threshold of the whole product. */
function Materials({ config, prices }: { config: WindowConfig; prices: PriceList }) {
  const patch = useDraft((draft) => draft.patchConfig);
  return (
    <div className="space-y-3">
      <PriceSelect
        id="d-profile"
        label="Профиль"
        items={prices.profiles}
        value={config.profileId}
        onChange={(profileId) => patch({ profileId })}
      />
      <PriceSelect
        id="d-glass"
        label="Стеклопакет"
        items={prices.glass}
        value={config.glassId}
        onChange={(glassId) => patch({ glassId })}
      />
      <Colors
        colors={prices.colors}
        value={config.colorId}
        onChange={(colorId) => patch({ colorId })}
      />
      {hasDoor(config) && (
        <Choice
          label="Порог"
          value={config.threshold ?? 'standard'}
          names={{ standard: 'Обычный', aluminium: 'Алюминиевый' }}
          onChange={(threshold) => patch({ threshold })}
        />
      )}
    </div>
  );
}

interface ColorsProps {
  colors: PriceList['colors'];
  value: string;
  onChange: (id: string) => void;
}

/** Shades of the price list as circles; the name and the extra charge of the chosen one beside. */
function Colors({ colors, value, onChange }: ColorsProps) {
  // Switched off colours stay visible only where they are already chosen.
  const visible = colors.filter((color) => color.active || color.id === value);
  const chosen = visible.find((color) => color.id === value);
  const title = (color: (typeof colors)[number]) =>
    color.percent > 0 ? `${color.name.ru}, +${color.percent}%` : color.name.ru;
  return (
    <div>
      <FieldLabel>
        Цвет:{' '}
        <span className={chosen ? 'text-foreground' : 'text-destructive'}>
          {chosen ? title(chosen) : 'такого нет в прайсе — выберите'}
        </span>
      </FieldLabel>
      <div role="radiogroup" aria-label="Цвет" className="flex flex-wrap gap-2.5">
        {visible.map((color) => (
          <button
            key={color.id}
            type="button"
            role="radio"
            aria-checked={color.id === value}
            aria-label={title(color)}
            title={title(color)}
            onClick={() => onChange(color.id)}
            className={cn(
              'size-9 rounded-full border border-black/15 transition-shadow outline-none focus-visible:ring-3 focus-visible:ring-ring/50 pointer-coarse:size-11',
              color.id === value && 'ring-2 ring-primary ring-offset-2',
            )}
            style={{ background: color.hex ?? '#ffffff' }}
          />
        ))}
      </div>
    </div>
  );
}

/** Three long names in a row do not fit on a phone. */
const OPENING_NAMES: Record<Opening, string> = {
  fixed: 'Глухая',
  turn: 'Поворотная',
  tiltTurn: 'Пов.-откидная',
};

interface PartFormProps {
  config: WindowConfig;
  design: Cell;
  path: CellPath;
  onChoose: (path: CellPath) => void;
}

function PartForm({ config, design, path, onChoose }: PartFormProps) {
  const patch = useDraft((draft) => draft.patchConfig);
  const cell = cellAt(design, path)!;
  const set = (next: Cell, group?: string) => patch({ design: next }, group);
  // A part inside a sash opens with it: its opening is set on the sash.
  const sashAt = [...Array(path.length).keys()]
    .map((depth) => path.slice(0, depth))
    .find((at) => cellAt(design, at)?.opening !== 'fixed');
  const parentAt = path.slice(0, -1);
  const parent = path.length > 0 ? cellAt(design, parentAt) : undefined;

  return (
    <div className="space-y-4 border-t pt-4">
      <div className="flex items-center justify-between gap-3">
        <p className="font-medium">
          Выбрано: <span className="text-muted-foreground">{partName(design, path)}</span>
        </p>
        {path.length > 0 && (
          <Button variant="outline" size="sm" onClick={() => onChoose(parentAt)}>
            <ArrowUp /> Выше
          </Button>
        )}
      </div>
      <p className="-mt-2 text-sm text-muted-foreground">
        Нажмите на часть эскиза, чтобы выбрать её.
      </p>

      {sashAt ? (
        <Row label="Открывание">
          <p className="text-sm text-muted-foreground">
            Часть створки.{' '}
            <button
              type="button"
              className="text-primary underline"
              onClick={() => onChoose(sashAt)}
            >
              Выбрать створку
            </button>
          </p>
        </Row>
      ) : (
        <>
          <Choice
            label="Открывание"
            value={cell.opening}
            names={OPENING_NAMES}
            onChange={(opening) => set(setCell(design, path, { opening }))}
          />
          {cell.opening !== 'fixed' && (
            <>
              <Choice
                label="Петли"
                value={cell.hinge}
                names={{ left: 'Слева', right: 'Справа' }}
                onChange={(hinge) => set(setCell(design, path, { hinge }))}
              />
              <Row label="">
                <label className="flex min-h-10 items-center gap-2.5">
                  <Checkbox
                    checked={cell.door}
                    onCheckedChange={(on) => set(setCell(design, path, { door: on === true }))}
                  />
                  Дверная створка: дверные цены и порог
                </label>
              </Row>
            </>
          )}
        </>
      )}

      {!cell.split && (
        <Choice
          label="Заполнение"
          value={cell.fill}
          names={{ glass: 'Стекло', sandwich: 'Сэндвич-панель' }}
          onChange={(fill) => set(setCell(design, path, { fill }))}
        />
      )}

      <Row label="Импост">
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => set(splitCell(design, path, 'cols'))}>
            <Columns2 /> Поставить вертикальный
          </Button>
          <Button variant="outline" onClick={() => set(splitCell(design, path, 'rows'))}>
            <Rows2 /> Поставить горизонтальный
          </Button>
          {path.length > 0 && (
            <Button
              variant="outline"
              onClick={() => {
                set(removeSection(design, path));
                onChoose(parentAt);
              }}
            >
              <Trash2 /> Убрать эту часть
            </Button>
          )}
        </div>
      </Row>

      {parent?.split && (
        <SectionSizes config={config} design={design} at={parentAt} current={path.at(-1)} />
      )}
      {cell.split && <SectionSizes config={config} design={design} at={path} />}
    </div>
  );
}

interface SectionSizesProps {
  config: WindowConfig;
  design: Cell;
  /** The split part whose sections are shown. */
  at: CellPath;
  /** The chosen section among them. */
  current?: number;
}

/** Widths of columns or heights of rows; an empty one takes an equal share of the rest. */
function SectionSizes({ config, design, at, current }: SectionSizesProps) {
  const patch = useDraft((draft) => draft.patchConfig);
  const owner = cellAt(design, at)!;
  const split = owner.split!;
  const rect = cellRects(design, config.width, config.height).find((part) =>
    samePath(part.path, at),
  )!.rect;
  const cols = split.dir === 'cols';
  const sizes = sectionSizes(cols ? rect.width : rect.height, split.parts);
  const span = Math.round(cols ? rect.width : rect.height);

  return (
    <div>
      <FieldLabel>
        {cols ? 'Ширины колонок' : 'Высоты рядов'} в части «{partName(design, at)}», всего {span} мм
      </FieldLabel>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {split.parts.map((part, i) => {
          const name = `${cols ? 'Колонка' : 'Ряд'} ${i + 1}`;
          return (
            <div key={i}>
              <span
                className={cn('text-xs', i === current ? 'font-semibold' : 'text-muted-foreground')}
              >
                {name}
              </span>
              <NumberInput
                aria-label={`${name}, мм`}
                suffix="мм"
                placeholder={`авто ${Math.round(sizes[i] ?? 0)}`}
                className={cn(i === current && 'border-primary')}
                value={part.size ?? 0}
                onChange={(value) =>
                  patch(
                    { design: setSectionSize(design, [...at, i], value === 0 ? null : value) },
                    `size:${[...at, i].join('.')}`,
                  )
                }
                onBlur={endGroup}
              />
            </div>
          );
        })}
      </div>
      <p className="mt-1.5 text-xs text-muted-foreground">Пустое поле делит остаток поровну.</p>
    </div>
  );
}

function Templates({
  config,
  onChoose,
}: {
  config: WindowConfig;
  onChoose: (path: CellPath) => void;
}) {
  const setConfig = useDraft((draft) => draft.setConfig);
  return (
    <div className="border-t pt-4">
      <FieldLabel>Начать с готового</FieldLabel>
      <div className="grid grid-cols-3 gap-2">
        {TEMPLATES.map((id) => (
          <TypeButton
            key={id}
            pressed={false}
            onClick={() => {
              setConfig(toCustom(changeType(config, id)));
              onChoose([]);
            }}
          >
            <TypeSketch id={id} />
            {ru.types[id]}
          </TypeButton>
        ))}
      </div>
    </div>
  );
}
