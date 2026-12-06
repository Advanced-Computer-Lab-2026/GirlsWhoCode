export const MAX_MESSAGE_LENGTH = 4000;
const MAX_PATHNAME_LENGTH = 500;
const initialState = { draft: '', messages: [], pending: null, error: '' };
const initialHistory = {
    conversationId: null, conversations: [], nextCursor: null,
    historyLoading: false, historyError: '', conversationLoading: false, conversationError: '', full: false,
};

export function buildChatRequest(draft, pathname) {
    const message = draft.trim();
    if (!message || message.length > MAX_MESSAGE_LENGTH) return null;

    const path = pathname?.trim();
    return path && path.length <= MAX_PATHNAME_LENGTH
        ? { message, pageContext: { pathname: path } }
        : { message };
}

function chatError(error) {
    switch (error?.response?.status) {
        case 401: return 'Your session has ended. Sign in again to continue.';
        case 429: return 'Mochi is receiving too many messages. Try again in a moment.';
        default: return 'Mochi couldn’t reply. Your message is still here. Please try again.';
    }
}

export function createChatState(sendMessage, history, { onAssistantReply } = {}) {
    const emptyState = history ? { ...initialState, ...initialHistory } : initialState;
    let state = emptyState;
    let conversationId;
    let activeRequest;
    let activeSelection;
    let activeList;
    let retry;
    const listeners = new Set();

    function update(changes) {
        state = { ...state, ...changes };
        listeners.forEach(listener => listener());
    }

    async function loadHistory({ more = false } = {}) {
        if (!history || (more && (!state.nextCursor || activeList))) return false;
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
            return true;
        } catch {
            if (activeList === controller) update({ historyError: 'Couldn’t load conversations. Try again.' });
            return false;
        } finally {
            if (activeList === controller) {
                activeList = undefined;
                update({ historyLoading: false });
            }
        }
    }

    async function selectConversation(id) {
        if (!history) return false;
        const previous = activeRequest;
        activeRequest = undefined;
        previous?.abort();
        activeSelection?.abort();
        retry = undefined;
        conversationId = undefined;
        const controller = new AbortController();
        activeSelection = controller;
        const draft = !id && (state.full || state.conversationError) ? state.draft : '';
        update({ ...initialState, draft, conversationId: null, conversationLoading: true, conversationError: '', full: false });
        try {
            const conversation = id
                ? await history.get(id, { signal: controller.signal })
                : await history.create({ signal: controller.signal });
            if (activeSelection !== controller) return false;
            conversationId = conversation.id;
            update({ conversationId, messages: conversation.messages });
            if (!id) void loadHistory();
            return true;
        } catch {
            if (activeSelection === controller) {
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

    return {
        getSnapshot: () => state,
        loadHistory,
        selectConversation,
        subscribe(listener) {
            listeners.add(listener);
            return () => listeners.delete(listener);
        },
        setDraft(draft) {
            if (!activeRequest) update({ draft, error: '' });
        },
        async send(pathname) {
            if (activeRequest || activeSelection || state.full || state.conversationError || !sendMessage) return false;
            const request = buildChatRequest(state.draft, pathname);
            if (!request) return false;

            const controller = new AbortController();
            activeRequest = controller;
            const userMessage = { role: 'user', content: request.message };
            update({ pending: userMessage, error: '' });
            try {
                if (history && !conversationId) {
                    const conversation = await history.create({ signal: controller.signal });
                    if (activeRequest !== controller) return false;
                    conversationId = conversation.id;
                    update({ conversationId });
                }
                const fingerprint = JSON.stringify(request);
                if (history && retry?.fingerprint !== fingerprint) retry = { fingerprint, id: crypto.randomUUID() };
                const reply = await sendMessage(conversationId, request, { signal: controller.signal, requestId: retry?.id });
                if (activeRequest !== controller) return false;
                if (reply?.message?.role !== 'assistant' || typeof reply.message.content !== 'string'
                    || !reply.conversationId || (conversationId && reply.conversationId !== conversationId)) {
                    throw new Error('Invalid chat response.');
                }
                conversationId = reply.conversationId;
                if (history) {
                    const conversation = await history.get(conversationId, { signal: controller.signal });
                    if (activeRequest !== controller) return false;
                    update({ messages: conversation.messages, draft: '', pending: null });
                    // Only an accepted fresh reply can unlock a preview. History selection
                    // and reconciliation after a failed send never emit this signal.
                    onAssistantReply?.(reply);
                    void loadHistory();
                } else {
                    update({
                        messages: [...state.messages, userMessage, { role: 'assistant', content: reply.message.content }],
                        draft: '',
                    });
                }
                retry = undefined;
                return true;
            } catch (error) {
                if (activeRequest !== controller) return false;
                const full = history && error?.response?.data?.error?.code === 'CONVERSATION_LIMIT_REACHED';
                update(full
                    ? { full: true, error: 'This conversation is full. Start a new conversation to continue.' }
                    : { error: chatError(error) });
                if (history && conversationId && error?.response?.status !== 401) {
                    try {
                        const conversation = await history.get(conversationId, { signal: controller.signal });
                        if (activeRequest === controller) update({ messages: conversation.messages });
                    } catch {
                        // Retain the send error and editable draft if reconciliation also fails.
                    }
                }
                return false;
            } finally {
                if (activeRequest === controller) {
                    activeRequest = undefined;
                    update({ pending: null });
                }
            }
        },
        reset() {
            const previousRequest = activeRequest;
            activeRequest = undefined;
            conversationId = undefined;
            retry = undefined;
            const selection = activeSelection;
            const list = activeList;
            activeSelection = undefined;
            activeList = undefined;
            previousRequest?.abort();
            selection?.abort();
            list?.abort();
            update(emptyState);
        },
    };
}
