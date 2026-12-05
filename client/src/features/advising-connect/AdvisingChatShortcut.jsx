import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { MessagesSquare } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '../../components/ui/button';
import { ac } from '../../api/advisingConnect.js';
import './AdvisingConnect.css';

export default function AdvisingChatShortcut({ user }) {
  const account = user?.id ?? user?._id ?? user?.gucEmail;
  const role = user?.role;
  const enabled = ['ADVISOR', 'ADVISING_STUDENT'].includes(role);
  const path = role === 'ADVISOR' ? '/advisor/advising-connect' : '/student/advising-connect';
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [count, setCount] = useState(0);
  useEffect(() => {
    setCount(0);
    if (!enabled || !account) return;
    const controller = new AbortController();
    let running = false;
    let previous = new Map();
    const key = `advising-message-alert:${account}`;
    async function refresh() {
      if (running || controller.signal.aborted || document.hidden) return;
      running = true;
      try {
        const rows = await ac('/conversations', 'get', undefined, { signal: controller.signal });
        if (controller.signal.aborted) return;
        const next = new Map(rows.map(c => [c.id, Number(c.unreadCount) || 0]));
        setCount([...next.values()].reduce((a,b)=>a+b,0));
        const fresh = rows.filter(c => (next.get(c.id)||0) > (previous.get(c.id)||0));
        previous = next;
        if (fresh.length && window.location.pathname !== path) {
          toast(
    fresh.length === 1
        ? `New message from ${fresh[0].peerName || 'Advising Connect'}`
        : 'New advising messages',
    {
        id: key,
        className: 'ac-message-toast',
        description: 'You have unread advising messages.',
        icon: <MessagesSquare size={18} />,
        action: {
            label: 'Open chat',
            onClick: () => navigate(path)
        }
    }
);
        }
      } catch { /* retry on next poll; do not expose message data */ }
      finally { running = false; }
    }
    refresh();
    const timer = window.setInterval(refresh, 2000);
    document.addEventListener('visibilitychange', refresh);
    return () => { controller.abort(); window.clearInterval(timer); document.removeEventListener('visibilitychange', refresh); toast.dismiss(key); };
  }, [account, enabled, path, navigate]);
  if (!enabled) return null;
  return <Button type="button" variant="ghost" size="icon" className="guc-topbar-icon-button ac-chat-shortcut" aria-label={`Chats${count ? `, ${count} unread` : ''}`} aria-current={pathname===path?'page':undefined} onClick={()=>navigate(path)}><MessagesSquare size={20} strokeWidth={2.5}/>{count>0&&<span className="guc-topbar-unread-badge">{count>99?'99+':count}</span>}</Button>;
}
