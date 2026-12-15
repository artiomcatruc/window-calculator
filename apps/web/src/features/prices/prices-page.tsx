import { zodResolver } from '@hookform/resolvers/zod';
import {
  backupSchema,
  BUILTIN_ROWS,
  type BuiltinRow,
  builtinRow,
  HARDWARE,
  type Hardware,
  newId,
  type PriceList,
  priceListSchema,
  todayInChisinau,
  WORK_UNITS,
  type WorkUnit,
} from '@wc/core';
import { Download, Plus, Upload } from 'lucide-react';
import { type ReactNode, useRef, useState } from 'react';
import {
  type Control,
  Controller,
  type FieldErrors,
  type FieldPath,
  FormProvider,
  useFieldArray,
  useForm,
  useFormContext,
  useWatch,
} from 'react-hook-form';
import { useBlocker } from 'react-router';
import { toast } from 'sonner';
import { ConfirmDialog, FieldLabel, LoadState, Panel, ru } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { errorText } from '@/lib/api';
import { saveFile } from '@/lib/files';
import { cn } from '@/lib/utils';
import { fetchBackup, useImport, usePrices, useSavePrices } from '@/lib/queries';

export function PricesPage() {
  const prices = usePrices();
  return (
    <LoadState query={prices}>
      {prices.data && <PricesForm key={prices.data.updatedAt} prices={prices.data.prices} />}
    </LoadState>
  );
}

function firstError(errors: FieldErrors): string | null {
  for (const value of Object.values(errors)) {
    if (!value) continue;
    if (typeof value.message === 'string') return value.message;
    if (typeof value === 'object') {
      const nested = firstError(value as FieldErrors);
      if (nested) return nested;
    }
  }
  return null;
}

const isHardware = (key: BuiltinRow): key is Hardware =>
  (HARDWARE as readonly string[]).includes(key);

/** The form edits every built-in row, also in a price list that does not describe them yet. */
/** Every row of the form filled in, also in price lists saved before a field existed. */
const withRows = (prices: PriceList): PriceList => ({
  ...prices,
  colors: prices.colors.map((color) => ({ ...color, hex: color.hex ?? WHITE })),
  rows: Object.fromEntries(BUILTIN_ROWS.map((key) => [key, builtinRow(prices, key)])),
});

const WHITE = '#ffffff';

function PricesForm({ prices }: { prices: PriceList }) {
  const save = useSavePrices();
  const form = useForm<PriceList>({
    resolver: zodResolver(priceListSchema),
    defaultValues: withRows(prices),
  });
  const { isDirty, errors } = form.formState;
  const blocker = useBlocker(isDirty && !save.isPending);

  const submit = form.handleSubmit(
    async (values) => {
      const saved = await save.mutateAsync(values).catch(() => null);
      if (!saved) return;
      form.reset(values);
      toast.success('Прайс сохранён. Сохранённые оферты не изменились');
    },
    (invalid) => toast.error(firstError(invalid) ?? 'Проверьте выделенные поля'),
  );

  return (
    <FormProvider {...form}>
      <form onSubmit={submit} noValidate>
        <div className="mb-4">
          <h1 className="text-xl font-semibold md:text-2xl">Прайс и условия</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Цены в леях. Если румынское название пустое, в оферте будет русское.
          </p>
        </div>

        <div className="space-y-5">
          <ItemsPanel
            name="profiles"
            title="Профили"
            hint="Лей за метр, сэндвич-панель — за м². Импост считается по цене рамы, порог — по ширине двери"
            empty={{
              note: { ru: '', ro: '' },
              frame: 0,
              sash: 0,
              doorFrame: 0,
              doorSash: 0,
              bead: 0,
              threshold: 0,
              aluminiumThreshold: 0,
              sandwich: 0,
            }}
          />
          <ItemsPanel
            name="glass"
            title="Стеклопакеты"
            hint="Стеклопакет меньше 0,3 м² считается как 0,3 м²"
            valueLabel="Лей за м²"
            empty={{ pricePerM2: 0 }}
          />
          <ItemsPanel
            name="colors"
            title="Цвет"
            hint="Оттенок – цвет профиля на эскизе в конструкторе и в оферте"
            valueLabel="Надбавка, %"
            empty={{ percent: 0, hex: WHITE }}
          />

          <Panel>
            <h2 className="text-lg font-semibold">Фурнитура, работы, комплектация</h2>
            <p className="mb-4 text-sm text-muted-foreground">
              Выберите, во что измерять каждую строку. Процент берётся от всей позиции.
            </p>
            <WorkRows />
          </Panel>

          <Panel>
            <h2 className="mb-4 text-lg font-semibold">Условия оферты</h2>
            <div className="mb-4 max-w-40">
              <FieldLabel htmlFor="terms.validDays">Действует, дней</FieldLabel>
              <ScaledInput name="terms.validDays" scale={1} />
            </div>
            <div className="grid gap-3 md:grid-cols-2">
              <div>
                <FieldLabel htmlFor="note-ru">Текст внизу оферты, русский</FieldLabel>
                <Textarea id="note-ru" className="min-h-28" {...form.register('terms.note.ru')} />
              </div>
              <div>
                <FieldLabel htmlFor="note-ro">Текст внизу оферты, румынский</FieldLabel>
                <Textarea
                  id="note-ro"
                  lang="ro"
                  className="min-h-28"
                  {...form.register('terms.note.ro')}
                />
              </div>
            </div>
          </Panel>

          <BackupPanel dirty={isDirty} />
        </div>

        {isDirty && (
          <div className="fixed inset-x-0 bottom-[calc(3.5rem+env(safe-area-inset-bottom))] z-30 border-t bg-card md:bottom-0">
            <div className="mx-auto flex max-w-7xl items-center justify-end gap-2 px-4 py-3 md:px-6">
              <p className="mr-auto text-sm text-muted-foreground">
                {firstError(errors) ?? 'Есть несохранённые изменения'}
              </p>
              <Button type="button" variant="outline" onClick={() => form.reset(withRows(prices))}>
                Отменить
              </Button>
              <Button type="submit" disabled={save.isPending}>
                Сохранить прайс
              </Button>
            </div>
          </div>
        )}
      </form>

      <ConfirmDialog
        open={blocker.state === 'blocked'}
        onOpenChange={(open) => !open && blocker.state === 'blocked' && blocker.reset()}
        title="Прайс не сохранён"
        description="Если уйти со страницы, изменения пропадут."
        action="Уйти без сохранения"
        onConfirm={() => blocker.state === 'blocked' && blocker.proceed()}
      />
    </FormProvider>
  );
}

