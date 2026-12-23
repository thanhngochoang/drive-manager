import { useId } from 'react';
import { cn } from '@/lib/cn';

interface SegmentedControlProps<Value extends string> {
  label: string;
  value: Value;
  options: readonly { value: Value; label: string }[];
  onChange: (value: Value) => void;
}

/** Chọn một trong vài kiểu xem; dùng radio thật nên phím mũi tên chạy sẵn. */
export function SegmentedControl<Value extends string>({ label, value, options, onChange }: SegmentedControlProps<Value>) {
  const name = useId();
  return (
    <div role="radiogroup" aria-label={label} className="flex shrink-0 items-center gap-3">
      <span aria-hidden="true" className="text-muted-foreground">{label}</span>
      <div className="flex rounded-control border border-border bg-card p-0.5">
        {options.map((option) => (
          <label key={option.value} className={cn(
            'flex h-8 cursor-pointer items-center rounded-control px-3 font-medium transition-colors duration-150',
            'has-focus-visible:outline-2 has-focus-visible:outline-offset-1 has-focus-visible:outline-primary',
            option.value === value ? 'bg-selected text-primary' : 'text-muted-foreground hover:text-foreground',
          )}>
            <input
              type="radio" name={name} className="sr-only" checked={option.value === value}
              onChange={() => { onChange(option.value); }}
            />
            {option.label}
          </label>
        ))}
      </div>
    </div>
  );
}
