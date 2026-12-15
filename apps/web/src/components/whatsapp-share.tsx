import { whatsappLink } from '@wc/core';
import { Copy, MessageCircle, Share2 } from 'lucide-react';
import { type ReactNode, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { canShareFile, saveFile } from '@/lib/files';

interface WhatsAppShareProps {
  /** The message as it is first shown; it can be changed before sending. */
  text: string;
  /** The chat to open. With `null` WhatsApp asks whom to send to. */
  phone: string | null;
  file: File | null;
  /** Under the send button, as a warning about the number. */
  notes?: ReactNode;
  /** Next to "Copy text". */
  actions?: ReactNode;
}

/** A PDF with a message: "Share" on a phone, download and open the chat on a computer. */
export function WhatsAppShare({ text: first, phone, file, notes, actions }: WhatsAppShareProps) {
  const [text, setText] = useState(first);
  const textRef = useRef<HTMLTextAreaElement>(null);
  const link = whatsappLink(phone, text);
  const shareable = file !== null && canShareFile(file);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success('Текст скопирован');
    } catch {
      textRef.current?.select();
      toast.info('Скопируйте выделенный текст');
    }
  };

  const share = async () => {
    if (!file) return;
    try {
      await navigator.share({ files: [file], text });
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') return;
      toast.error('Не удалось открыть «Поделиться»');
    }
  };

  return (
    <div className="space-y-3 border-t pt-4">
      <h2 className="font-semibold">Отправить в WhatsApp</h2>
      <Textarea
        ref={textRef}
        aria-label="Текст сообщения"
        data-native-undo
        className="min-h-52 text-sm"
        value={text}
        onChange={(event) => setText(event.target.value)}
      />
      {shareable ? (
        <Button className="w-full" onClick={() => void share()}>
          <Share2 /> Поделиться PDF
        </Button>
      ) : (
        link && (
          <Button
            className="w-full"
            disabled={!file}
            onClick={() => {
              if (file) saveFile(file);
              window.open(link, '_blank', 'noopener');
            }}
          >
            <MessageCircle />{' '}
            {phone === null ? 'Скачать PDF и открыть WhatsApp' : 'Скачать PDF и открыть чат'}
          </Button>
        )
      )}
      {!shareable && link && (
        <p className="text-sm text-muted-foreground">
          {phone === null
            ? 'PDF скачается на компьютер. В WhatsApp выберите чат и перетащите PDF туда.'
            : 'PDF скачается на компьютер — перетащите его в открывшийся чат.'}
        </p>
      )}
      {notes}
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" size="sm" onClick={() => void copy()}>
          <Copy /> Копировать текст
        </Button>
        {actions}
      </div>
    </div>
  );
}
