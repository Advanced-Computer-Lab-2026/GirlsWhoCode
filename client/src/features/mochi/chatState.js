export const MAX_MESSAGE_LENGTH = 4000;
const MAX_PATHNAME_LENGTH = 500;
const initialState = { draft: '', messages: [], pending: null, sending: false, error: '', failedDraft: '' };
const initialHistory = {
    conversationId: null, conversations: [], pinnedIds: [], nextCursor: null,
    historyLoading: false, historyError: '', conversationLoading: false, conversationError: '', full: false,
    refreshError: '', accessDenied: false, retryPending: false,
};

export function buildChatRequest(draft, pathname) {
    const message = draft.trim();
    if (!message || message.length > MAX_MESSAGE_LENGTH) return null;

    const path = pathname?.trim();
    return path && path.length <= MAX_PATHNAME_LENGTH
        ? { message, pageContext: { pathname: path } }
        : { message };
}

export function canSubmitChat({ draft, pending, retryPending, sending, failedDraft }) {
    return !sending && (!pending || retryPending) && (retryPending || Boolean((draft || failedDraft || '').trim())) && draft.length <= MAX_MESSAGE_LENGTH;
}

const refreshError = 'Mochi replied. Refresh the conversation to load the saved history.';

function chatError(error) {
    const details = error?.response?.data?.error;
    if (details?.requestState === 'FAILED' && details.code === 'RATE_LIMITED') {
        const seconds = details.retryAfterSeconds;
        const duration = seconds >= 60
            ? `${Math.floor(seconds / 60)} min${seconds % 60 ? ` ${seconds % 60} sec` : ''}`
            : `${seconds} ${seconds === 1 ? 'second' : 'seconds'}`;
        const delay = Number.isSafeInteger(seconds) && seconds > 0 ? ` Wait at least ${duration}.` : ' Wait before sending again.';
        return 'Mochi has reached its usage limit.' + delay + ' Check History, then send a new request.';
    }
    if (details?.requestState === 'FAILED' && details.code === 'LLM_UNAVAILABLE') {
        return 'Mochi could not complete this request. Check History, then send a new request.';
    }
    switch (details?.code) {
        case 'CONVERSATION_BUSY': return 'Another message is running in this conversation. Wait for it to finish, then refresh History and retry.';
        case 'REQUEST_CONFLICT': return 'This request conflicts with a previous submission. Check History before sending again.';
        case 'REQUEST_IN_PROGRESS': return 'This request is running or its outcome is uncertain. Check History or retry the original submission.';
        case 'REQUEST_FAILED': return 'This request failed. Check History for any saved message, then send again to start a new request.';
    }
    switch (error?.response?.status) {
        case 503: return 'Mochi is temporarily unavailable. Check History before sending again.';
        case 429: return 'Mochi is receiving too many messages. Try again in a moment.';
        default: return 'Mochi couldn’t reply. Your message is still here. Please try again.';
    }
}

