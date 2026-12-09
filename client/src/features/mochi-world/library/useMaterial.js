import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { errorMessage, mochiWorldApi } from '../../../api/mochiWorld.js';

export function useMaterialList(refreshKey) {
    const [state, setState] = useState({ items: [], loaded: false });
    useEffect(() => {
        let live = true;
        mochiWorldApi.library().then(items => { if (live) setState({ items, loaded: true }); },
            error => { if (live) { setState(s => ({ ...s, loaded: true })); toast.error(errorMessage(error, 'Could not load your study materials.')); } });
        return () => { live = false; };
    }, [refreshKey]);
    return state;
}

// One opened material plus optional AI generation for it.
export function useOpenMaterial(onChanged) {
    const [material, setMaterial] = useState(null);
    const [generating, setGenerating] = useState(null);

    const open = useCallback(async id => {
        if (!id) { setMaterial(null); return; }
        try {
            setMaterial(await mochiWorldApi.material(id));
        } catch (error) {
            toast.error(errorMessage(error, 'Could not open that study material.'));
        }
    }, []);

    const generate = useCallback(async kind => {
        if (!material) return;
        setGenerating(kind);
        try {
            setMaterial(await mochiWorldApi.generateMaterial(material.id, kind));
            onChanged?.();
        } catch (error) {
            toast.error(errorMessage(error, 'The AI service is unavailable right now. Your material is saved; try again later.'));
        } finally {
            setGenerating(null);
        }
    }, [material, onChanged]);

    return { material, setMaterial, open, generate, generating };
}
