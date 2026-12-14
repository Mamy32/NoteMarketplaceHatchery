import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError } from './api';

export interface QueryState<T> {
  data: T | undefined;
  error: ApiError | null;
  loading: boolean;
  reload: () => void;
  setData: (updater: (prev: T | undefined) => T | undefined) => void;
}

const CACHE_TTL_MS = 60_000;
const cache = new Map<string, { data: unknown; ts: number }>();
const inflight = new Map<string, Promise<unknown>>();

export function clearQueryCache(prefix?: string) {
  if (!prefix) {
    cache.clear();
    return;
  }
  for (const k of cache.keys()) {
    if (k.startsWith(prefix)) cache.delete(k);
  }
}

/** SWR data-fetching hook: serves cached data immediately and deduplicates concurrent requests. */
export function useQuery<T>(key: string | null, fetcher: () => Promise<T>): QueryState<T> {
  const cached = key ? (cache.get(key) as { data: T; ts: number } | undefined) : undefined;
  const [data, setDataState] = useState<T | undefined>(() => cached?.data);
  const [error, setError] = useState<ApiError | null>(null);
  const [loading, setLoading] = useState(() => key !== null && !cached);
  const [tick, setTick] = useState(0);
  const fetcherRef = useRef(fetcher);
  fetcherRef.current = fetcher;

  useEffect(() => {
    if (key === null) {
      setLoading(false);
      return;
    }

    const entry = cache.get(key) as { data: T; ts: number } | undefined;
    const isFresh = entry && Date.now() - entry.ts < CACHE_TTL_MS && tick === 0;
    if (entry) {
      setDataState(entry.data);
      setLoading(false);
      if (isFresh) return;
    } else {
      setLoading(true);
    }

    let active = true;
    setError(null);

    let req = inflight.get(key) as Promise<T> | undefined;
    if (!req || tick > 0) {
      req = fetcherRef.current().finally(() => inflight.delete(key));
      inflight.set(key, req);
    }

    req
      .then((d) => {
        cache.set(key, { data: d, ts: Date.now() });
        if (active) setDataState(d);
      })
      .catch((e) => {
        if (active && !entry) {
          setError(e instanceof ApiError ? e : new ApiError(0, 'UNKNOWN', String(e?.message ?? e)));
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [key, tick]);

  const reload = useCallback(() => {
    if (key) cache.delete(key);
    setTick((t) => t + 1);
  }, [key]);

  const setData = useCallback(
    (updater: (prev: T | undefined) => T | undefined) => {
      setDataState((p) => {
        const next = updater(p);
        if (key && next !== undefined) cache.set(key, { data: next, ts: Date.now() });
        return next;
      });
    },
    [key]
  );

  return { data, error, loading, reload, setData };
}
