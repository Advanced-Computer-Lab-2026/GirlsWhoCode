import assert from 'node:assert/strict';
import test from 'node:test';
import { createChatState, MAX_MESSAGE_LENGTH } from '../src/features/mochi/chatState.js';
import { appendDictation, createMochiVoice } from '../src/features/mochi/useMochiVoice.js';

function browserFixture({ prefixed = false } = {}) {
    const recognizers = [];
    const spoken = [];
    let cancellations = 0;
    class Recognition {
        constructor() { recognizers.push(this); }
        start() { this.started = true; }
        abort() { this.aborted = true; }
    }
    class Utterance {
        constructor(text) { this.text = text; }
    }
    const browser = {
        [prefixed ? 'webkitSpeechRecognition' : 'SpeechRecognition']: Recognition,
        SpeechSynthesisUtterance: Utterance,
        speechSynthesis: {
            speak: utterance => spoken.push(utterance),
            cancel: () => { cancellations += 1; },
        },
    };
    return { browser, recognizers, spoken, cancellations: () => cancellations };
}

function result(transcript, isFinal = true) {
    return Object.assign([{ transcript }], { isFinal });
}

test('feature-detects missing voice APIs without affecting typed chat', () => {
    const voice = createMochiVoice({});
    const chat = createChatState();
    assert.equal(voice.getSnapshot().recognition, 'unsupported');
    assert.equal(voice.getSnapshot().playbackSupported, false);
    voice.startRecognition(() => assert.fail('Unsupported recognition produced text'));
    voice.play(0, 'Hello');
    voice.stopAll();
    chat.setDraft('Typing still works');
    assert.equal(chat.getSnapshot().draft, 'Typing still works');
});

test('starts prefixed recognition only on request and puts only final text into the current editable draft', () => {
    const { browser, recognizers } = browserFixture({ prefixed: true });
    const voice = createMochiVoice(browser);
    const chat = createChatState(() => assert.fail('Dictation sent the message automatically'));
    const append = text => chat.setDraft(appendDictation(chat.getSnapshot().draft, text));
    assert.equal(recognizers.length, 0);
    voice.startRecognition(append);
    voice.startRecognition(append);
    assert.equal(recognizers.length, 1);
    const [mic] = recognizers;
    assert.equal(mic.started, true);
    assert.equal(mic.continuous, false);
    assert.equal(mic.interimResults, false);
    assert.equal(voice.getSnapshot().recognition, 'starting');
    mic.onstart();
    assert.equal(voice.getSnapshot().recognition, 'listening');
    chat.setDraft('Typed while listening');
    mic.onresult({ resultIndex: 1, results: [result('previous'), result('interim', false), result(' final ')] });
    assert.equal(chat.getSnapshot().draft, 'Typed while listening final');
    mic.onend();
    assert.equal(voice.getSnapshot().recognition, 'stopped');
    assert.deepEqual(chat.getSnapshot().messages, []);
    chat.setDraft('Edited result');
    assert.equal(chat.getSnapshot().draft, 'Edited result');
});

test('keeps dictation within the composer limit without splitting a surrogate pair', () => {
    const nearLimit = 'a'.repeat(MAX_MESSAGE_LENGTH - 2);
    assert.equal(appendDictation('  ', ' words '), '  words');
    assert.equal(appendDictation(nearLimit, 'more'), nearLimit + ' m');
    assert.equal(appendDictation(nearLimit, '🚀'), nearLimit);
    assert.equal(appendDictation('a'.repeat(MAX_MESSAGE_LENGTH), 'more').length, MAX_MESSAGE_LENGTH);
});

test('surfaces permission denial and ignores callbacks from ended or aborted recognition', () => {
    const { browser, recognizers } = browserFixture();
    const voice = createMochiVoice(browser);
    const unexpected = () => assert.fail('Stale recognition modified the draft');
    voice.startRecognition(unexpected);
    const [denied] = recognizers;
    const lateEnd = denied.onend;
    const lateResult = denied.onresult;
    denied.onerror({ error: 'not-allowed' });
    lateEnd();
    lateResult({ resultIndex: 0, results: [result('stale text')] });
    assert.equal(voice.getSnapshot().recognition, 'denied');
    voice.startRecognition(unexpected);
    const retried = recognizers[1];
    const lateStart = retried.onstart;
    voice.stopAll();
    assert.equal(retried.aborted, true);
    assert.equal(retried.onresult, null);
    lateStart();
    assert.equal(voice.getSnapshot().recognition, 'stopped');
});

test('recognizes synchronous permission denial as a recoverable microphone state', () => {
    const voice = createMochiVoice({
        SpeechRecognition: class {
            start() { throw new DOMException('Permission denied', 'NotAllowedError'); }
        },
    });
    voice.startRecognition(() => assert.fail('Denied microphone produced text'));
    assert.equal(voice.getSnapshot().recognition, 'denied');
});

test('reads explicitly selected text, cancels replacement playback, and ignores old completion events', () => {
    const { browser, spoken, cancellations } = browserFixture();
    const voice = createMochiVoice(browser);
    assert.equal(spoken.length, 0);
    voice.play(1, 'First reply');
    assert.equal(spoken[0].text, 'First reply');
    const oldEnd = spoken[0].onend;
    voice.play(3, 'Second reply');
    assert.equal(cancellations(), 1);
    assert.equal(voice.getSnapshot().playingId, 3);
    oldEnd();
    assert.equal(voice.getSnapshot().playingId, 3);
    spoken[1].onend();
    assert.equal(voice.getSnapshot().playingId, null);
    voice.play(5, 'Third reply');
    spoken[2].onerror();
    assert.equal(voice.getSnapshot().playingId, null);
    assert.match(voice.getSnapshot().playbackError, /Read-aloud/);
});

test('microphone and playback are mutually exclusive and cleanup releases only active speech', () => {
    const { browser, recognizers, spoken, cancellations } = browserFixture();
    const voice = createMochiVoice(browser);
    voice.stopAll();
    assert.equal(cancellations(), 0);
    voice.startRecognition(() => {});
    voice.play(1, 'Reply');
    assert.equal(recognizers[0].aborted, true);
    voice.startRecognition(() => {});
    assert.equal(cancellations(), 1);
    assert.equal(spoken[0].onend, null);
    voice.play(3, 'Another reply');
    voice.stopAll();
    assert.equal(recognizers[1].aborted, true);
    assert.equal(cancellations(), 2);
    assert.equal(voice.getSnapshot().playingId, null);
});