const UNIT_NAMES: Record<WorkUnit, string> = {
  m: 'За метр',
  m2: 'За м²',
  pcs: 'За штуку',
  percent: 'Процент',
};
const PRICE_LABELS: Record<WorkUnit, string> = {
  m: 'Лей за м',
  m2: 'Лей за м²',
  pcs: 'Лей за шт.',
  percent: 'Процент',
};

const WORK_ROW =
  'grid grid-cols-2 items-end gap-3 py-3 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_9rem_8rem_8.5rem]';

/** Fittings, built-in rows and own ones: all edited the same way, switched off and not deleted. */
function WorkRows() {
  const { control } = useFormContext<PriceList>();
  const { fields, append } = useFieldArray({ control, name: 'works', keyName: 'key' });
  const [rows, works] = useWatch({ control, name: ['rows', 'works'] });

  return (
    <>
      <ul className="divide-y">
        {BUILTIN_ROWS.map((key) => (
          <WorkRow
            key={key}
            path={`rows.${key}`}
            price={isHardware(key) ? `hardware.${key}` : `extras.${key}`}
            label={isHardware(key) ? ru.hardware[key] : ru.extras[key]}
            unit={rows?.[key]?.unit ?? 'pcs'}
          />
        ))}
        {fields.map((field, i) => (
          <WorkRow
            key={field.key}
            path={`works.${i}`}
            price={`works.${i}.price`}
            label={`Своя строка ${i + 1}`}
            unit={works?.[i]?.unit ?? 'pcs'}
          />
        ))}
      </ul>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="mt-2"
        onClick={() =>
          append({ id: newId(), name: { ru: '', ro: '' }, unit: 'pcs', price: 0, active: true })
        }
      >
        <Plus /> Добавить строку
      </Button>
    </>
  );
}

interface WorkRowProps {
  path: `rows.${BuiltinRow}` | `works.${number}`;
  price: NumberPath;
  label: string;
  unit: WorkUnit;
}

