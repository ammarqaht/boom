import type { Ref } from 'react';

export const CODE_LENGTH = 4;

export function CodeCells({
  value,
  onType,
  field,
  wrong = false,
}: {
  value: string;
  onType: (next: string) => void;
  field?: Ref<HTMLInputElement>;
  wrong?: boolean;
}) {
  return (
    <span className={`join-cells ${wrong ? 'is-wrong' : ''}`} dir="ltr">
      {Array.from({ length: CODE_LENGTH }, (_, i) => (
        <span
          key={i}
          className={`join-cell tnum ${value[i] ? 'is-on' : ''} ${i === value.length ? 'is-next' : ''}`}
          aria-hidden="true"
        >
          {value[i] ?? ''}
        </span>
      ))}
      <input
        ref={field}
        value={value}
        onChange={(event) =>
          onType(
            event.target.value
              .toUpperCase()
              .replace(/[^A-Z0-9]/g, '')
              .slice(0, CODE_LENGTH),
          )
        }
        aria-label="رمز الغرفة"
        aria-invalid={wrong || undefined}
        inputMode="text"
        autoCapitalize="characters"
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        className="join-input"
      />
    </span>
  );
}
