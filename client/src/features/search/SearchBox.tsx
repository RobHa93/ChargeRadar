import type { LocationSuggestion } from '@chargeradar/shared';
import { LoaderCircle, MapPin, Search } from 'lucide-react';
import { useId, useState, type FormEvent, type KeyboardEvent } from 'react';
import { api } from '../../services/api';
import { MIN_QUERY_LENGTH, useLocationSearch } from './useLocationSearch';

interface SearchBoxProps {
  initialValue?: string;
  onSelect: (location: LocationSuggestion) => void;
  size?: 'large' | 'compact';
}

/** Place search with autocomplete, following the WAI-ARIA combobox pattern. */
export function SearchBox({ initialValue = '', onSelect, size = 'large' }: SearchBoxProps) {
  const [query, setQuery] = useState(initialValue);
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const { suggestions, loading, error, searchedFor } = useLocationSearch(query);
  const listId = useId();
  const optionId = (index: number) => `${listId}-option-${index}`;

  const showList = open && query.trim().length >= MIN_QUERY_LENGTH;
  const noResults =
    showList && !loading && !error && searchedFor !== '' && suggestions.length === 0;

  function choose(location: LocationSuggestion) {
    setQuery(location.label);
    setOpen(false);
    setActiveIndex(-1);
    onSelect(location);
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setSubmitError(null);
    const picked = suggestions[activeIndex] ?? suggestions[0];
    if (picked) return choose(picked);
    if (query.trim().length < MIN_QUERY_LENGTH) {
      setSubmitError('Gib mindestens zwei Zeichen ein, zum Beispiel eine PLZ oder einen Ort.');
      return;
    }
    // Submitted before the debounced suggestions arrived: search right away.
    try {
      const { locations } = await api.locations(query.trim());
      if (locations[0]) choose(locations[0]);
      else setSubmitError(`Für «${query.trim()}» wurde kein Ort gefunden.`);
    } catch {
      setSubmitError('Die Ortssuche ist momentan nicht erreichbar. Versuche es gleich nochmals.');
    }
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      setOpen(true);
      if (suggestions.length === 0) return;
      const step = event.key === 'ArrowDown' ? 1 : -1;
      setActiveIndex((index) => (index + step + suggestions.length) % suggestions.length);
    } else if (event.key === 'Escape') {
      setOpen(false);
      setActiveIndex(-1);
    }
  }

  const large = size === 'large';
  return (
    <form role="search" onSubmit={handleSubmit} className="relative w-full">
      <div
        className={`flex items-center gap-2 rounded-2xl border border-line bg-surface shadow-[0_1px_0_rgba(27,42,48,0.04)] focus-within:border-petrol ${
          large ? 'h-16 pl-5 pr-2' : 'h-12 pl-4 pr-1.5'
        }`}
      >
        <Search aria-hidden className="size-5 shrink-0 text-ink-muted" />
        <label htmlFor={`${listId}-input`} className="sr-only">
          PLZ oder Ort
        </label>
        <input
          id={`${listId}-input`}
          type="text"
          role="combobox"
          aria-expanded={showList}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={activeIndex >= 0 ? optionId(activeIndex) : undefined}
          autoComplete="off"
          enterKeyHint="search"
          maxLength={60}
          placeholder="PLZ oder Ort"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setOpen(true);
            setActiveIndex(-1);
            setSubmitError(null);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setOpen(false)}
          onKeyDown={handleKeyDown}
          className={`min-w-0 flex-1 bg-transparent text-ink placeholder:text-ink-muted/80 focus:outline-none ${
            large ? 'text-lg' : 'text-base'
          }`}
        />
        {loading && (
          <LoaderCircle
            aria-label="Orte werden gesucht"
            className="size-5 animate-spin text-ink-muted"
          />
        )}
        <button
          type="submit"
          className={`shrink-0 rounded-xl bg-petrol font-semibold text-white transition-colors hover:bg-petrol-dark ${
            large ? 'h-12 px-5' : 'h-9 px-3.5 text-sm'
          }`}
        >
          Suchen
        </button>
      </div>

      <ul
        id={listId}
        role="listbox"
        aria-label="Vorschläge"
        hidden={!showList || (suggestions.length === 0 && !noResults && !error)}
        className="absolute inset-x-0 top-full z-[1000] mt-2 overflow-hidden rounded-2xl border border-line bg-surface py-1.5 text-left shadow-lg shadow-ink/5"
      >
        {suggestions.map((location, index) => (
          <li
            key={location.label}
            id={optionId(index)}
            role="option"
            aria-selected={index === activeIndex}
            // mousedown instead of click: fires before the input's blur closes the list
            onMouseDown={(event) => {
              event.preventDefault();
              choose(location);
            }}
            className={`flex cursor-pointer items-center gap-3 px-4 py-2.5 ${
              index === activeIndex ? 'bg-petrol-tint' : 'hover:bg-paper'
            }`}
          >
            <MapPin aria-hidden className="size-4 shrink-0 text-petrol" />
            <span>{location.label}</span>
          </li>
        ))}
        {noResults && (
          <li role="presentation" className="px-4 py-2.5 text-ink-muted">
            Kein Ort gefunden. Versuche es mit einer PLZ oder dem Gemeindenamen.
          </li>
        )}
        {error && (
          <li role="presentation" className="px-4 py-2.5 text-status-busy">
            Die Ortssuche ist momentan nicht erreichbar.
          </li>
        )}
      </ul>

      <p role="alert" className="mt-2 min-h-5 text-sm text-status-busy empty:hidden">
        {submitError}
      </p>
    </form>
  );
}
