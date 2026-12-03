import {
  type Lang,
  normalizePhone,
  type Offer,
  offerMessage,
  type OfferPatch,
  whatsappLink,
} from '@wc/core';
import { ArrowLeft, Copy, Download, MessageCircle, Pencil, Share2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { toast } from 'sonner';
import { FieldLabel, LoadState, Panel, StatusSelect } from '@/components/common';
import { LangToggle } from '@/components/lang-toggle';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { canShareFile, saveFile } from '@/lib/files';
import { createOfferPdf } from '@/lib/pdf';
import { useOffer, usePatchOffer } from '@/lib/queries';
import { isDraftEmpty, useDraft } from '@/state/draft';
import { OfferView } from './offer-view';

export function OfferPage() {
  const { id = '' } = useParams();
  const query = useOffer(id);
  return <LoadState query={query}>{query.data && <LoadedOffer offer={query.data} />}</LoadState>;
}

/** The PDF is made in advance: a phone allows sharing only right after a tap. */
function useOfferPdf(offer: Offer, lang: Lang) {
  const [result, setResult] = useState<{ key: string; file: File | null }>();
  const key = JSON.stringify([offer.id, offer.date, offer.total, offer.items, offer.client, lang]);
  useEffect(() => {
    let cancelled = false;
    createOfferPdf(offer, lang).then(
      (file) => !cancelled && setResult({ key, file }),
      (error: unknown) => {
        console.error(error);
        if (!cancelled) setResult({ key, file: null });
      },
    );
    return () => {
      cancelled = true;
    };
    // `key` holds everything the PDF is made of
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  if (result?.key !== key) return { file: null, state: 'loading' as const };
  return result.file
    ? { file: result.file, state: 'ready' as const }
    : { file: null, state: 'failed' as const };
}

/** Opens a saved offer in the calculator. The draft that was there can be returned with "Back". */
export function useEditOffer() {
  const navigate = useNavigate();
  return (offer: Offer) => {
    const draft = useDraft.getState();
    const hadDraft = !isDraftEmpty(draft) && draft.offer?.id !== offer.id;
    draft.loadOffer(offer);
    if (hadDraft) toast.info('Прежний черновик можно вернуть кнопкой «Назад»');
    void navigate('/');
  };
}

function LoadedOffer({ offer }: { offer: Offer }) {
  const patchOffer = usePatchOffer();
  const editOffer = useEditOffer();
  const pdf = useOfferPdf(offer, offer.lang);
  const patch = (change: OfferPatch) => patchOffer.mutate({ id: offer.id, patch: change });

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-2">
        <Button asChild variant="ghost" size="icon" className="-ml-2">
          <Link to="/offers" aria-label="К списку оферт">
            <ArrowLeft />
          </Link>
        </Button>
        <h1 className="text-xl font-semibold md:text-2xl">Оферта {offer.number}</h1>
        <StatusSelect value={offer.status} onChange={(status) => patch({ status })} />
        <Button variant="outline" className="ml-auto" onClick={() => editOffer(offer)}>
          <Pencil /> Изменить
        </Button>
      </div>
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <OfferView offer={offer} lang={offer.lang} />
        <Panel className="order-first space-y-5 lg:order-last">
          <div>
            <FieldLabel>Язык оферты</FieldLabel>
            <LangToggle
              value={offer.lang}
              onChange={(lang) => patch({ lang })}
              label="Язык оферты"
            />
          </div>
          <Button
            className="w-full"
            disabled={!pdf.file}
            onClick={() => pdf.file && saveFile(pdf.file)}
          >
            <Download />
            {pdf.state === 'loading' ? 'Готовлю PDF…' : 'Скачать PDF'}
          </Button>
          {pdf.state === 'failed' && (
            <p className="text-sm text-destructive">PDF не получился. Обновите страницу.</p>
          )}
          <WhatsAppBlock key={`${offer.lang}-${offer.total}`} offer={offer} file={pdf.file} />
        </Panel>
      </div>
    </>
  );
}

function WhatsAppBlock({ offer, file }: { offer: Offer; file: File | null }) {
  const patchOffer = usePatchOffer();
  const [text, setText] = useState(() =>
    offerMessage(
      {
        number: offer.number,
        date: offer.date,
        validDays: offer.prices.terms.validDays,
        clientName: offer.client.name,
        items: offer.items,
        discountPct: offer.discountPct,
        totals: offer,
      },
      offer.lang,
    ),
  );
  const textRef = useRef<HTMLTextAreaElement>(null);
  const link = whatsappLink(offer.client.phone, text);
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
            <MessageCircle /> Скачать PDF и открыть чат
          </Button>
        )
      )}
      {!shareable && link && (
        <p className="text-sm text-muted-foreground">
          PDF скачается на компьютер — перетащите его в открывшийся чат.
        </p>
      )}
      {normalizePhone(offer.client.phone) === null && (
        <p className="text-sm text-seal">
          {offer.client.phone
            ? 'Номер клиента не подходит для WhatsApp — проверьте его в карточке.'
            : 'У клиента нет телефона — чат открыть не получится.'}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" size="sm" onClick={() => void copy()}>
          <Copy /> Копировать текст
        </Button>
        {offer.status === 'draft' && (
          <Button
            variant="outline"
            size="sm"
            onClick={() => patchOffer.mutate({ id: offer.id, patch: { status: 'sent' } })}
          >
            Отметить «Отправлена»
          </Button>
        )}
      </div>
    </div>
  );
}
