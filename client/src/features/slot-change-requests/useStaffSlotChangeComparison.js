import { useEffect, useState } from 'react';

import {
  getStaffSlotChangeComparison,
} from '../../api/staffSlotChangeRequests.js';

export function useStaffSlotChangeComparison(requestId) {
  const [reloadKey, setReloadKey] = useState(0);

  const [resource, setResource] = useState({
    status: 'loading',
    data: null,
    error: '',
  });

  useEffect(() => {
    const controller = new AbortController();

    async function loadComparison() {
      setResource({
        status: 'loading',
        data: null,
        error: '',
      });

      try {
        const result = await getStaffSlotChangeComparison(
          requestId,
          controller.signal,
        );

        if (controller.signal.aborted) return;

        setResource({
          status: 'success',
          data: result.data,
          error: '',
        });
      } catch (error) {
        if (controller.signal.aborted) return;

        setResource({
          status: 'error',
          data: null,
          error:
            error.response?.data?.error?.message ??
            'Unable to load slot comparisons. Please try again.',
        });
      }
    }

    loadComparison();

    return () => controller.abort();
  }, [requestId, reloadKey]);

  return {
    ...resource,
    refresh: () => setReloadKey((current) => current + 1),
  };
}