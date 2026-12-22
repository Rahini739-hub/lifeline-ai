import { useEffect, useRef, useState } from 'react';
import { Loader2, MapPin, Search, X } from 'lucide-react';
import type { Language } from '../i18n/translations';
import { TRANSLATIONS } from '../i18n/translations';
import type { LocationSuggestion } from '../lib/types';

interface LocationAutocompleteProps {
  value: string;
  onChange: (value: string) => void;
  onSelect: (suggestion: LocationSuggestion) => void;
  onClear?: () => void;
  onSubmit?: () => void;
  district?: string;
  lang: Language;
  placeholder?: string;
  className?: string;
  inputClassName?: string;
  compact?: boolean;
}

const TYPE_LABELS: Record<LocationSuggestion['type'], { en: string; ta: string }> = {
  district: { en: 'District', ta: 'மாவட்டம்' },
  city: { en: 'City', ta: 'நகரம்' },
  town: { en: 'Town', ta: 'நகராட்சி' },
  village: { en: 'Village', ta: 'கிராமம்' },
  pincode: { en: 'Pincode', ta: 'பின்கோடு' },
};

export function LocationAutocomplete({
  value,
  onChange,
  onSelect,
  onClear,
  onSubmit,
  district,
  lang,
  placeholder,
  className = '',
  inputClassName = '',
  compact = false,
}: LocationAutocompleteProps) {
  const t = TRANSLATIONS[lang];
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [suggestions, setSuggestions] = useState<LocationSuggestion[]>([]);
  const [activeIndex, setActiveIndex] = useState(-1);
  const containerRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(async () => {
      abortRef.current?.abort();
      const ctrl = new AbortController();
      abortRef.current = ctrl;
      setLoading(true);
      try {
        const params = new URLSearchParams();
        if (value.trim()) params.set('q', value.trim());
        if (district) params.set('district', district);
        const res = await fetch(`/api/locations/suggest?${params.toString()}`, {
          signal: ctrl.signal,
        });
        if (!res.ok) return;
        const data = (await res.json()) as { suggestions?: LocationSuggestion[] };
        setSuggestions(data.suggestions ?? []);
        setActiveIndex(-1);
      } catch (err) {
        if ((err as Error).name !== 'AbortError') {
          setSuggestions([]);
        }
      } finally {
        setLoading(false);
      }
    }, 180);

    return () => {
      window.clearTimeout(timer);
    };
  }, [value, district, open]);

  const handleSelect = (item: LocationSuggestion) => {
    setOpen(false);
    setActiveIndex(-1);
    onSelect(item);
  };

  const handleClear = () => {
    onChange('');
    setSuggestions([]);
    setActiveIndex(-1);
    onClear?.();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!open && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      setOpen(true);
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (suggestions.length ? (prev + 1) % suggestions.length : -1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) =>
        suggestions.length ? (prev <= 0 ? suggestions.length - 1 : prev - 1) : -1
      );
    } else if (e.key === 'Enter') {
      if (open && activeIndex >= 0 && suggestions[activeIndex]) {
        e.preventDefault();
        handleSelect(suggestions[activeIndex]);
      } else if (onSubmit) {
        setOpen(false);
        onSubmit();
      }
    } else if (e.key === 'Escape') {
      setOpen(false);
    }
  };

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <div className="relative flex items-center">
        <span className="pointer-events-none absolute left-3.5 text-[#6B1835]/70 dark:text-[#EAB9C6]">
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
        </span>
        <input
          type="text"
          value={value}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            onChange(e.target.value);
            if (!open) setOpen(true);
          }}
          onKeyDown={handleKeyDown}
          placeholder={placeholder ?? t.search.locationPlaceholder}
          aria-label={t.search.locationLabel}
          aria-expanded={open}
          aria-autocomplete="list"
          role="combobox"
          autoComplete="off"
          className={`w-full rounded-2xl border border-[#6B1835]/18 bg-[#FFF9F8]/90 pl-10 pr-9 text-[#3B1023] placeholder:text-[#3B1023]/45 transition focus:border-[#6B1835] focus:outline-none focus:ring-2 focus:ring-[#EAB9C6]/70 dark:border-[#F8DDE3]/20 dark:bg-[#2B0B19]/85 dark:text-[#FFF9F8] dark:placeholder:text-[#F8DDE3]/45 ${
            compact ? 'py-2.5 text-sm' : 'py-3 text-sm'
          } ${inputClassName}`}
        />
        {value && (
          <button
            type="button"
            onClick={handleClear}
            aria-label={t.search.clearSearch}
            className="absolute right-2.5 inline-flex h-6 w-6 items-center justify-center rounded-full text-[#3B1023]/60 transition hover:bg-[#6B1835]/10 hover:text-[#6B1835] dark:text-[#F8DDE3]/65 dark:hover:bg-[#F8DDE3]/10 dark:hover:text-[#FFF9F8]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {open && (
        <div
          role="listbox"
          className="absolute left-0 right-0 z-50 mt-2 max-h-80 overflow-y-auto rounded-2xl border border-[#6B1835]/16 bg-[#FFF9F8]/98 p-1.5 shadow-2xl shadow-[#3B1023]/20 backdrop-blur-xl dark:border-[#F8DDE3]/18 dark:bg-[#2B0B19]/98 dark:shadow-black/50"
        >
          {loading && suggestions.length === 0 ? (
            <div className="flex items-center gap-2 px-3 py-3 text-xs text-[#3B1023]/70 dark:text-[#F8DDE3]/70">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-[#6B1835] dark:text-[#EAB9C6]" />
              {t.search.searchingLocations}
            </div>
          ) : suggestions.length === 0 ? (
            <div className="px-3 py-3 text-xs text-[#3B1023]/65 dark:text-[#F8DDE3]/65">
              {t.search.noSuggestions}
            </div>
          ) : (
            <ul className="space-y-0.5">
              {suggestions.map((item, idx) => {
                const isActive = idx === activeIndex;
                const displayLabel = lang === 'ta' && item.type !== 'pincode' ? item.tamilLabel : item.label;
                const typeTag = TYPE_LABELS[item.type][lang];
                return (
                  <li key={`${item.type}-${item.district}-${item.label}-${item.pincode ?? ''}`}>
                    <button
                      type="button"
                      role="option"
                      aria-selected={isActive}
                      onMouseEnter={() => setActiveIndex(idx)}
                      onClick={() => handleSelect(item)}
                      className={`flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left transition ${
                        isActive
                          ? 'bg-[#6B1835] text-[#FFF9F8]'
                          : 'text-[#3B1023] hover:bg-[#F8DDE3]/70 dark:text-[#FFF9F8] dark:hover:bg-[#6B1835]/40'
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span
                          className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-xl ${
                            isActive
                              ? 'bg-[#FFF9F8]/18 text-[#FFF9F8]'
                              : 'bg-[#6B1835]/10 text-[#6B1835] dark:bg-[#F8DDE3]/15 dark:text-[#EAB9C6]'
                          }`}
                        >
                          <MapPin className="h-3.5 w-3.5" />
                        </span>
                        <div className="min-w-0">
                          <div className="truncate text-sm font-semibold">{displayLabel}</div>
                          <div
                            className={`flex items-center gap-1.5 truncate text-[11px] ${
                              isActive
                                ? 'text-[#F8DDE3]/90'
                                : 'text-[#3B1023]/65 dark:text-[#F8DDE3]/65'
                            }`}
                          >
                            <span>{typeTag}</span>
                            <span>·</span>
                            <span>{item.district}</span>
                            {item.pincode && item.type !== 'pincode' && (
                              <>
                                <span>·</span>
                                <span className="font-mono-num">{item.pincode}</span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                      <span
                        className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums ${
                          isActive
                            ? 'bg-[#FFF9F8]/20 text-[#FFF9F8]'
                            : item.donorCount > 0
                              ? 'bg-[#6B1835]/10 text-[#6B1835] dark:bg-[#EAB9C6]/20 dark:text-[#F8DDE3]'
                              : 'bg-[#3B1023]/8 text-[#3B1023]/50 dark:bg-[#F8DDE3]/10 dark:text-[#F8DDE3]/50'
                        }`}
                      >
                        {item.donorCount}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
