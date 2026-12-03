import { sketchSvg, type WindowConfig } from '@wc/core';
import { useMemo } from 'react';
import { cn } from '@/lib/utils';

interface SketchProps {
  config: WindowConfig;
  dims?: boolean;
  dimScale?: number;
  className?: string;
}

/** Built by sketchSvg from numbers and dictionary texts only, so it is safe to insert as HTML. */
export function Sketch({ config, dims = false, dimScale = 1, className }: SketchProps) {
  const svg = useMemo(() => sketchSvg(config, { dims, dimScale }), [config, dims, dimScale]);
  return (
    <div
      className={cn('text-muted-foreground [&>svg]:size-full', className)}
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}
