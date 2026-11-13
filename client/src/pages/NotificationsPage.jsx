import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Bell, Check, RefreshCw } from 'lucide-react';
import { Button } from '../components/ui/button.jsx';
import { useAuth } from '../context/useAuth';
import { listNotifications, markNotificationRead } from '../api/notifications.js';

function formatTimestamp(value) {
    if (!value || !Number.isFinite(new Date(value).getTime())) return 'Time unavailable';

    return new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Africa/Cairo',
        dateStyle: 'medium',
        timeStyle: 'short',
    }).format(new Date(value));
}

function formatType(value) {
    return String(value || 'Update')
        .replaceAll('_', ' ')
        .toLowerCase()
        .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export default function NotificationsPage() {
    const navigate = useNavigate();
    const { user, loading: authLoading, isAuthenticated } = useAuth();
    const [page, setPage] = useState(1);
    const [retry, setRetry] = useState(0);
    const [pendingId, setPendingId] = useState(null);

    const userKey = user?.id ?? user?._id ?? '';
    const queryKey = `${userKey}:${page}:${retry}`;
    const [resource, setResult] = useState({
        queryKey,
        status: 'loading',
        data: [],
        meta: null,
        error: '',
    });

    const result = resource.queryKey === queryKey ? resource : { status: 'loading', data: [], meta: null, error: '' };

    useEffect(() => {
        if (authLoading || !isAuthenticated) return undefined;

        const controller = new AbortController();

        listNotifications({
            page,
            signal: controller.signal,
        })
            .then((response) => {
                if (controller.signal.aborted) return;
                setResult({
                    queryKey: `${userKey}:${page}:${retry}`,
                    status: 'success',
                    data: response.data,
                    meta: response.meta,
                    error: '',
                });
            })
            .catch((error) => {
                if (controller.signal.aborted || error.code === 'ERR_CANCELED') return;

                setResult({
                    queryKey: `${userKey}:${page}:${retry}`,
                    status: 'error',
                    data: [],
                    meta: null,
                    error:
                        error.response?.data?.error?.message ||
                        'Notifications could not be loaded.',
                });
            });

        return () => controller.abort();
    }, [authLoading, isAuthenticated, userKey, page, retry]);

    async function handleMarkRead(notificationId) {
        if (pendingId !== null) return;
        setPendingId(notificationId);

        try {
            const response = await markNotificationRead(notificationId);
            window.dispatchEvent(new Event("notifications:updated"));
            setResult((current) => current.queryKey !== queryKey ? current : ({
                ...current,
                data: current.data.map((notification) =>
                    notification.id === notificationId
                        ? {
                            ...notification,
                            isRead: response.data.isRead,
                            readAt: response.data.readAt,
                        }
                        : notification
                ),
                error: '',
            }));
        } catch (error) {
            setResult((current) => current.queryKey !== queryKey ? current : ({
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
        return (
            <section className="p-6" role="status">
                Checking your session…
            </section>
        );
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
        <main className="mx-auto max-w-5xl space-y-6 text-foreground p-4 sm:p-8">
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

            <header className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-muted">
                    <Bell className="h-5 w-5" />
                </div>

                <div>
                    <h1 className="text-3xl font-semibold tracking-tight">
                        Notifications
                    </h1>

                    <p className="mt-1 text-sm text-muted-foreground">
                        Review updates related to your account and academic workflow.
                    </p>
                </div>
            </header>

            {result.status === 'loading' && (
                <div
                    role="status"
                    className="rounded-lg border border-border p-5 text-sm text-muted-foreground"
                >
                    Loading notifications…
                </div>
            )}

            {result.status === 'error' && (
                <section
                    role="alert"
                    className="space-y-3 rounded-lg border border-destructive/40 p-5"
                >
                    <p className="text-sm text-destructive">
                        {result.error}
                    </p>

                    <Button
                        type="button"
                        variant="outline"
                        className="gap-2"
                        onClick={() => setRetry((value) => value + 1)}
                    >
                        <RefreshCw className="h-4 w-4" />
                        Try Again
                    </Button>
                </section>
            )}

            {result.status === 'success' && result.error && (
                <p
                    role="alert"
                    className="rounded-lg border border-destructive/40 p-4 text-sm text-destructive"
                >
                    {result.error}
                </p>
            )}

            {result.status === 'success' && result.data.length === 0 && (
                <section className="rounded-xl border border-border bg-card p-8 text-center">
                    <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-lg bg-muted">
                        <Bell className="h-5 w-5 text-muted-foreground" />
                    </div>

                    <h2 className="mt-3 font-semibold">No Notifications</h2>

                    <p className="mt-1 text-sm text-muted-foreground">
                        You don&apos;t have any in-app notifications yet.
                    </p>
                </section>
            )}

            {result.status === 'success' && result.data.length > 0 && (
                <section className="space-y-3">
                    {result.data.map((notification) => (
                        <article
                            key={notification.id}
                            className={`rounded-xl border p-5 ${
                                notification.isRead
                                    ? 'border-border bg-card'
                                    : 'border-primary/30 bg-primary/5'
                            }`}
                        >
                            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                                <div className="min-w-0 space-y-2">
                                    <div className="flex flex-wrap items-center gap-2">
                                        <h2 className="font-semibold">
                                            {formatType(notification.type)}
                                        </h2>

                                        {!notification.isRead && (
                                            <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">
                                                Unread
                                            </span>
                                        )}
                                    </div>

                                    <p className="break-words text-sm">
                                        {notification.message}
                                    </p>

                                    <time
                                        dateTime={notification.createdAt}
                                        className="block text-xs text-muted-foreground"
                                    >
                                        {formatTimestamp(notification.createdAt)}
                                    </time>
                                </div>

                                {!notification.isRead && (
                                    <Button
                                        type="button"
                                        variant="outline"
                                        className="shrink-0 gap-2"
                                        disabled={pendingId !== null}
                                        onClick={() => handleMarkRead(notification.id)}
                                    >
                                        <Check className="h-4 w-4" />
                                        {pendingId === notification.id
                                            ? 'Saving…'
                                            : 'Mark as Read'}
                                    </Button>
                                )}
                            </div>
                        </article>
                    ))}

                    {result.meta?.totalPages > 1 && (
                        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
                            <span className="text-sm text-muted-foreground">
                                Page {result.meta.page} of {result.meta.totalPages}
                            </span>

                            <div className="flex gap-2">
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    disabled={page <= 1}
                                    onClick={() => setPage((value) => value - 1)}
                                >
                                    Previous
                                </Button>

                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    disabled={page >= result.meta.totalPages}
                                    onClick={() => setPage((value) => value + 1)}
                                >
                                    Next
                                </Button>
                            </div>
                        </div>
                    )}
                </section>
            )}
        </main>
    );
}