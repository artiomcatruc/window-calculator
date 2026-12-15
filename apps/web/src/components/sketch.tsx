import { sketchSvg, type WindowConfig } from '@wc/core';
import { useMemo } from 'react';
import { cn } from '@/lib/utils';

interface SketchProps {
  config: WindowConfig;
  dims?: boolean;
  dimScale?: number;
  /** Shade of the profile from the price list. */
  color?: string;
  /** Sizes of every section and numbers of the parts, for the workshop. */
  workshop?: boolean;
  className?: string;
}

/** Built by sketchSvg from numbers and dictionary texts only, so it is safe to insert as HTML. */
export function Sketch(props: SketchProps) {
  const { config, dims = false, dimScale = 1, color, workshop = false, className } = props;
  const svg = useMemo(
    () => sketchSvg(config, { dims, dimScale, color, chains: workshop, numbers: workshop }),
    [config, dims, dimScale, color, workshop],
  );
  return (
    <div
      className={cn('text-muted-foreground [&>svg]:size-full', className)}
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}