export function createChatState(sendMessage, history, { onAssistantReply, pinStorageKey } = {}) {
    const emptyState = history ? { ...initialState, ...initialHistory } : initialState;
    let pinnedIds = [];
    if (pinStorageKey) {
        try {
            const stored = JSON.parse(window.localStorage.getItem(pinStorageKey));
            if (Array.isArray(stored)) pinnedIds = [...new Set(stored.filter(id => typeof id === 'string' && /^[a-f\d]{24}$/i.test(id)))];
        } catch { /* storage unavailable */ }
    }
    let state = history ? { ...emptyState, pinnedIds } : emptyState;
    let conversationId;
    let activeRequest;
    let activeSelection;
    let activeList;
    const retries = new Map();
    const listeners = new Set();

    function update(changes) {
        state = { ...state, ...changes };
        listeners.forEach(listener => listener());
    }

    function savePins(ids) {
        pinnedIds = ids;
        if (pinStorageKey) {
            try {
                window.localStorage.setItem(pinStorageKey, JSON.stringify(ids));
            } catch { /* keep pins in memory while storage is unavailable */ }
        }
    }

    function forgetConversation(id) {
        if (pinnedIds.includes(id)) savePins(pinnedIds.filter(pin => pin !== id));
        update({ pinnedIds, conversations: state.conversations.filter(row => row.id !== id) });
    }

    function blockIfUnauthorized(error) {
        const status = error?.response?.status;
        if (status !== 401 && status !== 403) return false;
        const controllers = [activeRequest, activeSelection, activeList];
        activeRequest = activeSelection = activeList = conversationId = undefined;
        controllers.forEach(controller => controller?.abort());
        retries.clear();
        state = emptyState;
        update({
            accessDenied: true,
            error: status === 401 ? 'Your session has ended. Sign in again to continue.' : 'Access to Mochi was denied.',
        });
        return true;
    }

    async function loadHistory({ more = false } = {}) {
        if (!history || state.accessDenied || (more && (!state.nextCursor || activeList))) return false;
        activeList?.abort();
        const controller = new AbortController();
        activeList = controller;
        update({ historyLoading: true, historyError: '' });
        try {
            const page = await history.list({ cursor: more ? state.nextCursor : undefined, signal: controller.signal });
            if (activeList !== controller) return false;
            const conversations = more
                ? [...new Map([...state.conversations, ...page.conversations].map(row => [row.id, row])).values()]
                : page.conversations;
            update({ conversations, nextCursor: page.nextCursor });
            if (!more) {
                // Pins can be older than the first page. Resolve them without advancing its cursor.
                const listed = new Set(conversations.map(row => row.id));
                const olderPins = pinnedIds.filter(id => !listed.has(id));
                const results = await Promise.allSettled(olderPins.map(async id => {
                    const { title, updatedAt } = await history.get(id, { signal: controller.signal });
                    return { id, title, updatedAt };
                }));
                if (activeList !== controller) return false;
                const olderRows = results.flatMap((result, index) => {
                    if (result.status === 'fulfilled') return [result.value];
                    if (result.reason?.response?.status === 404) forgetConversation(olderPins[index]);
                    return [];
                });
                update({ conversations: [...state.conversations, ...olderRows] });
            }
            return true;
        } catch (error) {
            if (activeList === controller && !blockIfUnauthorized(error)) update({ historyError: 'Couldn’t load conversations. Try again.' });
            return false;
        } finally {
            if (activeList === controller) {
                activeList = undefined;
                update({ historyLoading: false });
            }
        }
    }

    async function selectConversation(id) {
        if (!history || state.accessDenied) return false;
        const previous = activeRequest;
        activeRequest = undefined;
        previous?.abort();
        activeSelection?.abort();
        conversationId = undefined;
        const controller = new AbortController();
        activeSelection = controller;
        const draft = !id && (state.full || state.conversationError) ? state.draft : '';
        update({ ...initialState, draft, conversationId: null, conversationLoading: true, conversationError: '', full: false, refreshError: '', retryPending: false });
        try {
            const conversation = id
                ? await history.get(id, { signal: controller.signal })
                : await history.create({ signal: controller.signal });
            if (activeSelection !== controller) return false;
            conversationId = conversation.id;
            const unresolved = retries.get(conversationId);
            update({
                conversationId, messages: conversation.messages,
                ...(unresolved && { retryPending: true }),
            });
            if (!id) void loadHistory();
            return true;
        } catch (error) {
            if (activeSelection === controller && !blockIfUnauthorized(error)) {
                if (id && error?.response?.status === 404) forgetConversation(id);
                update({ conversationError: id
                    ? 'This conversation couldn’t be opened. Select it again or start a new conversation.'
                    : 'Couldn’t start a new conversation. Try again.' });
            }
            return false;
        } finally {
            if (activeSelection === controller) {
                activeSelection = undefined;
                update({ conversationLoading: false });
            }
        }
    }

    async function refreshConversation() {
        if (!history || !conversationId || activeRequest || activeSelection || state.accessDenied) return false;
        const controller = new AbortController();
        activeSelection = controller;
        update({ conversationLoading: true });
        try {
            const conversation = await history.get(conversationId, { signal: controller.signal });
            if (activeSelection !== controller) return false;
            update({ messages: conversation.messages, refreshError: '' });
            return true;
        } catch (error) {
            if (activeSelection === controller && !blockIfUnauthorized(error)) update({ refreshError });
            return false;
        } finally {
            if (activeSelection === controller) {
                activeSelection = undefined;
                update({ conversationLoading: false });
            }
        }
    }

    return {
        refreshConversation,
        getSnapshot: () => state,
        loadHistory,
        togglePin(id) {
            if (!history || state.accessDenied || !state.conversations.some(row => row.id === id)) return;
            savePins(pinnedIds.includes(id) ? pinnedIds.filter(pin => pin !== id) : [...pinnedIds, id]);
            update({ pinnedIds });
        },
        selectConversation,
        subscribe(listener) {
            listeners.add(listener);
            return () => listeners.delete(listener);
        },
        setDraft(draft) {
            if (!activeRequest && !state.accessDenied && !state.retryPending) {
                update({ draft, failedDraft: '', error: '' });
            }
        },
        async send(pathname) {
            if (activeRequest || activeSelection || state.full || state.conversationError || state.accessDenied || !sendMessage) return false;
            const retry = retries.get(conversationId);
            const input = retry?.request ?? buildChatRequest(state.draft || state.failedDraft, pathname);
            if (!input) return false;
            const submission = retry ?? {
                request: input, id: history ? crypto.randomUUID() : undefined,
                knownMessageIds: new Set(state.messages.map(message => message.id)),
            };
            const { request } = submission;

            const controller = new AbortController();
            activeRequest = controller;
            const userMessage = { role: 'user', content: request.message };
            const hasSavedUser = messages => messages.some(message =>
                message.role === 'user' && message.content === request.message && !submission.knownMessageIds.has(message.id));
            update({ draft: '', failedDraft: '', pending: hasSavedUser(state.messages) ? { ...userMessage, saved: true } : userMessage, sending: true, error: '' });
            let acknowledged;
            try {
                if (history && !conversationId) {
                    const conversation = await history.create({ signal: controller.signal });
                    if (activeRequest !== controller) return false;
                    conversationId = conversation.id;
                    update({ conversationId });
                }
                const id = conversationId;
                if (history) retries.set(id, submission);
                const reply = await sendMessage(id, request, { signal: controller.signal, requestId: submission.id });
                if (activeRequest !== controller) return false;
                if (reply?.message?.role !== 'assistant' || typeof reply.message.content !== 'string'
                    || !reply.conversationId || (conversationId && reply.conversationId !== conversationId)) {
                    throw new Error('Invalid chat response.');
                }
                conversationId = reply.conversationId;
                if (history) {
                    acknowledged = reply.message;
                    retries.delete(conversationId);
                    const conversation = await history.get(conversationId, { signal: controller.signal });
                    if (activeRequest !== controller) return false;
                    update({ messages: conversation.messages, draft: '', pending: null, refreshError: '', retryPending: false });
                    // A replay or history-only message cannot unlock an action.
                    if (!retry) onAssistantReply?.(reply);
                    void loadHistory();
                } else {
                    update({
                        messages: [...state.messages, userMessage, { role: 'assistant', content: reply.message.content }],
                        draft: '',
                    });
                }
                return true;
            } catch (error) {
                if (activeRequest !== controller) return false;
                if (blockIfUnauthorized(error)) return false;
                if (acknowledged) {
                    const messages = state.messages.some(message => message.id === acknowledged.id)
                        ? state.messages
                        : [...state.messages, ...(hasSavedUser(state.messages) ? [] : [userMessage]), acknowledged];
                    update({ messages, draft: '', pending: null, refreshError, retryPending: false });
                    void loadHistory();
                    return true;
                }
                const code = error?.response?.data?.error?.code;
                if (['REQUEST_FAILED', 'REQUEST_CONFLICT', 'CONVERSATION_LIMIT_REACHED', 'VALIDATION_ERROR'].includes(code)
                    || (['RATE_LIMITED', 'LLM_UNAVAILABLE'].includes(code) && error?.response?.data?.error?.requestState === 'FAILED')) {
                    retries.delete(conversationId);
                }
                const full = history && error?.response?.data?.error?.code === 'CONVERSATION_LIMIT_REACHED';
                update(full
                    ? { full: true, draft: request.message, retryPending: false, error: 'This conversation is full. Start a new conversation to continue.' }
                    : { error: chatError(error), retryPending: retries.get(conversationId) === submission,
                        failedDraft: retries.get(conversationId) === submission ? '' : request.message });
                if (history && conversationId) {
                    try {
                        const conversation = await history.get(conversationId, { signal: controller.signal });
                        if (activeRequest === controller) {
                            const savedUser = hasSavedUser(conversation.messages);
                            const last = conversation.messages.at(-1);
                            const partial = savedUser && last?.role === 'user' && last.content === request.message
                                && !submission.knownMessageIds.has(last.id);
                            update({
                                messages: conversation.messages,
                                ...(savedUser && { pending: { ...userMessage, saved: true } }),
                                ...(partial && { error: state.error + ' Your message is saved. There is no reply after it yet.' }),
                            });
                        }
                    } catch (historyError) {
                        if (activeRequest === controller) blockIfUnauthorized(historyError);
                        // Retain the send error and separate retry request if reconciliation also fails.
                    }
                }
                return false;
            } finally {
                if (activeRequest === controller) {
                    activeRequest = undefined;
                    update({ pending: null, sending: false });
                }
            }
        },
        reset() {
            const previousRequest = activeRequest;
            activeRequest = undefined;
            conversationId = undefined;
            retries.clear();
            const selection = activeSelection;
            const list = activeList;
            activeSelection = undefined;
            activeList = undefined;
            previousRequest?.abort();
            selection?.abort();
            list?.abort();
            update(history ? { ...emptyState, pinnedIds } : emptyState);
        },
    };
}
