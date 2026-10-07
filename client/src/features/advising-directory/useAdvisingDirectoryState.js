import { useReducer } from 'react';
import { createDirectoryState, directoryReducer } from './directoryState.js';

export function useAdvisingDirectoryState() {
    const [state, dispatch] = useReducer(directoryReducer, undefined, createDirectoryState);
    return { state, dispatch };
}
