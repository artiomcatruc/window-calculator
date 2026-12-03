import { zodResolver } from '@hookform/resolvers/zod';
import { type Client, type ClientInput, clientInputSchema, normalizePhone } from '@wc/core';
import { useEffect } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { toast } from 'sonner';
import { FieldLabel } from '@/components/common';
import { LangToggle } from '@/components/lang-toggle';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useSaveClient } from '@/lib/queries';

const EMPTY: ClientInput = { name: '', phone: '', address: '', note: '', lang: 'ru' };

interface ClientDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  client?: Client | null;
  onSaved?: (client: Client) => void;
}

export function ClientDialog({ open, onOpenChange, client, onSaved }: ClientDialogProps) {
  const save = useSaveClient();
  const form = useForm<ClientInput>({
    resolver: zodResolver(clientInputSchema),
    defaultValues: EMPTY,
  });
  const { reset } = form;
  const phone = useWatch({ control: form.control, name: 'phone' });
  const phoneWarning = phone.trim() !== '' && normalizePhone(phone) === null;

  useEffect(() => {
    if (!open) return;
    reset(
      client
        ? {
            name: client.name,
            phone: client.phone,
            address: client.address,
            note: client.note,
            lang: client.lang,
          }
        : EMPTY,
    );
  }, [open, client, reset]);

  const submit = form.handleSubmit(async (input) => {
    const saved = await save.mutateAsync({ id: client?.id, input }).catch(() => null);
    if (!saved) return;
    toast.success(client ? 'Изменения сохранены' : 'Клиент добавлен');
    onSaved?.(saved);
    onOpenChange(false);
  });

  const { errors } = form.formState;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{client ? 'Изменить клиента' : 'Новый клиент'}</DialogTitle>
          <DialogDescription className="sr-only">Данные клиента для оферты</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4" noValidate>
          <div>
            <FieldLabel htmlFor="c-name">Имя</FieldLabel>
            <Input
              id="c-name"
              autoComplete="off"
              aria-invalid={errors.name !== undefined}
              {...form.register('name')}
            />
            {errors.name && <p className="mt-1 text-sm text-destructive">{errors.name.message}</p>}
          </div>
          <div>
            <FieldLabel htmlFor="c-phone">Телефон</FieldLabel>
            <Input
              id="c-phone"
              type="tel"
              autoComplete="off"
              placeholder="069 123 456"
              {...form.register('phone')}
            />
            {phoneWarning && (
              <p className="mt-1 text-sm text-seal">
                По этому номеру не получится открыть WhatsApp
              </p>
            )}
          </div>
          <div>
            <FieldLabel htmlFor="c-address">Адрес объекта</FieldLabel>
            <Input id="c-address" autoComplete="off" {...form.register('address')} />
          </div>
          <div>
            <FieldLabel htmlFor="c-note">Заметка</FieldLabel>
            <Textarea id="c-note" placeholder="Этаж, замер, пожелания" {...form.register('note')} />
          </div>
          <div>
            <FieldLabel>Язык оферт</FieldLabel>
            <Controller
              control={form.control}
              name="lang"
              render={({ field }) => (
                <LangToggle value={field.value} onChange={field.onChange} label="Язык оферт" />
              )}
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Отмена
            </Button>
            <Button type="submit" disabled={save.isPending}>
              {client ? 'Сохранить' : 'Добавить клиента'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
