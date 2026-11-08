import { useEffect, useState } from 'react';

import {
  getStaffSlotChangeRequests,
} from '../../api/staffSlotChangeRequests.js';

export function useStaffSlotChangeRequests(role) {
  const [page, setPage] = useState(1);
  const [reloadKey, setReloadKey] = useState(0);

  const [resource, setResource] = useState({
    status: 'loading',
    data: [],
    meta: null,
    error: '',
  });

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
          { page, pageSize: 20 },
          controller.signal,
        );

        if (controller.signal.aborted) return;

        // A refresh may remove the last record on the current page.
        const lastPage = Math.max(result.meta.totalPages, 1);

        if (page > lastPage) {
          setPage(lastPage);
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

    return () => controller.abort();
  }, [page, reloadKey, role]);

  function refresh() {
    setReloadKey((current) => current + 1);
  }

  return {
    ...resource,
    page,
    setPage,
    refresh,
  };
}