import { type Offer, positionSpec, profileColor } from '@wc/core';
import { ArrowLeft, Download } from 'lucide-react';
import { Link, useParams } from 'react-router';
import { LoadState, Panel } from '@/components/common';
import { Sketch } from '@/components/sketch';
import { Button } from '@/components/ui/button';
import { WhatsAppShare } from '@/components/whatsapp-share';
import { saveFile } from '@/lib/files';
import { createWorkshopPdf, usePdf } from '@/lib/pdf';
import { useOffer } from '@/lib/queries';
import { cn } from '@/lib/utils';
import {
  itemTitle,
  SHEET_NOTE,
  type SheetTable,
  workshopMessage,
  workshopTables,
} from '@/lib/workshop';

/** Every size of the products of an offer, without prices, to send to the workers. */
export function WorkshopPage() {
  const { id = '' } = useParams();
  const query = useOffer(id);
  return <LoadState query={query}>{query.data && <Sizes offer={query.data} />}</LoadState>;
}

function Sizes({ offer }: { offer: Offer }) {
  const pdf = usePdf(JSON.stringify([offer.id, offer.date, offer.items, offer.client]), () =>
    createWorkshopPdf(offer),
  );
  return (
    <>
      <div className="mb-4 flex items-center gap-x-4">
        <Button asChild variant="ghost" size="icon" className="-ml-2">
          <Link to={`/offers/${offer.id}`} aria-label="К оферте">
            <ArrowLeft />
          </Link>
        </Button>
        <h1 className="text-xl font-semibold md:text-2xl">
          Размеры для цеха
          <span className="block text-sm font-normal text-muted-foreground md:text-base">
            Оферта {offer.number}
          </span>
        </h1>
      </div>
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <article className="space-y-4">
          <p className="text-sm text-muted-foreground">{SHEET_NOTE}</p>
          {offer.items.map((item, i) => (
            <Panel key={item.id}>
              <h2 className="font-semibold">{itemTitle(item.config, i)}</h2>
              <p className="text-sm text-muted-foreground">
                {positionSpec(item.config, offer.prices, 'ru')}
              </p>
              <div className="mt-3 rounded-lg bg-muted/60 p-3">
                <Sketch
                  config={item.config}
                  color={profileColor(item.config, offer.prices)}
                  dims
                  workshop
                  className="h-80 text-foreground md:h-[28rem]"
                />
              </div>
              <div className="mt-4 space-y-4">
                {workshopTables(item.config, offer.prices).map((table) => (
                  <SizesTable key={table.key} table={table} />
                ))}
              </div>
            </Panel>
          ))}
        </article>
        <Panel className="order-first space-y-5 lg:sticky lg:top-4 lg:order-last">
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
          <WhatsAppShare text={workshopMessage(offer)} phone={null} file={pdf.file} />
        </Panel>
      </div>
    </>
  );
}

function SizesTable({ table }: { table: SheetTable }) {
  return (
    <section>
      <h3 className="mb-1 text-sm font-semibold">{table.title}</h3>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b text-left text-muted-foreground">
              {table.head.map((text, i) => (
                <th key={i} scope="col" className="py-1 pr-3 font-normal">
                  {text}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {table.rows.map((row, i) => (
              <tr key={i} className="border-b last:border-0">
                {row.map((text, j) => (
                  <td
                    key={j}
                    className={cn(
                      'py-1.5 pr-3 align-top',
                      table.head[j] === 'мм' && 'num whitespace-nowrap',
                    )}
                  >
                    {text}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
