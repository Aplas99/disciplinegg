import { useEffect, useState } from 'react';
import {
  fetchChampionDetail,
  fetchDDragonCatalog,
  findChampionInCatalog,
  type DDragonCatalog,
  type DDragonChampionDetail,
} from '../services/ddragon';

export function useDDragonCatalog() {
  const [catalog, setCatalog] = useState<DDragonCatalog | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetchDDragonCatalog()
      .then((data) => {
        if (!active) return;
        setCatalog(data);
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unable to reach Riot Data Dragon');
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return { catalog, loading, error };
}

export function useChampionDetail(
  catalog: DDragonCatalog | null,
  championNameOrId: string | undefined
) {
  const [detail, setDetail] = useState<DDragonChampionDetail | null>(null);
  const [loading, setLoading] = useState(false);

  const summary = findChampionInCatalog(catalog, championNameOrId);
  const champId = summary?.id;

  useEffect(() => {
    if (!catalog || !champId) {
      setDetail(null);
      return;
    }
    let active = true;
    setLoading(true);
    fetchChampionDetail(catalog, champId)
      .then((res) => {
        if (!active) return;
        setDetail(res);
        setLoading(false);
      })
      .catch(() => {
        if (!active) return;
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [catalog, champId]);

  return { summary, detail, loading };
}
