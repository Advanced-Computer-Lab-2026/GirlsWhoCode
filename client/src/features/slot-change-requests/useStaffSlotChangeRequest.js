import { useEffect, useState } from 'react';

import {
  getStaffSlotChangeRequest,
} from '../../api/staffSlotChangeRequests.js';

export function useStaffSlotChangeRequest(requestId) {
  const [reloadKey, setReloadKey] = useState(0);

  const [resource, setResource] = useState({
    status: 'loading',
    data: null,
    error: '',
  });

  useEffect(() => {
    const controller = new AbortController();

    async function loadRequest() {
      setResource({
        status: 'loading',
        data: null,
        error: '',
      });

      try {
        const result = await getStaffSlotChangeRequest(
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
            'Unable to load this request. Please try again.',
        });
      }
    }

    loadRequest();

    return () => controller.abort();
  }, [requestId, reloadKey]);

  return {
    ...resource,
    retry: () => setReloadKey((current) => current + 1),
  };
}