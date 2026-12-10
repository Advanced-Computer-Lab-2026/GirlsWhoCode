import { useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { AlertCircle, ArrowUp, MessageCircle, Mic, PanelLeft, RotateCcw, Square, SquarePen, Volume2 } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import { createLiveSession } from './liveSession.js';
import { Button } from '../../components/ui/button.jsx';
import {
    Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger,
} from '../../components/ui/dialog.jsx';
import { Textarea } from '../../components/ui/textarea.jsx';
import { useAuth } from '../../context/useAuth';
import { canSubmitChat, createChatState, MAX_MESSAGE_LENGTH } from './chatState.js';
import { appendDictation, recognitionMessages, useMochiVoice } from './useMochiVoice.js';
import MochiConversationHistory from './MochiConversationHistory.jsx';
import MochiMessageCards from './cards/MochiMessageCards.jsx';
import MochiActionConfirmation from './actions/MochiActionConfirmation.jsx';
import { createActionState } from './actions/actionState.js';
import './mochi-copilot.css';

function createPreviewSession(role) {
    if (!import.meta.env.DEV || !import.meta.hot) return { chat: createChatState(), actions: createActionState() };
    let loadingTransport;
    const call = method => async (...args) => {
        loadingTransport ??= import('./chatPreview.js').then(module => module.createPreviewHistoryTransport({ role }));
        const transport = await loadingTransport;
        return transport[method](...args);
    };
    const actions = createActionState({ mutate: call('mutateAction'), role, chatScope: () => chat.getSnapshot() });
    const chat = createChatState(call('send'), { create: call('create'), list: call('list'), get: call('get') }, {
        onAssistantReply: actions.receiveFreshReply,
    });
    return { chat, actions };
}

function CopilotSession({ preview, role, accountId }) {
    const { pathname } = useLocation();
    const navigate = useNavigate();
    const [open, setOpen] = useState(false);
    const [historyOpen, setHistoryOpen] = useState(false);
    const [{ chat, actions }] = useState(() => preview
        ? createPreviewSession(role)
        : createLiveSession(role, accountId));
    const state = useSyncExternalStore(chat.subscribe, chat.getSnapshot);
    const actionState = useSyncExternalStore(actions.subscribe, actions.getSnapshot);
    const { draft, messages, pending, error, full, conversationLoading, conversationError } = state;
    const voice = useMochiVoice();
    const { stopAll } = voice;
    const inputId = useId();
    const inputRef = useRef(null);
    const scrollRef = useRef(null);
    const visibleMessages = pending && !pending.saved ? [...messages, pending] : messages;
    const canCompose = !conversationLoading && !conversationError && !full && !state.accessDenied;
    const canSend = canCompose && !actionState.busy && canSubmitChat(state);
    const canRetry = canSend && Boolean(state.retryPending || state.failedDraft) && !draft.trim();
    const canSendDraft = canSend && Boolean(draft.trim()) && !state.retryPending;
    const microphoneActive = voice.recognition === 'starting' || voice.recognition === 'listening';

    useLayoutEffect(() => () => {
        actions.reset();
        chat.reset();
    }, [actions, chat]);
    useEffect(() => {
        if (state.accessDenied) stopAll();
    }, [state.accessDenied, stopAll]);
    useEffect(() => {
        const log = scrollRef.current;
        if (open && log) log.scrollTop = log.scrollHeight;
    }, [open, historyOpen, messages.length, pending, error]);

    function submit(event, retry = false) {
        event.preventDefault();
        if ((retry ? canRetry : canSendDraft) && !actions.getSnapshot().busy) {
            voice.stopRecognition();
            void chat.send(pathname);
        }
    }

    function toggleMicrophone() {
        if (microphoneActive) {
            voice.stopRecognition();
        } else if (open && canCompose && !pending && !state.retryPending) {
            voice.startRecognition(transcript => {
                const currentDraft = chat.getSnapshot().draft;
                chat.setDraft(appendDictation(currentDraft, transcript));
            });
        }
    }

    function changeOpen(nextOpen) {
        if (!nextOpen) voice.stopAll();
        setOpen(nextOpen);
    }

    function toggleHistory() {
        if (!historyOpen) {
            voice.stopAll();
            void chat.loadHistory();
        }
        setHistoryOpen(!historyOpen);
    }

    async function openConversation(id) {
        voice.stopAll();
        actions.leaveConversation();
        if (await chat.selectConversation(id)) {
            setHistoryOpen(false);
            inputRef.current?.focus();
        }
    }

    async function operateAction(operation, binding) {
        if (await actions.operate(operation, binding) && !preview
            && chat.getSnapshot().conversationId === binding.conversationId) {
            await chat.refreshConversation();
        }
    }

    return (
        <Dialog open={open} onOpenChange={changeOpen}>
            <span className="mochi-copilot-launcher-slot">
                <DialogTrigger render={<Button type="button" variant="outline" className="mochi-copilot-launcher" />}>
                    <img src={`${import.meta.env.BASE_URL}winter/mochi-copilot-avatar.png`} width="1312" height="1199" alt="" />
                    <span>Ask Mochi</span>
                </DialogTrigger>
            </span>
            <DialogContent
                className="mochi-copilot-panel"
                initialFocus={inputRef}
            >
                <header className="mochi-copilot-header">
                    {!state.accessDenied && (
                        <Button type="button" variant="ghost" size="icon" className="mochi-history-toggle"
                            aria-label={historyOpen ? 'Close history' : 'Open history'} title={historyOpen ? 'Close history' : 'Open history'}
                            aria-expanded={historyOpen} aria-controls={historyOpen ? `${inputId}-history` : undefined} onClick={toggleHistory}>
                            <PanelLeft aria-hidden="true" />
                        </Button>
                    )}
                    <span className="mochi-copilot-avatar" aria-hidden="true">
                        <img
                            src={`${import.meta.env.BASE_URL}winter/mochi-copilot-avatar.png`}
                            width="1312"
                            height="1199"
                            alt=""
                        />
                    </span>
                    <div>
                        <DialogTitle>Mochi Copilot</DialogTitle>
                        <DialogDescription>Academic workspace assistant</DialogDescription>
                    </div>
                    {!state.accessDenied && !historyOpen && (
                        <Button type="button" variant="ghost" size="icon" className="mochi-header-new"
                            aria-label="New conversation" title="New conversation" onClick={() => void openConversation()}>
                            <SquarePen aria-hidden="true" />
                        </Button>
                    )}
                </header>
                <div className="mochi-workspace" data-history-open={historyOpen && !state.accessDenied}>
                    {historyOpen && !state.accessDenied && (
                        <aside id={`${inputId}-history`} className="mochi-history-sidebar" aria-label="Chat navigation">
                            <Button type="button" variant="ghost" className="mochi-sidebar-new" onClick={() => void openConversation()}>
                                <SquarePen aria-hidden="true" /> New chat
                            </Button>
                            <MochiConversationHistory
                                state={state}
                                onSelect={id => void openConversation(id)}
                                onLoad={() => void chat.loadHistory()}
                                onMore={() => void chat.loadHistory({ more: true })}
                                onTogglePin={chat.togglePin}
                            />
                        </aside>
                    )}
                    <div className="mochi-chat-pane">
                        <div className="mochi-copilot-body" ref={scrollRef}>
                            {preview && !state.accessDenied && <p className="mochi-copilot-preview">Development preview · Synthetic history resets on reload</p>}
                            {conversationLoading && <p role="status">Opening conversation…</p>}
                            {conversationError && <p role="alert">{conversationError}</p>}
                            {!state.accessDenied && !conversationLoading && !conversationError && !visibleMessages.length && (
                                <div className="mochi-copilot-welcome">
                                    <MessageCircle aria-hidden="true" />
                                    <h2>Hi, I’m Mochi.</h2>
                                    <p>{state.conversationId
                                        ? 'No messages are available in this conversation. You can send a new message.'
                                        : preview
                                            ? 'Try the chat with a sample question.'
                                            : 'Ask Mochi a general question or open a conversation from History.'}</p>
                                </div>
                            )}
                            <ol className="mochi-copilot-thread" role="log" aria-label="Conversation">
                                {visibleMessages.map((message, index) => {
                                    const proposal = actionState.proposal;
                                    const fresh = proposal && proposal.conversationId === state.conversationId
                                        && proposal.messageId === message.id && proposal.action.id === message.pendingAction?.id
                                        && proposal.action.type === message.pendingAction?.type
                                        && (preview || message.pendingAction.status === 'PENDING');
                                    return (
                                        <li key={index} className={`mochi-copilot-message mochi-copilot-message--${message.role}`}>
                                            <span>{message.role === 'user' ? 'You' : 'Mochi'}</span>
                                            <p>{message.content}</p>
                                            <MochiMessageCards key={message.id} message={message} role={role} preview={preview} onNavigate={path => { setOpen(false); navigate(path); }} />
                                            {message.role === 'assistant' && message.pendingAction && (
                                                <MochiActionConfirmation
                                                    key={message.pendingAction.id}
                                                    action={fresh ? actionState.current : message.pendingAction}
                                                    role={role}
                                                    preview={preview}
                                                    actionable={Boolean(fresh && open && !historyOpen && !state.accessDenied)}
                                                    blocked={Boolean(pending || state.sending || conversationLoading || actionState.busy)}
                                                    phase={fresh ? actionState.phase : 'idle'}
                                                    pastExpiry={Boolean(fresh && actionState.pastExpiry)}
                                                    onOperate={operation => void operateAction(operation, {
                                                        conversationId: state.conversationId, messageId: message.id,
                                                        actionId: message.pendingAction.id,
                                                    })}
                                                />
                                            )}
                                            {message.role === 'assistant' && message.content.trim() && (
                                                <Button
                                                    type="button"
                                                    size="sm"
                                                    variant="outline"
                                                    className="mochi-copilot-playback"
                                                    disabled={!voice.playbackSupported}
                                                    onClick={() => {
                                                        if (voice.playingId === index) voice.stopPlayback();
                                                        else if (open) voice.play(index, message.content);
                                                    }}
                                                >
                                                    {voice.playingId === index
                                                        ? <><Square aria-hidden="true" /> Stop playback</>
                                                        : <><Volume2 aria-hidden="true" /> Read aloud</>}
                                                </Button>
                                            )}
                                        </li>
                                    );
                                })}
                            </ol>
                            {pending && !error && <p className="mochi-copilot-status" role="status">Waiting for Mochi’s reply…</p>}
                            {(error || (!state.sending && (state.retryPending || state.failedDraft))) && (!historyOpen || state.accessDenied) && (
                                <div className="mochi-copilot-warning">
                                    <AlertCircle size={18} aria-hidden="true" />
                                    <div className="mochi-copilot-warning-content">
                                        <strong>{error?.includes('usage limit') ? 'Usage limit reached' : 'Message recovery'}</strong>
                                        <p role="alert">{error || 'The previous submission can be retried safely using its original request ID.'}</p>
                                        {(state.retryPending || state.failedDraft) && (
                                            <Button type="button" size="sm" variant="outline" disabled={!canRetry} onClick={event => submit(event, true)}>
                                                <RotateCcw aria-hidden="true" /> {state.retryPending ? 'Retry original' : 'Send again'}
                                            </Button>
                                        )}
                                    </div>
                                </div>
                            )}
                            {state.refreshError && (
                                <div>
                                    <p className="mochi-copilot-error" role="alert">{state.refreshError}</p>
                                    <Button type="button" variant="outline" size="sm" disabled={Boolean(pending || conversationLoading)}
                                        onClick={() => void chat.refreshConversation()}>
                                        Refresh conversation
                                    </Button>
                                </div>
                            )}
                            {!voice.playbackSupported && messages.some(message => message.role === 'assistant') && (
                                <p className="mochi-copilot-status">Read-aloud is unavailable in this browser.</p>
                            )}
                            {voice.playbackError && <p className="mochi-copilot-error" role="status">{voice.playbackError}</p>}
                        </div>
                        <form className="mochi-copilot-composer" onSubmit={submit}>
                            <label className="sr-only" htmlFor={inputId}>Message Mochi</label>
                            <div className="mochi-input-shell">
                                <Textarea
                                    id={inputId}
                                    ref={inputRef}
                                    value={draft}
                                    rows={2}
                                    maxLength={MAX_MESSAGE_LENGTH}
                                    disabled={!canCompose}
                                    readOnly={Boolean(pending || state.sending || state.retryPending)}
                                    aria-describedby={`${inputId}-hint`}
                                    placeholder="Ask Mochi anything…"
                                    onChange={event => chat.setDraft(event.target.value)}
                                    onKeyDown={event => {
                                        if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing
                                            && event.nativeEvent.keyCode !== 229) {
                                            event.preventDefault();
                                            if (canSendDraft) event.currentTarget.form.requestSubmit();
                                        }
                                    }}
                                />
                                <div className="mochi-copilot-controls">
                                    <span id={`${inputId}-hint`}>{draft.length.toLocaleString('en')} / 4,000</span>
                                    <div className="mochi-copilot-composer-actions">
                                        <Button
                                            type="button"
                                            variant="outline"
                                            className="mochi-copilot-microphone"
                                            aria-label={microphoneActive ? 'Stop listening' : 'Dictate'}
                                            title={microphoneActive ? 'Stop listening' : 'Dictate'}
                                            disabled={voice.recognition === 'unsupported' || (!microphoneActive && (!canCompose || Boolean(pending) || state.retryPending))}
                                            aria-describedby={voice.recognition === 'unsupported'
                                                ? `${inputId}-voice-status`
                                                : `${inputId}-voice-privacy ${inputId}-voice-status`}
                                            onClick={toggleMicrophone}
                                        >
                                            {microphoneActive
                                                ? <Square aria-hidden="true" />
                                                : <Mic aria-hidden="true" />}
                                        </Button>
                                        <Button type="submit" aria-label="Send message" title="Send message" disabled={!canSendDraft}>
                                            <ArrowUp aria-hidden="true" />
                                        </Button>
                                    </div>
                                </div>
                            </div>
                            <div className="mochi-copilot-voice-info">
                                <p id={`${inputId}-voice-status`} role="status">{recognitionMessages[voice.recognition]}</p>
                                {voice.recognition !== 'unsupported' && (
                                    <p id={`${inputId}-voice-privacy`}>
                                        Dictation may send audio to your browser vendor’s online recognition service.
                                    </p>
                                )}
                            </div>
                        </form>
                    </div>
                </div>
            </DialogContent>
        </Dialog>
    );
}

export default function MochiCopilot({ preview = false }) {
    const { user, loading } = useAuth();
    const { search } = useLocation();
    const accountId = user?.id ?? user?._id ?? user?.gucEmail;
    if (loading || !accountId) return null;
    const previewEnabled = Boolean(import.meta.env.DEV && import.meta.hot && preview === true && new URLSearchParams(search).get('mochiPreview') === '1');
    return <CopilotSession key={`${accountId}:${user.role}:${previewEnabled}`} preview={previewEnabled} role={user.role} accountId={accountId} />;
}
