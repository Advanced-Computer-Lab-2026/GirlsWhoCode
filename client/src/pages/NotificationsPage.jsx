import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { Button } from '../components/ui/button.jsx';
import { useAuth } from '../context/useAuth';
import {
    listNotifications,
    markNotificationRead,
} from '../api/notifications.js';

function formatTimestamp(value) {
    if (!value) return 'Time unavailable';

    return new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Africa/Cairo',
        dateStyle: 'medium',
        timeStyle: 'short',
    }).format(new Date(value));
}

export default function NotificationsPage() {
    const navigate = useNavigate();
    const { loading: authLoading, isAuthenticated } = useAuth();
    const [page, setPage] = useState(1);
    const [retry, setRetry] = useState(0);
    const [result, setResult] = useState({
        status: 'loading',
        data: [],
        meta: null,
        error: '',
    });
    const [pendingId, setPendingId] = useState(null);

    useEffect(() => {
        if (authLoading || !isAuthenticated) return undefined;

        const controller = new AbortController();

        listNotifications({ page, signal: controller.signal })
            .then((response) => {
                setResult({
                    status: 'success',
                    data: response.data,
                    meta: response.meta,
                    error: '',
                });
            })
            .catch((error) => {
                if (error.code === 'ERR_CANCELED') return;

                setResult({
                    status: 'error',
                    data: [],
                    meta: null,
                    error:
                        error.response?.data?.error?.message ||
                        'Notifications could not be loaded.',
                });
            });

        return () => controller.abort();
    }, [authLoading, isAuthenticated, page, retry]);

    async function handleMarkRead(notificationId) {
        setPendingId(notificationId);

        try {
            const response = await markNotificationRead(notificationId);

            setResult((current) => ({
                ...current,
                data: current.data.map((notification) =>
                    notification.id === notificationId
                        ? {
                              ...notification,
                              isRead: response.data.isRead,
                              readAt: response.data.readAt,
                          }
                        : notification,
                ),
            }));
        } catch (error) {
            setResult((current) => ({
                ...current,
                error:
                    error.response?.data?.error?.message ||
                    'The notification could not be updated.',
            }));
        } finally {
            setPendingId(null);
        }
    }

    if (authLoading) {
        return <section className="p-6" role="status">Checking your session…</section>;
    }

    if (!isAuthenticated) {
        return (
            <section className="p-6" role="alert">
                Please sign in to view your notifications.{' '}
                <Link className="text-primary underline" to="/login">
                    Go to sign in
                </Link>
            </section>
        );
    }

    return (
        <section className="space-y-6 p-4 sm:p-8">
            <div>
                <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => navigate(-1)}
                    className="h-8 gap-1.5 text-xs font-medium"
                >
                    <ArrowLeft className="size-3.5" />
                    Back
                </Button>
            </div>

            <header>
                <h1 className="text-3xl font-semibold tracking-tight">Notifications</h1>
                <p className="mt-1 text-muted-foreground">
                    Review updates related to your account and academic workflow.
                </p>
            </header>

            {result.status === 'loading' && (
                <p role="status">Loading notifications…</p>
            )}

            {result.status === 'error' && (
                <div role="alert" className="space-y-3">
                    <p>{result.error}</p>
                    <Button type="button" variant="outline" onClick={() => setRetry((n) => n + 1)}>
                        Try again
                    </Button>
                </div>
            )}

            {result.status === 'success' && result.error && (
                <p role="alert">{result.error}</p>
            )}

            {result.status === 'success' && result.data.length === 0 && (
                <p className="rounded-lg border border-border p-6 text-muted-foreground">
                    You don’t have any in-app notifications yet.
                </p>
            )}

            {result.status === 'success' && result.data.length > 0 && (
                <div className="space-y-3">
                    {result.data.map((notification) => (
                        <article
                            key={notification.id}
                            className={`rounded-lg border border-border p-4 ${
                                notification.isRead ? 'bg-background' : 'bg-primary/5'
                            }`}
                        >
                            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
                                <div className="space-y-2">
                                    <h2 className="font-semibold">
                                        {notification.type.replaceAll('_', ' ')}
                                        {!notification.isRead && (
                                            <span className="ml-2 text-xs text-primary">Unread</span>
                                        )}
                                    </h2>
                                    <p className="text-sm">{notification.message}</p>
                                    <time
                                        dateTime={notification.createdAt}
                                        className="text-xs text-muted-foreground"
                                    >
                                        {formatTimestamp(notification.createdAt)}
                                    </time>
                                </div>

                                {!notification.isRead && (
                                    <Button
                                        type="button"
                                        variant="outline"
                                        disabled={pendingId === notification.id}
                                        onClick={() => handleMarkRead(notification.id)}
                                    >
                                        {pendingId === notification.id ? 'Saving…' : 'Mark as read'}
                                    </Button>
                                )}
                            </div>
                        </article>
                    ))}

                    {result.meta?.totalPages > 1 && (
                        <div className="flex items-center justify-between border-t border-border pt-4">
                            <span className="text-sm text-muted-foreground">
                                Page {result.meta.page} of {result.meta.totalPages}
                            </span>
                            <div className="flex gap-2">
                                <Button
                                    type="button"
                                    variant="outline"
                                    disabled={page <= 1}
                                    onClick={() => setPage((n) => n - 1)}
                                >
                                    Previous
                                </Button>
                                <Button
                                    type="button"
                                    variant="outline"
                                    disabled={page >= result.meta.totalPages}
                                    onClick={() => setPage((n) => n + 1)}
                                >
                                    Next
                                </Button>
                            </div>
                        </div>
                    )}
                </div>
            )}
        </section>
    );
}