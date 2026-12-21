import { useEffect, useId, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';

export interface SelectOption {
  value: string;
  label: string;
  sublabel?: string;
}

interface StyledSelectProps {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  options: SelectOption[];
  ariaLabel?: string;
  placeholder?: string;
  className?: string;
  menuClassName?: string;
  size?: 'sm' | 'md';
}

export default function StyledSelect({
  id,
  value,
  onChange,
  options,
  ariaLabel,
  placeholder,
  className = '',
  menuClassName = '',
  size = 'md',
}: StyledSelectProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const generatedId = useId();
  const controlId = id ?? generatedId;

  const selected = options.find((opt) => opt.value === value);

  useEffect(() => {
    if (!open) return;

    const handleClickOutside = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const paddingClasses =
    size === 'sm' ? 'px-3 py-1.5 text-xs rounded-lg' : 'px-3.5 py-2 text-sm rounded-xl';

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <button
        id={controlId}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        onClick={() => setOpen((prev) => !prev)}
        className={`w-full inline-flex items-center justify-between gap-2 border bg-white text-left text-slate-800 font-medium shadow-2xs transition-all cursor-pointer ${paddingClasses} ${
          open
            ? 'border-sky-600 ring-2 ring-cyan-500/30'
            : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50/60 focus:outline-none focus:border-sky-600 focus:ring-2 focus:ring-cyan-500/30'
        }`}
      >
        <span
          className="truncate min-w-0"
          title={selected ? `${selected.label}${selected.sublabel ? ` — ${selected.sublabel}` : ''}` : placeholder}
        >
          {selected ? (
            <>
              <span>{selected.label}</span>
              {selected.sublabel && (
                <span className="ml-1.5 text-slate-500 font-normal">
                  — {selected.sublabel}
                </span>
              )}
            </>
          ) : (
            <span className="text-slate-400">{placeholder}</span>
          )}
        </span>
        <ChevronDown
          className={`w-4 h-4 shrink-0 text-slate-400 transition-transform duration-150 ${
            open ? 'rotate-180 text-sky-700' : ''
          }`}
        />
      </button>

      {open && (
        <ul
          role="listbox"
          aria-labelledby={controlId}
          className={`absolute left-0 z-50 mt-1.5 min-w-full max-h-72 overflow-y-auto rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg shadow-slate-900/10 ${menuClassName}`}
        >
          {options.map((opt) => {
            const isSelected = opt.value === value;
            return (
              <li key={opt.value} role="option" aria-selected={isSelected}>
                <button
                  type="button"
                  onClick={() => {
                    onChange(opt.value);
                    setOpen(false);
                  }}
                  className={`w-full flex items-center justify-between gap-2.5 rounded-lg px-3 py-2 text-left transition-colors cursor-pointer ${
                    size === 'sm' ? 'text-xs' : 'text-sm'
                  } ${
                    isSelected
                      ? 'bg-sky-50 text-sky-900 font-semibold'
                      : 'text-slate-700 hover:bg-slate-50 hover:text-slate-900'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate" title={opt.label}>
                      {opt.label}
                    </p>
                    {opt.sublabel && (
                      <p className="text-[11px] font-normal text-slate-500 truncate">
                        {opt.sublabel}
                      </p>
                    )}
                  </div>
                  {isSelected && <Check className="w-4 h-4 shrink-0 text-sky-700" />}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
