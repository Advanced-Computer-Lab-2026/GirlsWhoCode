import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { ChevronDown, ChevronRight, Inbox, RefreshCw, X } from 'lucide-react';

import AdvisorPageHeader from '../components/advising/AdvisorPageHeader.jsx';
import DirectoryTabs from '../components/advising/DirectoryTabs.jsx';
import { Badge } from '../components/ui/badge.jsx';
import { Button } from '../components/ui/button.jsx';
import { useAuth } from '../context/useAuth.js';
import { listNotifications, markNotificationRead } from '../api/notifications.js';
import { invalidateUnreadCount, peekUnreadCount, requestUnreadCount } from '../features/notifications/unreadCount.js';
import {
  fetchRevalidatingResource, invalidateRevalidatingResource, isAbortError, peekRevalidatingResource,
  revalidatingIdentity, revalidatingKey, updateRevalidatingResource,
} from '../features/advising-directory/useDirectoryResource.js';
import { ResourceFreshnessNote } from '../components/shared/ResourceFreshnessNote.jsx';
import { advisingReminder, describeNotification, notificationRowTime, notificationSections, notificationTime } from '../features/notifications/presentation.js';

const loading = { status: 'loading', data: [], meta: null, error: '' };

// One stable result object per saved page, so effects keyed on it do not re-run each render.
const savedResults = new WeakMap();
function savedResult(queryKey, saved) {
  const freshness = saved.stale ? 'stale' : 'refreshing';
  let value = savedResults.get(saved.value);
  if (!value || value.queryKey !== queryKey || value.freshness !== freshness) {
    value = { queryKey, status: 'success', data: saved.value.data, meta: saved.value.meta, error: '', freshness, savedAt: saved.savedAt };
    savedResults.set(saved.value, value);
  }
  return value;
}
const narrowDrawer = '(max-width: 52rem)';
const drawerDuration = 320;

function NotificationIcon({ presentation }) {
  const { person, icon: Icon, tone } = presentation;
  return <span className="notice-inbox-icon" data-tone={tone} aria-hidden="true">
    {person ? <>
      {person.initials}
      {person.photo && <img key={person.photo} src={person.photo} alt="" referrerPolicy="no-referrer"
        onError={event => { event.currentTarget.hidden = true; }} />}
    </> : <Icon size={19} strokeWidth={1.8} />}
  </span>;
}

// Mirrors a loaded day group: real group heading and row classes, enough rows to reach the
// list's height cap so the page keeps its loaded height (and scrollbar) while loading.
const SKELETON_ROWS = 10;
// listNotifications() requests 20 per page by default.
const NOTIFICATIONS_PAGE_SIZE = 20;
const skeletonLine = (width) => <span className="acl-skeleton-line acl-matched-cell" style={{ width }} />;
function NotificationSkeleton() {
  return <div className="notice-inbox-loading" role="status" aria-label="Loading notifications" aria-busy="true">
    <span className="sr-only">Loading notifications…</span>
    <section className="notice-inbox-group" aria-hidden="true">
      <h2><span style={{ display: 'inline-flex', alignItems: 'center', height: '1lh' }}>{skeletonLine('6ch')}</span></h2>
      <ul>{Array.from({ length: SKELETON_ROWS }, (_, row) => <li key={row}>
        <div className="notice-inbox-row">
          <span className="acl-skeleton-line" style={{ width: 38, height: 38, borderRadius: 12 }} />
          <span className="notice-inbox-summary">
            <span className="notice-inbox-title">{skeletonLine(row % 2 ? '22ch' : '16ch')}</span>
            <span className="notice-inbox-preview">{skeletonLine(row % 3 ? '48ch' : '36ch')}</span>
          </span>
          <span className="notice-inbox-meta">{skeletonLine('5ch')}</span>
          <ChevronRight className="notice-inbox-chevron" size={15} />
        </div>
      </li>)}</ul>
    </section>
  </div>;
}

