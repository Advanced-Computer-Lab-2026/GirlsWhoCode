import { useLayoutEffect, useState, useSyncExternalStore } from 'react';
import { MAX_MESSAGE_LENGTH } from './chatState.js';

export const recognitionMessages = {
    starting: 'Starting the microphone…',
    listening: 'Listening…',
    stopped: 'Microphone stopped.',
    unsupported: 'Speech recognition is unavailable in this browser. You can still type a message.',
    denied: 'Microphone permission was denied. Allow microphone access in your browser to try again.',
    'no-speech': 'No speech was detected. Try the microphone again or type your message.',
    error: 'Speech recognition couldn’t finish. Try again or type your message.',
};

export function appendDictation(draft, transcript) {
    const text = transcript.trim();
    if (!text) return draft;
    const separator = draft && !/\s$/.test(draft) ? ' ' : '';
    const space = MAX_MESSAGE_LENGTH - draft.length - separator.length;
    if (space <= 0) return draft;
    const addition = text.slice(0, space).replace(/[\uD800-\uDBFF]$/, '');
    return addition ? draft + separator + addition : draft;
}

function recognitionError(code) {
    switch (code) {
        case 'not-allowed':
        case 'service-not-allowed':
        case 'NotAllowedError':
        case 'SecurityError': return 'denied';
        case 'no-speech': return 'no-speech';
        case 'aborted': return 'stopped';
        default: return 'error';
    }
}

export function createMochiVoice(browser) {
    const Recognition = browser?.SpeechRecognition ?? browser?.webkitSpeechRecognition;
    const synthesis = browser?.speechSynthesis;
    const Utterance = browser?.SpeechSynthesisUtterance;
    const recognitionSupported = typeof Recognition === 'function';
    const playbackSupported = typeof Utterance === 'function'
        && typeof synthesis?.speak === 'function' && typeof synthesis?.cancel === 'function';
    const listeners = new Set();
    let state = {
        recognition: recognitionSupported ? 'idle' : 'unsupported',
        playbackSupported,
        playingId: null,
        playbackError: '',
    };
    let recognition;
    let utterance;

    function update(changes) {
        state = { ...state, ...changes };
        listeners.forEach(listener => listener());
    }

    function finishRecognition(status, abort = false) {
        if (!recognition) return;
        const current = recognition;
        recognition = undefined;
        current.onstart = current.onresult = current.onerror = current.onend = null;
        if (abort) current.abort();
        update({ recognition: status });
    }

    function stopRecognition() {
        finishRecognition('stopped', true);
    }

    function stopPlayback() {
        if (!utterance) return;
        const current = utterance;
        utterance = undefined;
        current.onend = current.onerror = null;
        synthesis.cancel();
        update({ playingId: null });
    }

    function startRecognition(onTranscript) {
        if (!recognitionSupported || recognition) return;
        stopPlayback();
        try {
            const current = new Recognition();
            recognition = current;
            current.continuous = false;
            current.interimResults = false;
            current.onstart = () => {
                if (recognition === current) update({ recognition: 'listening' });
            };
            current.onresult = event => {
                if (recognition !== current) return;
                const phrases = [];
                for (let index = event.resultIndex; index < event.results.length; index += 1) {
                    const result = event.results[index];
                    if (result.isFinal && result[0]?.transcript) phrases.push(result[0].transcript.trim());
                }
                if (phrases.length) onTranscript(phrases.join(' '));
            };
            current.onerror = event => {
                if (recognition === current) finishRecognition(recognitionError(event.error));
            };
            current.onend = () => {
                if (recognition === current) finishRecognition('stopped');
            };
            update({ recognition: 'starting' });
            current.start();
        } catch (error) {
            if (recognition) finishRecognition(recognitionError(error.name));
            else update({ recognition: recognitionError(error.name) });
        }
    }

    function play(id, text) {
        if (!playbackSupported || !text.trim()) return;
        stopRecognition();
        stopPlayback();
        const onError = () => update({ playingId: null, playbackError: 'Read-aloud couldn’t start or finish.' });
        try {
            const current = new Utterance(text);
            utterance = current;
            current.onend = () => {
                if (utterance !== current) return;
                utterance = undefined;
                update({ playingId: null });
            };
            current.onerror = () => {
                if (utterance !== current) return;
                utterance = undefined;
                onError();
            };
            update({ playingId: id, playbackError: '' });
            synthesis.speak(current);
        } catch {
            stopPlayback();
            onError();
        }
    }

    return {
        getSnapshot: () => state,
        subscribe(listener) {
            listeners.add(listener);
            return () => listeners.delete(listener);
        },
        startRecognition,
        stopRecognition,
        play,
        stopPlayback,
        stopAll() {
            stopRecognition();
            stopPlayback();
        },
    };
}

export function useMochiVoice() {
    const [voice] = useState(() => createMochiVoice(globalThis.window));
    const state = useSyncExternalStore(voice.subscribe, voice.getSnapshot);
    useLayoutEffect(() => voice.stopAll, [voice]);
    return { ...voice, ...state };
}
