import { useEffect, useState } from 'react';

export function useDirectoryResource(load, key, retry) {
    const [result, setResult] = useState(null);
    useEffect(() => {
        if (key === null) return;
        const abort = new AbortController();
        load(key, abort.signal).then((value) => {
            if (!abort.signal.aborted) setResult({ key, retry, status: 'success', value });
        }).catch((error) => {
            if (!abort.signal.aborted) setResult({ key, retry, status: 'error', error });
        });
        return () => abort.abort();
    }, [load, key, retry]);
    if (key === null) return { status: 'idle' };
    return result?.key === key && result.retry === retry ? result : { status: 'loading' };
}
