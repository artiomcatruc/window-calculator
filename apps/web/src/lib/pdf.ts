import type { Lang, Offer } from '@wc/core';
import type { TDocumentDefinitions } from 'pdfmake/interfaces';
import { useEffect, useState } from 'react';
import { offerDocument, pdfFileName } from './pdf-document';
import { workshopFileName } from './workshop';
import { workshopDocument } from './workshop-document';

/** pdfmake with fonts is about 2 MB, so it is loaded only when an offer is opened. */
const loadPdfMake = async () => {
  const [{ default: pdfMake }, { default: fonts }] = await Promise.all([
    import('pdfmake/build/pdfmake'),
    import('pdfmake/build/fonts/Roboto'),
  ]);
  pdfMake.addFontContainer(fonts);
  return pdfMake;
};

let loading: ReturnType<typeof loadPdfMake> | undefined;

async function createPdf(document: TDocumentDefinitions, name: string): Promise<File> {
  loading ??= loadPdfMake().catch((error: unknown) => {
    loading = undefined;
    throw error;
  });
  const pdfMake = await loading;
  const blob = await pdfMake.createPdf(document).getBlob();
  return new File([blob], name, { type: 'application/pdf' });
}

export const createOfferPdf = (offer: Offer, lang: Lang) =>
  createPdf(offerDocument(offer, lang), pdfFileName(offer, lang));

export const createWorkshopPdf = (offer: Offer) =>
  createPdf(workshopDocument(offer), workshopFileName(offer));

/**
 * The PDF is made in advance: a phone allows sharing only right after a tap.
 * `key` holds everything the PDF is made of.
 */
export function usePdf(key: string, make: () => Promise<File>) {
  const [result, setResult] = useState<{ key: string; file: File | null }>();
  useEffect(() => {
    let cancelled = false;
    make().then(
      (file) => !cancelled && setResult({ key, file }),
      (error: unknown) => {
        console.error(error);
        if (!cancelled) setResult({ key, file: null });
      },
    );
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  if (result?.key !== key) return { file: null, state: 'loading' as const };
  return result.file
    ? { file: result.file, state: 'ready' as const }
    : { file: null, state: 'failed' as const };
}
