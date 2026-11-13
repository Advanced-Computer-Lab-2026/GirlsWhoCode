
import api from '../lib/api.js';

export async function listNotifications({
    page = 1,
    pageSize = 20,
    signal,
} = {}) {
    const response = await api.get('/notifications', {
        params: { page, pageSize },
        signal,
    });

    return response.data;
}

export async function markNotificationRead(notificationId) {
    const response = await api.patch(
        `/notifications/${encodeURIComponent(notificationId)}/read`,
    );

    return response.data;
}

export async function getUnreadNotificationCount({
    signal,
} = {}) {
    const response = await api.get(
        '/notifications/unread-count',
        { signal }
    );

    return response.data.data.count;
}
