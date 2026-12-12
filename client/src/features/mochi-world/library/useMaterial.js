import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { errorMessage, mochiWorldApi } from '../../../api/mochiWorld.js';
import { useMochiResource } from '../mochiData.js';

// The student's own materials, kept between visits and shared by the library
// shelf and the study desk's material drawer. A new refreshKey (after a
// change) marks the list out of date for both, keeping it visible meanwhile.
const loadLibrary = () => mochiWorldApi.library();
const NO_ITEMS = [];
export function useMaterialList(refreshKey) {
    const list = useMochiResource('library', loadLibrary);
    const { reload } = list;
    const seen = useRef(refreshKey);
    useEffect(() => {
        if (seen.current === refreshKey) return;
        seen.current = refreshKey;
        reload();
    }, [refreshKey, reload]);
    useEffect(() => { if (list.error) toast.error(errorMessage(list.error, 'Could not load your study materials.')); }, [list.error]);
    return { items: list.value ?? NO_ITEMS, loaded: !list.loading };
}

// A failed generation, explained in plain language by the server.
export function generationFailure(error, kind) {
    const details = error?.response?.data?.error?.details;
    return { kind, message: errorMessage(error, 'The AI service is unavailable right now.'),
        explanation: details?.explanation ?? 'Your material is saved. Please try again later.', retryable: details?.retryable ?? true };
}

// One opened material plus optional AI generation for it. `present` wraps the
// state change that shows a newly loaded material (the library animates it).
const showNow = show => show();
export function useOpenMaterial(onChanged, present = showNow) {
    const [material, setMaterial] = useState(null);
    const [generating, setGenerating] = useState(null);
    const [failure, setFailure] = useState(null);

    const open = useCallback(async id => {
        setFailure(null);
        if (!id) { setMaterial(null); return; }
        try {
            const loaded = await mochiWorldApi.material(id);
            present(() => setMaterial(loaded));
        } catch (error) {
            toast.error(errorMessage(error, 'Could not open that study material.'));
        }
    }, [present]);

    const generate = useCallback(async kind => {
        if (!material) return;
        setGenerating(kind);
        setFailure(null);
        try {
            setMaterial(await mochiWorldApi.generateMaterial(material.id, kind));
            onChanged?.();
        } catch (error) {
            setFailure(generationFailure(error, kind));
        } finally {
            setGenerating(null);
        }
    }, [material, onChanged]);

    return { material, setMaterial, open, generate, generating, failure };
}
