import { sketchSvg, type WindowConfig } from '@wc/core';
import { useMemo } from 'react';
import { cn } from '@/lib/utils';

interface SketchProps {
  config: WindowConfig;
  dims?: boolean;
  dimScale?: number;
  /** Shade of the profile from the price list. */
  color?: string;
  className?: string;
}

/** Built by sketchSvg from numbers and dictionary texts only, so it is safe to insert as HTML. */
export function Sketch({ config, dims = false, dimScale = 1, color, className }: SketchProps) {
  const svg = useMemo(
    () => sketchSvg(config, { dims, dimScale, color }),
    [config, dims, dimScale, color],
  );
  return (
    <div
      className={cn('text-muted-foreground [&>svg]:size-full', className)}
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}
