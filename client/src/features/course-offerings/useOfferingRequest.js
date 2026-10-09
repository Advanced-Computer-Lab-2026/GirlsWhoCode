import { useCallback, useEffect, useRef, useState } from 'react';

// Also guards against late responses from transports that ignore AbortSignal.
export function createLatestOfferingRequest() {
  let current;
  return {
    cancel() { current?.abort(); current = undefined; },
    async run(operation, { start, success, failure, finish }) {
      current?.abort();
      const controller = new AbortController();
      current = controller;
      start();
      try {
        const result = await operation(controller.signal);
        if (current === controller && !controller.signal.aborted) success(result);
      } catch (error) {
        if (current === controller && !controller.signal.aborted) failure(error);
      } finally {
        if (current === controller && !controller.signal.aborted) {
          current = undefined;
          finish();
        }
      }
    },
  };
}

export function useOfferingRequest() {
  const request = useRef(null);
  if (request.current === null) { request.current = createLatestOfferingRequest(); }
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(null);
  useEffect(() => () => request.current.cancel(), []);
  const cancel = useCallback(() => { request.current.cancel(); setPending(false); setError(null); }, []);
  const run = useCallback((operation, accept, reject = () => {}) => request.current.run(operation, {
    start: () => { setPending(true); setError(null); },
    success: accept,
    failure: (failure) => { setError(failure); reject(failure); },
    finish: () => setPending(false),
  }), []);
  return { pending, error, cancel, run };
}
