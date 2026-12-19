import React, { useCallback, useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Bell, CheckCheck, FileText, ArrowLeftRight, KanbanSquare, MessageSquare, Flag, Users, Volume2, VolumeX } from "lucide-react";
import axios from "axios";

const API = `${(import.meta.env.VITE_BACKEND_URL || "").replace(/\/$/, "")}/api`;
const authHeader = () => ({ headers: { Authorization: `Bearer ${localStorage.getItem("token")}` } });
const POLL_MS = 3000; // check every 3 seconds while the page is visible
const HIDDEN_POLL_MS = 30000; // check less often while the tab is in the background (saves server requests)

/* ---------- notification sound ----------
   A short two-note chime made with the browser's Web Audio API, so no sound file is needed.
   Browsers only allow sound after the user has clicked or typed on the page once,
   so the audio is "unlocked" on the first click/key press. */
let audioCtx = null;
const getAudio = () => {
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) audioCtx = new Ctx();
  return audioCtx;
};
const unlockAudio = () => {
  const ctx = getAudio();
  if (ctx && ctx.state === "suspended") ctx.resume().catch(() => {});
};
const playChime = () => {
  const ctx = getAudio();
  if (!ctx || ctx.state !== "running") return;
  const now = ctx.currentTime;
  [[880, 0], [1320, 0.12]].forEach(([freq, delay]) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.0001, now + delay);
    gain.gain.exponentialRampToValueAtTime(0.18, now + delay + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + delay + 0.35);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now + delay);
    osc.stop(now + delay + 0.4);
  });
};
const soundEnabled = () => {
  try { return localStorage.getItem("notifSound") !== "off"; } catch { return true; }
};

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
/**
 *   refreshSignal  a number from the dashboard; when it changes (Refresh button) the bell reloads at once
 */
export default function NotificationBell({ rolePath, onSelect, onNew, refreshSignal = 0 }) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState([]);
  const [unread, setUnread] = useState(0);
  const [sound, setSound] = useState(soundEnabled);
  const lastTopId = useRef(null); // newest notification seen so far
  const busy = useRef(false); // skip a check if the previous one is still running
  const boxRef = useRef(null);
  const onNewRef = useRef(onNew);
  useEffect(() => { onNewRef.current = onNew; }, [onNew]);

  const load = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    try {
      const { data } = await axios.get(`${API}/${rolePath}/notifications`, authHeader());
      const list = data.notifications || [];
      setItems(list);
      setUnread(data.unreadCount || 0);

      // Something new arrived since the last check: play the sound and let the dashboard reload its data
      const top = list[0];
      if (lastTopId.current !== null && top && top._id !== lastTopId.current && !top.read) {
        if (soundEnabled()) playChime();
        onNewRef.current?.();
      }
      lastTopId.current = top ? top._id : "";
    } catch {
      /* the bell stays quiet if the request fails */
    } finally {
      busy.current = false;
    }
  }, [rolePath]);

  // first load + polling (fast while visible, slower in a background tab)
  useEffect(() => {
    let timer;
    let stopped = false;
    const tick = async () => {
      await load();
      if (!stopped) timer = setTimeout(tick, document.hidden ? HIDDEN_POLL_MS : POLL_MS);
    };
    tick();
    // coming back to the tab: check straight away
    const onVisible = () => { if (!document.hidden) { clearTimeout(timer); tick(); } };
    document.addEventListener("visibilitychange", onVisible);
    return () => { stopped = true; clearTimeout(timer); document.removeEventListener("visibilitychange", onVisible); };
  }, [load]);

  // Refresh button on the dashboard
  useEffect(() => {
    if (!refreshSignal) return;
    const reload = async () => { await load(); };
    reload();
  }, [refreshSignal, load]);

  // allow sound after the first click or key press on the page
  useEffect(() => {
    document.addEventListener("pointerdown", unlockAudio);
    document.addEventListener("keydown", unlockAudio);
    return () => {
      document.removeEventListener("pointerdown", unlockAudio);
      document.removeEventListener("keydown", unlockAudio);
    };
  }, []);

  const toggleSound = () => {
    const next = !sound;
    setSound(next);
    try { localStorage.setItem("notifSound", next ? "on" : "off"); } catch { /* ignore */ }
    if (next) { unlockAudio(); setTimeout(playChime, 50); } // short preview so the user hears it
  };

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
    } catch { /* ignore */ }
  };

  const select = async (n) => {
    setOpen(false);
    if (!n.read) {
      setItems((list) => list.map((x) => (x._id === n._id ? { ...x, read: true } : x)));
      setUnread((u) => Math.max(0, u - 1));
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
              <div className="flex items-center gap-3">
                <button
                  onClick={toggleSound}
                  title={sound ? "Sound on: click to mute" : "Sound off: click to turn on"}
                  aria-label={sound ? "Mute notification sound" : "Turn on notification sound"}
                  className="rounded-md p-1 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
                >
                  {sound ? <Volume2 size={15} /> : <VolumeX size={15} />}
                </button>
                <button
                  onClick={markAll}
                  disabled={unread === 0}
                  className="flex items-center gap-1 text-xs font-semibold text-blue-600 hover:underline disabled:cursor-default disabled:text-slate-400 disabled:no-underline dark:text-blue-400 dark:disabled:text-slate-500"
                >
                  <CheckCheck size={14} /> Mark all read
                </button>
              </div>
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