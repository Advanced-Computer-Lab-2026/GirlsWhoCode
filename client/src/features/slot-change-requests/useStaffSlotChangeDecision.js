import { useEffect, useRef, useState } from 'react';

import {
  decideStaffSlotChangeRequest,
} from '../../api/staffSlotChangeRequests.js';

export function useStaffSlotChangeDecision(requestId) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  const inFlight = useRef(false);
  const mounted = useRef(false);

  useEffect(() => {
    mounted.current = true;

    return () => {
      mounted.current = false;
    };
  }, []);

  async function submit(input) {
    if (inFlight.current) return null;

    inFlight.current = true;
    setPending(true);
    setError('');

    try {
      const result = await decideStaffSlotChangeRequest(
        requestId,
        input,
      );

      return mounted.current ? result.data : null;
    } catch (failure) {
      if (mounted.current) {
        setError(
          failure.response?.data?.error?.message ??
          'Unable to confirm whether the decision was saved. Reload the request details before trying again.',
        );
      }

      return null;
    } finally {
      inFlight.current = false;

      if (mounted.current) {
        setPending(false);
      }
    }
  }

  return {
    pending,
    error,
    submit,
  };
}