import { useDebouncedValue } from '../../hooks/useDebouncedValue';
import { useAsync } from '../../hooks/useAsync';
import { api } from '../../services/api';

export const MIN_QUERY_LENGTH = 2;

export function useLocationSearch(query: string) {
  const debounced = useDebouncedValue(query.trim(), 250);
  const active = debounced.length >= MIN_QUERY_LENGTH;
  const result = useAsync(active ? `locations:${debounced.toLowerCase()}` : null, (signal) =>
    api.locations(debounced, signal),
  );
  return {
    suggestions: result.data?.locations ?? [],
    loading:
      result.loading || (query.trim() !== debounced && query.trim().length >= MIN_QUERY_LENGTH),
    error: result.error,
    searchedFor: active ? debounced : '',
  };
}