export default function NotificationsPage() {
  const { user, loading: authLoading, isAuthenticated } = useAuth();
  const [page, setPage] = useState(1);
  const [retry, setRetry] = useState(0);
  const [refresh, setRefresh] = useState(0);
  const [filter, setFilter] = useState('all');
  const [resource, setResource] = useState(loading);
  // Start from saved totals (memory cache) so the tab counts don't blink in on every visit.
  const [count, setCount] = useState(() => {
    const value = peekUnreadCount(user);
    return value === null ? null : { account: user?.id ?? user?._id ?? user?.gucEmail ?? '', value };
  });
  const [inboxCount, setInboxCount] = useState(() => {
    const total = peekRevalidatingResource(revalidatingKey(revalidatingIdentity(user), 'notifications:all', 1))?.value?.meta?.total;
    return Number.isInteger(total) && total >= 0 ? { account: user?.id ?? user?._id ?? user?.gucEmail ?? '', value: total } : null;
  });
  const [selection, setSelection] = useState(null);
  const [expandedGroups, setExpandedGroups] = useState(null);
  const [pendingIds, setPendingIds] = useState(() => new Set());
  const [mobile, setMobile] = useState(false);
  const pending = useRef(new Set());
  const currentList = useRef(null);
  const drawer = useRef(null);
  const previousDrawerHeight = useRef(0);
  const detailsTitle = useRef(null);
  const inbox = useRef(null);
  const listViewport = useRef(null);
  const drawerSlot = useRef(null);
  const trigger = useRef(null);
  const restoreFocus = useRef(false);

  const account = user?.id ?? user?._id ?? user?.gucEmail ?? '';
  const scope = JSON.stringify([account, filter]);
  const queryKey = JSON.stringify([scope, page, retry]);
  // Each filter is cached separately: marking an item read changes filtered membership.
  const cacheIdentity = revalidatingIdentity(user);
  const cacheKey = revalidatingKey(cacheIdentity, `notifications:${filter}`, page);
  const saved = resource.queryKey === queryKey ? null : peekRevalidatingResource(cacheKey);
  const result = resource.queryKey === queryKey ? resource : saved ? savedResult(queryKey, saved) : loading;
  const active = !authLoading && isAuthenticated;
  const selected = active && selection?.scope === scope
    ? result.data.find(item => item.id === selection.item.id) ?? selection.item
    : null;
  const drawerOpen = Boolean(selected && !selection.closing);
  const selectedId = drawerOpen ? selected.id : undefined;
  const selectedGroupId = selection?.groupId;
  const unreadOnPage = result.data.filter(item => !item.isRead).length;
  const totalUnread = (count?.account === account ? count.value : null)
    ?? (filter === 'unread' && Number.isInteger(result.meta?.total) ? result.meta.total : null);
  const totalAll = inboxCount?.account === account ? inboxCount.value : null;
  const visible = result.data.filter(item => filter === 'all' || item.isRead === (filter === 'read'));

  const now = new Date();
  const sections = notificationSections(result.data, visible, now);
  const listTotal = result.meta?.total ?? result.data.length;
  // While loading, reserve the pagination footer unless a known total for this filter
  // fits on one page (20 per page). Unknown totals reserve it, so the footer is
  // already in place for multi-page inboxes.
  const knownUnread = count?.account === account ? count.value : null;
  const knownFilterTotal = filter === 'all' ? totalAll
    : filter === 'unread' ? knownUnread
      : totalAll !== null && knownUnread !== null ? totalAll - knownUnread : null;
  const expectPagination = page > 1 || knownFilterTotal === null || knownFilterTotal > NOTIFICATIONS_PAGE_SIZE
    || (filter === 'all' && knownUnread !== null && knownUnread > NOTIFICATIONS_PAGE_SIZE);
  const firstSectionTitle = sections[0]?.[0];
  const detailsId = selected?.id;

  useEffect(() => {
    if (listViewport.current) listViewport.current.scrollTop = 0;
  }, [queryKey, filter]);

  useEffect(() => {
    if (!active) return;
    currentList.current = { account, filter };
    let current = true;
    const load = signal => listNotifications({ page, isRead: filter === 'all' ? undefined : filter === 'read', signal });
    // Always revalidates; identical concurrent requests share one call.
    const request = cacheKey !== null
      ? fetchRevalidatingResource(cacheKey, load)
      : (() => {
          // Without a complete identity, never share or cache the request.
          const controller = new AbortController();
          return {
            promise: Promise.resolve().then(() => load(controller.signal)),
            release: () => controller.abort(),
          };
        })();
    request.promise
      .then(response => {
        if (!current) return;
        if (filter === 'all' && Number.isInteger(response.meta?.total) && response.meta.total >= 0) {
          setInboxCount({ account, value: response.meta.total });
        }
        const lastPage = Math.max(1, response.meta?.totalPages ?? 1);
        if (page > lastPage) {
          setPage(lastPage);
          return;
        }
        setResource({
          queryKey, status: 'success', data: Array.isArray(response.data) ? response.data : [],
          meta: response.meta, error: '',
        });
      })
      .catch(error => {
        if (!current || isAbortError(error)) return;
        const message = error.response?.data?.error?.message || 'Notifications could not be loaded.';
        const saved = peekRevalidatingResource(cacheKey);
        // Keep saved rows visible when only the refresh failed.
        setResource(saved ? {
          queryKey, status: 'success', data: saved.value.data, meta: saved.value.meta, error: '',
          freshness: 'refresh-failed', savedAt: saved.savedAt,
        } : { ...loading, queryKey, status: 'error', error: message });
      });
    return () => {
      current = false;
      request.release();
    };
  }, [account, active, cacheKey, filter, page, queryKey, refresh]);

  useEffect(() => {
    if (!active) return;
    let request;
    function refreshCount() {
      request?.release();
      const current = requestUnreadCount(user);
      request = current;
      let released = false;
      const release = current.release;
      current.release = () => { released = true; release(); };
      current.promise.then(value => {
        if (!released && value !== null) setCount({ account, value });
      }).catch(error => {
        if (!released && !isAbortError(error)) setCount({ account, value: null, failed: true });
      });
    }
    refreshCount();
    window.addEventListener('notifications:updated', refreshCount);
    return () => {
      request?.release();
      window.removeEventListener('notifications:updated', refreshCount);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `account` identifies the user
  }, [active, account]);

  useEffect(() => {
    const media = window.matchMedia(narrowDrawer);
    function update() { setMobile(media.matches); }
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);

  useEffect(() => {
    const slot = drawerSlot.current;
    const viewport = listViewport.current;
    const firstCard = viewport?.querySelector('.notice-inbox-group > ul > li > .notice-inbox-row');
    if (mobile || !detailsId || !slot || !firstCard) return;

    const workspace = slot.parentElement;
    function alignDrawer() {
      // Measure the start of the list in its unscrolled position.
      const top = firstCard.getBoundingClientRect().top + viewport.scrollTop
        - workspace.getBoundingClientRect().top;
      slot.style.setProperty('--notice-drawer-offset', `${top}px`);
    }

    alignDrawer();
    const observer = new ResizeObserver(alignDrawer);
    observer.observe(viewport.previousElementSibling);
    observer.observe(firstCard.closest('.notice-inbox-group').firstElementChild);
    if (viewport.firstElementChild?.matches('.notice-inbox-feedback')) {
      observer.observe(viewport.firstElementChild);
    }
    return () => {
      observer.disconnect();
      slot.style.removeProperty('--notice-drawer-offset');
    };
  }, [mobile, detailsId, result, firstSectionTitle]);

  useEffect(() => {
    let resize;
    if (selectedId) {
      if (drawer.current) {
        drawer.current.scrollTop = 0;
        const panel = drawer.current.closest('aside');
        const from = previousDrawerHeight.current;
        const to = panel.offsetHeight;
        previousDrawerHeight.current = 0;
        if (!mobile && from && from !== to && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
          resize = panel.animate([{ height: `${from}px` }, { height: `${to}px` }], {
            duration: drawerDuration,
            easing: 'cubic-bezier(.22, .72, .26, 1)',
          });
        }
      }
      detailsTitle.current?.focus({ preventScroll: true });
    } else if (restoreFocus.current) {
      restoreFocus.current = false;
      const target = trigger.current?.isConnected ? trigger.current
        : selectedGroupId && document.getElementById(`notice-group-${selectedGroupId}`);
      (target || inbox.current?.querySelector('[aria-pressed="true"]'))?.focus();
    }
    return () => resize?.cancel();
  }, [selectedId, selectedGroupId, mobile]);

  useEffect(() => {
    if (!selection?.closing) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const timer = setTimeout(() => setSelection(current => current === selection ? null : current), reduced ? 0 : drawerDuration);
    return () => clearTimeout(timer);
  }, [selection]);

  useEffect(() => {
    if (!selectedId) return;
    function onKeyDown(event) {
      if (event.key === 'Escape' && !event.defaultPrevented) {
        event.preventDefault();
        restoreFocus.current = true;
        setSelection(current => current && { ...current, closing: true });
      }
      if (event.key !== 'Tab' || !mobile || !drawer.current) return;
      const controls = [...drawer.current.closest('aside').querySelectorAll('button:not(:disabled), a[href]')];
      const first = controls[0];
      const last = controls.at(-1);
      if (!controls.includes(document.activeElement) || (event.shiftKey ? document.activeElement === first : document.activeElement === last)) {
        event.preventDefault();
        (event.shiftKey ? last : first)?.focus();
      }
    }
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [selectedId, mobile]);

  async function markRead(notification) {
    const writeKey = JSON.stringify([account, notification.id]);
    if (notification.isRead || pending.current.has(writeKey)) return;
    pending.current.add(writeKey);
    setPendingIds(new Set(pending.current));

    function updateRow(update, error) {
      setSelection(current => current?.scope === scope && current.item.id === notification.id
        ? { ...current, item: update(current.item) } : current);
      setResource(current => current.queryKey === queryKey ? {
        ...current,
        ...(error || current.errorId === notification.id ? { error, errorId: error ? notification.id : null } : {}),
        data: current.data.map(item => item.id === notification.id ? update(item) : item),
      } : current);
    }

    updateRow(item => ({ ...item, isRead: true, readAt: new Date().toISOString() }), '');
    try {
      const response = await markNotificationRead(notification.id);
      const confirm = item => ({ ...item, isRead: response.data?.isRead ?? true, readAt: response.data?.readAt ?? item.readAt });
      updateRow(confirm, '');
      // Apply the confirmed result to saved "All" pages; filtered pages change membership.
      updateRevalidatingResource(cacheIdentity, 'notifications:all', value => ({
        ...value, data: Array.isArray(value.data) ? value.data.map(item => item.id === notification.id ? confirm(item) : item) : value.data,
      }));
      invalidateRevalidatingResource(cacheIdentity, 'notifications:unread');
      invalidateRevalidatingResource(cacheIdentity, 'notifications:read');
      invalidateUnreadCount(user);
      const current = currentList.current;
      if (current?.account === account && (current.filter !== 'all' || current.filter !== filter)) {
        setRefresh(value => value + 1);
      }
      window.dispatchEvent(new Event('notifications:updated'));
    } catch (error) {
      updateRow(() => notification, error.response?.data?.error?.message || 'The notification could not be updated.');
    } finally {
      pending.current.delete(writeKey);
      setPendingIds(new Set(pending.current));
    }
  }

  function openNotification(event, notification, groupId) {
    if (drawerOpen && selectedId !== notification.id) {
      previousDrawerHeight.current = drawer.current?.closest('aside').getBoundingClientRect().height ?? 0;
    }
    trigger.current = event.currentTarget;
    setSelection({ scope, item: notification, groupId });
    // The existing inbox marks unread notifications on activation.
    return markRead(notification);
  }

  function closeNotification() {
    restoreFocus.current = true;
    setSelection(current => current && { ...current, closing: true });
  }

  if (!authLoading && !isAuthenticated) {
    return <section role="alert">Please sign in to view your notifications. <Link to="/login">Go to sign in</Link></section>;
  }

  const presentation = selected && describeNotification(selected);
  const selectedReminder = selected && advisingReminder(selected);
  const fullTime = selected && notificationTime(selected.createdAt, true);
  const saving = selected && pendingIds.has(JSON.stringify([account, selected.id]));
  // Fall back to the page's unread rows only when the inbox total couldn't be loaded;
  // while it is still loading, show no number rather than one that changes.
  const pageCount = totalUnread === null && count?.account === account && count.failed === true;
  const shownUnread = totalUnread ?? (pageCount && result.status === 'success' ? unreadOnPage : null);
  const totalRead = filter === 'read' && Number.isInteger(result.meta?.total)
    ? result.meta.total
    : totalAll !== null && totalUnread !== null && totalUnread <= totalAll ? totalAll - totalUnread : null;
  const filters = [
    { id: 'all', label: <>All{totalAll !== null && <span className="notice-inbox-tab-count">{totalAll}</span>}</> },
    { id: 'unread', label: <>Unread{shownUnread !== null && (
      <span className="notice-inbox-filter-count" data-page-count={pageCount}
        title={pageCount ? 'Unread on this page' : 'Unread in your inbox'}>
        {shownUnread}{pageCount && <span className="sr-only"> on this page</span>}
      </span>
    )}</> },
    { id: 'read', label: <>Read{totalRead !== null && <span className="notice-inbox-tab-count">{totalRead}</span>}</> },
  ];
  const emptyTitle = filter === 'unread' ? 'You’re all caught up'
    : filter === 'read' ? 'No read notifications' : 'No notifications yet';

  function selectFilter(next) {
    if (next === filter) return;
    setSelection(null);
    setPage(1);
    setFilter(next);
  }

  function changePage(next) {
    setSelection(null);
    setPage(next);
  }

  function toggleGroup(id) {
    setExpandedGroups(current => {
      const ids = new Set(current?.queryKey === queryKey ? current.ids : []);
      if (ids.has(id)) ids.delete(id);
      else ids.add(id);
      return { queryKey, ids };
    });
  }

  function renderRow(notification, groupId) {
    const item = describeNotification(notification);
    const reminder = groupId && advisingReminder(notification);
    const expanded = selectedId === notification.id;
    return <li key={notification.id}>
      <button type="button" className="notice-inbox-row notice-inbox-item" data-unread={!notification.isRead}
        aria-expanded={expanded} aria-controls={expanded ? 'notification-details' : undefined}
        onClick={event => openNotification(event, notification, groupId)}>
        <NotificationIcon presentation={item} />
        <span className="notice-inbox-summary">
          <span className="notice-inbox-title">{reminder ? `Student ${reminder.studentNumber}` : item.title}</span>
          <span className="notice-inbox-preview">
            {item.person && <strong>{item.person.name}{item.person.role && ` · ${item.person.role}`} · </strong>}
            {notification.message}
          </span>
        </span>
        <span className="notice-inbox-meta">
          <time dateTime={notification.createdAt} title={notificationTime(notification.createdAt, true)}>{notificationRowTime(notification.createdAt, now)}</time>
          <span className="sr-only">{notification.isRead ? 'Read' : 'Unread'}</span>
        </span>
        <ChevronRight className="notice-inbox-chevron" size={15} aria-hidden="true" />
      </button>
    </li>;
  }

  function renderEntry(entry) {
    if (!entry.items) return renderRow(entry.item);
    const expanded = expandedGroups?.queryKey === queryKey && expandedGroups.ids.has(entry.id);
    const unread = entry.items.filter(item => !item.isRead).length;
    return <li key={entry.id} className="notice-inbox-bundle">
      <button type="button" id={`notice-group-${entry.id}`} className="notice-inbox-row notice-inbox-group-toggle"
        aria-expanded={Boolean(expanded)} aria-controls={`notice-items-${entry.id}`}
        data-selected={Boolean(selectedId && entry.items.some(item => item.id === selectedId))}
        data-unread={unread > 0} onClick={() => toggleGroup(entry.id)}>
        <NotificationIcon presentation={describeNotification(entry.items[0])} />
        <span className="notice-inbox-summary">
          <span className="notice-inbox-title">{entry.items.length} advising deadline {entry.items.length === 1 ? 'reminder' : 'reminders'}</span>
          <span className="notice-inbox-preview">Deadline: {notificationTime(entry.deadline)} · {entry.items.length} {entry.items.length === 1 ? 'notification' : 'notifications'} in this view</span>
        </span>
        <span className="notice-inbox-group-controls">
          {unread > 0 && <span className="notice-inbox-unread-count">{unread} unread</span>}
          <span className="notice-inbox-disclosure">
            <span>{expanded ? 'Hide reminders' : `Show ${entry.items.length} ${entry.items.length === 1 ? 'reminder' : 'reminders'}`}</span>
            <ChevronDown className="notice-inbox-chevron" size={16} aria-hidden="true" />
          </span>
        </span>
      </button>
      <ul id={`notice-items-${entry.id}`} className="notice-inbox-bundle-items" hidden={!expanded}>
        {expanded && entry.items.map(item => renderRow(item, entry.id))}
      </ul>
    </li>;
  }

  const details = selected && (
    <aside id="notification-details" className="notice-inbox-drawer" data-open={drawerOpen}
      role={mobile ? 'dialog' : undefined} aria-modal={mobile && drawerOpen || undefined}
      inert={!drawerOpen} aria-hidden={!drawerOpen || undefined} aria-labelledby="notification-details-title">
      <div className="notice-inbox-drawer-bar">
        <span>Notification Details</span>
        <Button variant="ghost" size="icon-sm" aria-label="Close notification details" onClick={closeNotification}><X aria-hidden="true" /></Button>
      </div>
      <div className="notice-inbox-drawer-body" ref={drawer}>
        <div className="notice-inbox-detail-hero" key={selected.id}>
          <div className="notice-inbox-origin">
            <NotificationIcon presentation={presentation} />
            <div><strong>{presentation.label}</strong><span>{presentation.origin}{presentation.person?.role && ` · ${presentation.person.role}`}</span></div>
          </div>
          <h2 tabIndex={-1} ref={detailsTitle} id="notification-details-title">{presentation.title}</h2>
        </div>
        <div className="notice-inbox-detail-content">
          <p className="notice-inbox-message">{selected.message}</p>
          <dl className="notice-inbox-detail-facts">
            <div><dt>Received</dt><dd><time dateTime={selected.createdAt}>{fullTime}{fullTime !== 'Time unavailable' && ' (Cairo)'}</time></dd></div>
            <div><dt>Status</dt><dd><Badge variant="secondary">{saving ? 'Saving…' : selected.isRead ? 'Read' : 'Unread'}</Badge></dd></div>
            {selected.isRead && !saving && selected.readAt && <div><dt>Read at</dt><dd><time dateTime={selected.readAt}>{notificationTime(selected.readAt, true)}</time></dd></div>}
            {selectedReminder && <div><dt>Advising deadline</dt><dd>{notificationTime(selectedReminder.deadline)} (Cairo date)</dd></div>}
          </dl>
          {result.error && result.errorId === selected.id && <p className="notice-inbox-drawer-error" role="alert">{result.error}</p>}
        </div>
      </div>
      {!selected.isRead && <footer className="notice-inbox-actions">
        <Button size="sm" onClick={() => {
          detailsTitle.current?.focus({ preventScroll: true });
          return markRead(selected);
        }}>Mark as read</Button>
      </footer>}
    </aside>
  );

  // Advising Student pages share the Academic Records header; other roles are unchanged.
  const studentHeader = user?.role === 'ADVISING_STUDENT';

  return (
    <section className={studentHeader ? 'notice-inbox student-page-frame' : 'notice-inbox'} aria-label="Notifications"
      data-compact={active && result.status === 'success' && visible.length <= 3}
      aria-busy={result.freshness === 'refreshing' || result.freshness === 'stale' || undefined}>
      <ResourceFreshnessNote freshness={result.freshness} savedAt={result.savedAt} onRetry={() => setRetry(value => value + 1)} />
      <div ref={inbox} className="notice-inbox-main" inert={mobile && drawerOpen}>
        <AdvisorPageHeader
          variant={studentHeader ? 'student' : 'advisor'}
          eyebrow={user?.role === 'ADVISOR' ? 'ADVISOR PORTAL' : ''}
          title="Notifications"
          description="Stay updated on requests, assignments, and important system events."
        />

        <div className="notice-inbox-workspace" data-open={!mobile && drawerOpen}>
          <div className="notice-inbox-surface">
            <div className="notice-inbox-toolbar">
              <DirectoryTabs views={filters} selectedId={filter} onSelect={selectFilter} label="Notification filters" />
            </div>

            <div className="notice-inbox-scroll" ref={listViewport} role="region" aria-label="Notification list" tabIndex={0}>
              {(authLoading || result.status === 'loading' || (active && result.status === 'success' && visible.length === 0 && listTotal > 0)) && <NotificationSkeleton />}
              {active && result.error && (!selected || result.errorId !== selected.id) && (
                <div className="notice-inbox-feedback" role="alert">
                  <p>{result.error}</p>
                  {result.status === 'error' && <Button variant="outline" size="sm" onClick={() => setRetry(value => value + 1)}>
                    <RefreshCw aria-hidden="true" />Try again
                  </Button>}
                </div>
              )}

              {active && result.status === 'success' && listTotal === 0 && (
                <div className="notice-inbox-empty" role="status">
                  <span className="notice-inbox-icon" data-tone="blue"><Inbox size={22} aria-hidden="true" /></span>
                  <div>
                    <h2>{emptyTitle}</h2>
                    <p>{filter === 'unread' ? 'You have no unread notifications.' : filter === 'read'
                      ? 'Notifications you’ve read will appear here.' : 'Updates about academic activity will appear here.'}</p>
                    {filter !== 'all' && <Button variant="outline" size="sm" onClick={() => selectFilter('all')}>View all notifications</Button>}
                  </div>
                </div>
              )}

              {active && sections.map(([title, entries]) => (
                <section key={title} className="notice-inbox-group" aria-label={title}>
                  <h2>{title}</h2>
                  <ul>{entries.map(renderEntry)}</ul>
                </section>
              ))}
            </div>

            {(authLoading || result.status === 'loading') && expectPagination && (
              <footer className="notice-inbox-pagination" aria-hidden="true">
                <span>{skeletonLine('11ch')}</span>
                <div>
                  <Button variant="outline" size="sm" disabled tabIndex={-1}>Previous</Button>
                  <Button variant="outline" size="sm" disabled tabIndex={-1}>Next</Button>
                </div>
              </footer>
            )}

            {active && result.status === 'success' && result.meta?.totalPages > 1 && (
              <footer className="notice-inbox-pagination">
                <span>Page {result.meta.page} of {result.meta.totalPages}</span>
                <div>
                  <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => changePage(page - 1)}>Previous</Button>
                  <Button variant="outline" size="sm" disabled={page >= result.meta.totalPages} onClick={() => changePage(page + 1)}>Next</Button>
                </div>
              </footer>
            )}
          </div>
          <div className="notice-inbox-drawer-slot" ref={drawerSlot}>{!mobile && details}</div>
        </div>
      </div>

      {mobile && details && createPortal(details, document.body)}
    </section>
  );
}
