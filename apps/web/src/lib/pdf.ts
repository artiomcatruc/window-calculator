import type { Lang, Offer } from '@wc/core';
import { offerDocument, pdfFileName } from './pdf-document';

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

export async function createOfferPdf(offer: Offer, lang: Lang): Promise<File> {
  loading ??= loadPdfMake().catch((error: unknown) => {
    loading = undefined;
    throw error;
  });
  const pdfMake = await loading;
  const blob = await pdfMake.createPdf(offerDocument(offer, lang)).getBlob();
  return new File([blob], pdfFileName(offer, lang), { type: 'application/pdf' });
}