function WorkRow({ path, price, label, unit }: WorkRowProps) {
  const { control, register } = useFormContext<PriceList>();
  return (
    <li className={WORK_ROW}>
      <Cell label="Название">
        <Input aria-label={`${label}: название`} {...register(`${path}.name.ru`)} />
      </Cell>
      <Cell label="По-румынски">
        <Input
          lang="ro"
          aria-label={`${label}: румынское название`}
          {...register(`${path}.name.ro`)}
        />
      </Cell>
      <Cell label="Как считать">
        <Controller
          control={control}
          name={`${path}.unit`}
          render={({ field }) => (
            <Select value={field.value ?? unit} onValueChange={field.onChange}>
              <SelectTrigger className="w-full" aria-label={`${label}: как считать`}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {WORK_UNITS.map((option) => (
                  <SelectItem key={option} value={option}>
                    {UNIT_NAMES[option]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        />
      </Cell>
      <PriceCell name={price} label={label} unit={unit} />
      <Controller
        control={control}
        name={`${path}.active`}
        render={({ field }) => (
          <label className="flex h-9 items-center gap-2 text-sm pointer-coarse:h-11">
            <Switch checked={field.value ?? true} onCheckedChange={field.onChange} />
            Показывать
          </label>
        )}
      />
    </li>
  );
}

/** Money is kept in hundredths, a percent too: the same input shows lei or %. */
function PriceCell(props: { name: NumberPath; label: string; unit: WorkUnit }) {
  return (
    <div>
      <FieldLabel htmlFor={props.name}>{PRICE_LABELS[props.unit]}</FieldLabel>
      <ScaledInput name={props.name} scale={100} label={`${props.label}: цена`} />
    </div>
  );
}

const PROFILE_PRICES = [
  ['frame', 'Рама окна, м'],
  ['sash', 'Створка окна, м'],
  ['doorFrame', 'Рама двери, м'],
  ['doorSash', 'Створка двери, м'],
  ['bead', 'Штапик, м'],
  ['threshold', 'Порог обычный, м'],
  ['aluminiumThreshold', 'Порог алюминиевый, м'],
  ['sandwich', 'Сэндвич-панель, м²'],
] as const;

interface ItemsPanelProps {
  name: 'profiles' | 'glass' | 'colors';
  title: string;
  hint?: string;
  /** Label of the single price; profiles have several, per metre. */
  valueLabel?: string;
  empty: object;
}

/** Rows are switched off, not deleted: saved offers refer to them. */
function ItemsPanel({ name, title, hint, valueLabel, empty }: ItemsPanelProps) {
  const { control, register } = useFormContext<PriceList>();
  const { fields, append } = useFieldArray({ control, name, keyName: 'key' });
  const listError = useFormContext<PriceList>().formState.errors[name];

  return (
    <Panel>
      <div className="mb-3">
        <h2 className="text-lg font-semibold">{title}</h2>
        {hint && <p className="text-sm text-muted-foreground">{hint}</p>}
      </div>
      <ul className="divide-y">
        {fields.map((field, i) => (
          <li
            key={field.key}
            className={cn(
              'grid grid-cols-2 items-end gap-3 py-3 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_8rem_auto]',
              name === 'colors' && 'md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_8rem_5rem_auto]',
            )}
          >
            <Cell label="Название">
              <Input
                aria-label={`${title}, строка ${i + 1}: название`}
                {...register(`${name}.${i}.name.ru`)}
              />
            </Cell>
            <Cell label="По-румынски">
              <Input
                lang="ro"
                aria-label={`${title}, строка ${i + 1}: румынское название`}
                {...register(`${name}.${i}.name.ro`)}
              />
            </Cell>
            {name === 'profiles' && (
              <>
                <Cell label="Описание" className="md:col-start-1 md:row-start-2">
                  <Input
                    aria-label={`${title}, строка ${i + 1}: описание`}
                    {...register(`profiles.${i}.note.ru`)}
                  />
                </Cell>
                <Cell label="Описание по-румынски" className="md:col-start-2 md:row-start-2">
                  <Input
                    lang="ro"
                    aria-label={`${title}, строка ${i + 1}: румынское описание`}
                    {...register(`profiles.${i}.note.ro`)}
                  />
                </Cell>
              </>
            )}
            {name === 'profiles' ? (
              <div className="col-span-full grid grid-cols-2 gap-3 sm:grid-cols-4">
                {PROFILE_PRICES.map(([part, label]) => (
                  <div key={part}>
                    <FieldLabel htmlFor={`profiles.${i}.${part}`}>{label}</FieldLabel>
                    <MoneyInput name={`profiles.${i}.${part}`} />
                  </div>
                ))}
              </div>
            ) : (
              <Cell label={valueLabel ?? ''} className="md:col-start-3 md:row-start-1">
                {name === 'colors' ? (
                  <ScaledInput name={`colors.${i}.percent`} scale={1} />
                ) : (
                  <MoneyInput name={`${name}.${i}.pricePerM2`} />
                )}
              </Cell>
            )}
            {name === 'colors' && (
              <Cell label="Оттенок" className="md:col-start-4 md:row-start-1">
                <input
                  type="color"
                  aria-label={`${title}, строка ${i + 1}: оттенок`}
                  className="h-9 w-full cursor-pointer rounded-lg border border-input bg-transparent p-1 pointer-coarse:h-11"
                  {...register(`colors.${i}.hex`)}
                />
              </Cell>
            )}
            <Controller
              control={control as Control<PriceList>}
              name={`${name}.${i}.active`}
              render={({ field: active }) => (
                <label
                  className={cn(
                    'flex h-9 items-center gap-2 text-sm md:col-start-4 md:row-start-1 pointer-coarse:h-11',
                    name === 'colors' && 'md:col-start-5',
                  )}
                >
                  <Switch checked={active.value} onCheckedChange={active.onChange} />
                  Показывать
                </label>
              )}
            />
          </li>
        ))}
      </ul>
      {listError?.root?.message && (
        <p className="text-sm text-destructive">{listError.root.message}</p>
      )}
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="mt-2"
        onClick={() =>
          append({
            id: newId(),
            name: { ru: '', ro: '' },
            active: true,
            ...empty,
          } as never)
        }
      >
        <Plus /> Добавить
      </Button>
    </Panel>
  );
}

function Cell(props: { label: string; className?: string; children: ReactNode }) {
  return (
    <div className={props.className}>
      <FieldLabel>{props.label}</FieldLabel>
      {props.children}
    </div>
  );
}

type NumberPath = Extract<
  FieldPath<PriceList>,
  | `${string}.pricePerM2`
  | `profiles.${number}.${(typeof PROFILE_PRICES)[number][0]}`
  | `${string}.percent`
  | `${string}.price`
  | `hardware.${string}`
  | `extras.${string}`
  | 'terms.validDays'
>;

const MoneyInput = ({ name }: { name: NumberPath }) => <ScaledInput name={name} scale={100} />;

/** Shows the value divided by `scale`: money is kept in bani and edited in lei. */
function ScaledInput({ name, scale, label }: { name: NumberPath; scale: number; label?: string }) {
  const { control } = useFormContext<PriceList>();
  return (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState }) => (
        <NumberText
          id={name}
          label={label}
          value={Number(field.value) / scale}
          invalid={fieldState.invalid}
          onChange={(value) => field.onChange(Math.round(value * scale * 100) / 100)}
          onBlur={field.onBlur}
        />
      )}
    />
  );
}

function NumberText(props: {
  id: string;
  label?: string | undefined;
  value: number;
  invalid: boolean;
  onChange: (value: number) => void;
  onBlur: () => void;
}) {
  const [text, setText] = useState<string | null>(null);
  const shown = text ?? (Number.isNaN(props.value) ? '' : String(props.value).replace('.', ','));
  return (
    <Input
      id={props.id}
      aria-label={props.label}
      inputMode="decimal"
      autoComplete="off"
      className="tabular-nums"
      aria-invalid={props.invalid}
      value={shown}
      onChange={(event) => {
        const next = event.target.value;
        setText(next);
        const trimmed = next.trim().replace(',', '.').replace(/\s/g, '');
        props.onChange(trimmed === '' ? Number.NaN : Number(trimmed));
      }}
      onBlur={() => {
        setText(null);
        props.onBlur();
      }}
    />
  );
}

function BackupPanel({ dirty }: { dirty: boolean }) {
  const importBackup = useImport();
  const fileRef = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<{ name: string; data: unknown } | null>(null);

  const download = async () => {
    try {
      const backup = await fetchBackup();
      const name = `windows-backup-${todayInChisinau()}.json`;
      saveFile(new File([JSON.stringify(backup, null, 1)], name, { type: 'application/json' }));
    } catch (error) {
      toast.error(errorText(error));
    }
  };

  const choose = async (file: File | undefined) => {
    if (!file) return;
    try {
      const data: unknown = JSON.parse(await file.text());
      backupSchema.parse(data);
      setPending({ name: file.name, data });
    } catch {
      toast.error('Это не файл резервной копии или он повреждён');
    }
  };

  return (
    <Panel>
      <h2 className="text-lg font-semibold">Резервная копия</h2>
      <p className="mt-1 mb-3 text-sm text-muted-foreground">
        Клиенты, оферты и прайс одним файлом. Храните его в надёжном месте: в нём телефоны и адреса.
      </p>
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" onClick={() => void download()}>
          <Download /> Скачать копию
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={dirty || importBackup.isPending}
          title={dirty ? 'Сначала сохраните или отмените изменения прайса' : undefined}
          onClick={() => fileRef.current?.click()}
        >
          <Upload /> Загрузить копию
        </Button>
        <input
          ref={fileRef}
          type="file"
          accept=".json,application/json"
          className="hidden"
          onChange={(event) => {
            void choose(event.target.files?.[0]);
            event.target.value = '';
          }}
        />
      </div>
      <ConfirmDialog
        open={pending !== null}
        onOpenChange={(open) => !open && setPending(null)}
        title="Загрузить копию?"
        description={`Прайс заменится на прайс из файла ${pending?.name ?? ''}. Клиенты и оферты с теми же номерами перезапишутся, остальные останутся.`}
        action="Загрузить"
        onConfirm={() =>
          importBackup.mutate(pending?.data, {
            onSuccess: ({ clients, offers }) =>
              toast.success(`Загружено: клиентов ${clients}, оферт ${offers}`),
          })
        }
      />
    </Panel>
  );
}
