import { type Lang, LANGS } from '@wc/core';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';

const NAMES: Record<Lang, string> = { ru: 'Русский', ro: 'Română' };

export function LangToggle(props: { value: Lang; onChange: (lang: Lang) => void; label: string }) {
  return (
    <ToggleGroup
      type="single"
      variant="outline"
      spacing={0}
      value={props.value}
      aria-label={props.label}
      onValueChange={(value) => value && props.onChange(value as Lang)}
    >
      {LANGS.map((lang) => (
        <ToggleGroupItem
          key={lang}
          value={lang}
          className="px-3! data-[state=on]:bg-primary data-[state=on]:text-primary-foreground"
        >
          {NAMES[lang]}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}
