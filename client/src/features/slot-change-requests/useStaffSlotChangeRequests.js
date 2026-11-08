import { useEffect, useState } from 'react';

import {
  getStaffSlotChangeRequests,
} from '../../api/staffSlotChangeRequests.js';

export function useStaffSlotChangeRequests(role, searchInput = '') {
  const [query, setQuery] = useState({
    page: 1,
    search: '',
  });

  const { page, search } = query;

  const [reloadKey, setReloadKey] = useState(0);

  const [resource, setResource] = useState({
    status: 'loading',
    data: [],
    meta: null,
    error: '',
  });

  // Apply the search after a short typing pause.
  useEffect(() => {
    const nextSearch = searchInput.trim();

    if (nextSearch === search) return;

    const timer = setTimeout(() => {
      setQuery({
        page: 1,
        search: nextSearch,
      });
    }, nextSearch ? 300 : 0);

    return () => clearTimeout(timer);
  }, [searchInput, search]);

  useEffect(() => {
    const controller = new AbortController();

    async function loadRequests() {
      setResource({
        status: 'loading',
        data: [],
        meta: null,
        error: '',
      });

      try {
        const result = await getStaffSlotChangeRequests(
          { page, pageSize: 20, search },
          controller.signal,
        );

        if (controller.signal.aborted) return;

        const lastPage = Math.max(result.meta.totalPages, 1);

        if (page > lastPage) {
          setQuery((current) => ({
            ...current,
            page: lastPage,
          }));
          return;
        }

        setResource({
          status: 'success',
          data: result.data,
          meta: result.meta,
          error: '',
        });
      } catch (error) {
        if (controller.signal.aborted) return;

        setResource({
          status: 'error',
          data: [],
          meta: null,
          error:
            error.response?.data?.error?.message ??
            'Unable to load slot-change requests. Please try again.',
        });
      }
    }

    loadRequests();

    // Cancel obsolete requests when the applied search changes.
    return () => controller.abort();
  }, [page, search, reloadKey, role]);

  function setPage(value) {
    setQuery((current) => ({
      ...current,
      page: typeof value === 'function'
        ? value(current.page)
        : value,
    }));
  }

  function refresh() {
    setReloadKey((current) => current + 1);
  }

  return {
    ...resource,
    page,
    search,
    setPage,
    refresh,
  };
}