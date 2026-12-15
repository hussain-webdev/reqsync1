import React, { useCallback, useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Bell, CheckCheck, FileText, ArrowLeftRight, KanbanSquare, MessageSquare, Flag, Users } from "lucide-react";
import axios from "axios";

const API = `${(import.meta.env.VITE_BACKEND_URL || "").replace(/\/$/, "")}/api`;
const authHeader = () => ({ headers: { Authorization: `Bearer ${localStorage.getItem("token")}` } });
const POLL_MS = 30000;

const KIND_ICON = {
  requirement: FileText,
  "change-request": ArrowLeftRight,
  task: KanbanSquare,
  comment: MessageSquare,
  milestone: Flag,
  team: Users,
};

const timeAgo = (value) => {
  const seconds = Math.max(0, Math.floor((Date.now() - new Date(value).getTime()) / 1000));
  if (seconds < 60) return "just now";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.floor(hours / 24);
  return days < 7 ? `${days} d ago` : new Date(value).toLocaleDateString();
};

/**
 * Bell icon with unread count and a dropdown list of notifications.
 *   rolePath  "client" | "pm" | "developer"  (part of the API URL)
 *   onSelect  called with the notification the user clicked, so the dashboard can open the right tab
 *   onNew     called when new notifications arrive, so the dashboard can reload its data
 */
export default function NotificationBell({ rolePath, onSelect, onNew }) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState([]);
  const [unread, setUnread] = useState(0);
  const lastUnread = useRef(null);
  const boxRef = useRef(null);
  const onNewRef = useRef(onNew);
  useEffect(() => { onNewRef.current = onNew; }, [onNew]);

  const load = useCallback(async () => {
    try {
      const { data } = await axios.get(`${API}/${rolePath}/notifications`, authHeader());
      setItems(data.notifications || []);
      setUnread(data.unreadCount || 0);
      if (lastUnread.current !== null && data.unreadCount > lastUnread.current) onNewRef.current?.();
      lastUnread.current = data.unreadCount;
    } catch {
      /* the bell stays quiet if the request fails */
    }
  }, [rolePath]);

  // first load + polling
  useEffect(() => {
    let timer;
    const tick = async () => {
      await load();
      timer = setTimeout(tick, POLL_MS);
    };
    tick();
    return () => clearTimeout(timer);
  }, [load]);

  // close when clicking outside
  useEffect(() => {
    if (!open) return;
    const close = (e) => { if (boxRef.current && !boxRef.current.contains(e.target)) setOpen(false); };
    const esc = (e) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("keydown", esc); };
  }, [open]);

  const toggle = () => {
    if (!open) load();
    setOpen(!open);
  };

  const markAll = async () => {
    try {
      await axios.put(`${API}/${rolePath}/notifications/read-all`, {}, authHeader());
      setItems((list) => list.map((n) => ({ ...n, read: true })));
      setUnread(0);
      lastUnread.current = 0;
    } catch { /* ignore */ }
  };

  const select = async (n) => {
    setOpen(false);
    if (!n.read) {
      setItems((list) => list.map((x) => (x._id === n._id ? { ...x, read: true } : x)));
      setUnread((u) => Math.max(0, u - 1));
      lastUnread.current = Math.max(0, (lastUnread.current || 1) - 1);
      axios.put(`${API}/${rolePath}/notifications/${n._id}/read`, {}, authHeader()).catch(() => {});
    }
    onSelect?.(n);
  };

  return (
    <div className="relative" ref={boxRef}>
      <button
        onClick={toggle}
        className="relative rounded-xl p-2 text-slate-500 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
        aria-label={`Notifications${unread ? ` (${unread} unread)` : ""}`}
      >
        <Bell size={20} />
        {unread > 0 && (
          <span className="absolute -right-0.5 -top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white ring-2 ring-white dark:ring-slate-950">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.98 }}
            transition={{ duration: 0.15 }}
            className="fixed left-3 right-3 top-16 z-40 overflow-hidden sm:absolute sm:left-auto sm:right-0 sm:top-12 sm:w-[22rem] rounded-xl border border-slate-200 bg-white shadow-lg dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3 dark:border-slate-800">
              <p className="text-sm font-bold">Notifications {unread > 0 && <span className="ml-1 text-xs font-semibold text-rose-500">{unread} new</span>}</p>
              <button
                onClick={markAll}
                disabled={unread === 0}
                className="flex items-center gap-1 text-xs font-semibold text-blue-600 hover:underline disabled:cursor-default disabled:text-slate-400 disabled:no-underline dark:text-blue-400 dark:disabled:text-slate-500"
              >
                <CheckCheck size={14} /> Mark all read
              </button>
            </div>
            <ul className="max-h-[26rem] overflow-y-auto">
              {items.length === 0 ? (
                <li className="px-4 py-10 text-center text-sm text-slate-400">You're all caught up.</li>
              ) : (
                items.map((n) => {
                  const Icon = KIND_ICON[n.kind] || Bell;
                  return (
                    <li key={n._id}>
                      <button
                        onClick={() => select(n)}
                        className={`flex w-full gap-3 border-b border-slate-50 px-4 py-3 text-left transition hover:bg-slate-50 dark:border-slate-800/60 dark:hover:bg-slate-800/60 ${n.read ? "" : "bg-blue-50/60 dark:bg-blue-500/5"}`}
                      >
                        <span className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${n.read ? "bg-slate-100 text-slate-400 dark:bg-slate-800" : "bg-blue-600 text-white"}`}>
                          <Icon size={15} />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className={`block text-sm ${n.read ? "text-slate-500 dark:text-slate-400" : "font-medium text-slate-800 dark:text-slate-100"}`}>{n.message}</span>
                          <span className="mt-0.5 block text-xs text-slate-400">
                            {n.projectName ? `${n.projectName} · ` : ""}{timeAgo(n.createdAt)}
                          </span>
                        </span>
                        {!n.read && <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-blue-500" />}
                      </button>
                    </li>
                  );
                })
              )}
            </ul>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}