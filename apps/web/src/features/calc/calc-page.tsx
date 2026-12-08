import { Redo2, RotateCcw, Undo2 } from 'lucide-react';
import { useEffect } from 'react';
import { Panel } from '@/components/common';
import { Button } from '@/components/ui/button';
import { useDraft, useHistory, redo, undo } from '@/state/draft';
import { useActivePrices } from '@/state/use-pricing';
import { ConfigForm } from './config-form';
import { DraftPanel } from './draft-panel';
import { PreviewPanel } from './preview-panel';

export function CalcPage() {
  const { active } = useActivePrices();
  useHistoryKeys();
  return (
    <>
      <div className="mb-4 flex items-center justify-between gap-3">
        <h1 className="text-xl font-semibold md:text-2xl">Расчёт</h1>
        <HistoryButtons />
      </div>
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
        <div className="order-first lg:sticky lg:top-4 lg:order-last">
          <PreviewPanel prices={active} />
        </div>
        <Panel>
          <ConfigForm prices={active} />
        </Panel>
      </div>
      <DraftPanel />
    </>
  );
}

export function HistoryButtons() {
  const back = useHistory((history) => history.pastStates.length);
  const forward = useHistory((history) => history.futureStates.length);
  const resetConfig = useDraft((draft) => draft.resetConfig);
  const { active } = useActivePrices();
  return (
    <div className="flex gap-1.5">
      <Button
        variant="outline"
        disabled={back === 0}
        onClick={undo}
        title={`Вернуть предыдущее состояние (шагов: ${back})`}
      >
        <Undo2 /> Назад
      </Button>
      <Button
        variant="outline"
        disabled={forward === 0}
        onClick={redo}
        title={`Повторить отменённое (шагов: ${forward})`}
      >
        Вперёд <Redo2 />
      </Button>
      <Button
        variant="ghost"
        size="icon"
        onClick={() => resetConfig(active)}
        aria-label="Сбросить параметры окна"
        title="Сбросить параметры окна"
      >
        <RotateCcw />
      </Button>
    </div>
  );
}

/** Ctrl+Z and Ctrl+Shift+Z (⌘ on a Mac). Dialogs keep the usual undo of their text fields. */
export function useHistoryKeys() {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.altKey) return;
      const target = event.target as Element | null;
      if (target?.closest('[role=dialog], [role=alertdialog], [data-native-undo]')) return;
      // By position on the keyboard, so it works in the Russian layout too.
      const isUndo = event.code === 'KeyZ' && !event.shiftKey;
      const isRedo = (event.code === 'KeyZ' && event.shiftKey) || event.code === 'KeyY';
      if (!isUndo && !isRedo) return;
      event.preventDefault();
      if (isUndo) undo();
      else redo();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);
}
