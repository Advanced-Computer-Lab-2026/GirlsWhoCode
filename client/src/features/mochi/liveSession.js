import {
    createMochiConversation, getMochiConversation, listMochiConversations, mutateMochiAction, sendMochiMessage,
} from '../../api/mochi.js';
import { createChatState } from './chatState.js';
import { createActionState } from './actions/actionState.js';
import { boundActionUpdate, previewForRole } from './actions/actionPreviewData.js';

export function createLiveSession(role) {
    const actions = createActionState({ mutate: mutateMochiAction, role, chatScope: () => chat.getSnapshot() });
    const chat = createChatState(sendMochiMessage, {
        create: createMochiConversation,
        list: listMochiConversations,
        get: getMochiConversation,
    }, {
        onAssistantReply({ conversationId, message }) {
            const proposal = previewForRole(message.pendingAction, role);
            if (proposal?.status !== 'PENDING') return;
            const saved = chat.getSnapshot().messages.find(item => item.id === message.id && item.role === 'assistant');
            const action = boundActionUpdate({ conversationId, action: saved?.pendingAction }, conversationId, proposal);
            if (action?.status === 'PENDING') actions.receiveFreshReply({ conversationId, message: saved });
        },
    });
    return { chat, actions };
}
