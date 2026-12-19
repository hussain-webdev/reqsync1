import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { LogoMark } from "../components/Logo.jsx";
import NotificationBell from "../components/NotificationBell.jsx";
import ThemeToggle, { AppearanceCard } from "../components/ThemeToggle.jsx";
import { EditProfileCard, ChangePasswordCard } from "../components/AccountSettings.jsx";
import MilestoneTimeline from "../components/MilestoneTimeline.jsx";
import { motion, AnimatePresence, animate } from "framer-motion";
import {
  LayoutDashboard, FileText, ArrowLeftRight, History, Search, X, Sun, Moon,
  LogOut, Menu, CheckCircle2, Clock, Loader2, ListChecks, Inbox, ChevronRight,
  PanelLeftClose, PanelLeftOpen, UserRound, MessageSquare, Send, KanbanSquare, Bell, Play, SendHorizontal, RefreshCw,
} from "lucide-react";
import {
  ResponsiveContainer, PieChart, Pie, Cell, Tooltip, XAxis, YAxis, CartesianGrid, BarChart, Bar,
} from "recharts";
import axios from "axios";

// Backend address comes from the .env file (VITE_BACKEND_URL=http://localhost:4000)
const API = `${(import.meta.env.VITE_BACKEND_URL || "").replace(/\/$/, "")}/api`;
// Every protected request sends the login token saved by the login page
const authHeader = () => ({ headers: { Authorization: `Bearer ${localStorage.getItem("token")}` } });

const getErrorMessage = (err, fallback = "Something went wrong") => {
  if (!err?.response) return "Cannot reach the server. Is the backend running?";
  return err.response.data?.message || fallback;
};
const clearSession = () => ["token", "role", "user"].forEach((k) => localStorage.removeItem(k));
const formatDateTime = (value) =>
  value ? new Date(value).toLocaleString("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "";

/* ================================================================== */
/*  HELPERS (same design as the client dashboard)                      */
/* ================================================================== */
const TASK_COLUMNS = [
  { key: "assigned", label: "To Do", dot: "bg-sky-500" },
  { key: "in-progress", label: "In Progress", dot: "bg-blue-500" },
  { key: "ready-for-review", label: "Client Review", dot: "bg-violet-500" },
  { key: "completed", label: "Done", dot: "bg-emerald-500" },
];
// The next step a developer can take from each task status
const NEXT_STEP = {
  assigned: { to: "in-progress", label: "Start work", icon: Play },
  "in-progress": { to: "ready-for-review", label: "Submit for review", icon: SendHorizontal },
};
const OPEN = ["assigned", "in-progress"];
const PRIORITY_ORDER = { High: 0, Medium: 1, Low: 2 };
const ROLE_NAME = { client: "Client", projectManager: "Project Manager", developer: "Developer" };
// Label shown for each task status ("Approved" means it is waiting for the developer to start)
const TASK_LABEL = { assigned: "To Do", "in-progress": "In Progress", "ready-for-review": "Ready for Review", completed: "Completed" };
const TASK_COLOR = { assigned: "#38bdf8", "in-progress": "#3b82f6", "ready-for-review": "#8b5cf6", completed: "#10b981" };

const taskKey = (t) => `${t.projectId}:${t.requirementId}`;
const reqLabel = (t) => t.reqId || String(t.requirementId).slice(-6);

// "Read" marks for change notices are kept in this browser
const SEEN_KEY = "devSeenChanges";
const loadSeen = () => {
  try { return new Set(JSON.parse(localStorage.getItem(SEEN_KEY) || "[]")); } catch { return new Set(); }
};

const statusStyles = {
  Pending: { badge: "bg-amber-50 text-amber-700 ring-amber-200 dark:bg-amber-500/10 dark:text-amber-300 dark:ring-amber-500/20", dot: "bg-amber-500", color: "#f59e0b" },
  Approved: { badge: "bg-sky-50 text-sky-700 ring-sky-200 dark:bg-sky-500/10 dark:text-sky-300 dark:ring-sky-500/20", dot: "bg-sky-500", color: "#38bdf8" },
  "In Progress": { badge: "bg-blue-50 text-blue-700 ring-blue-200 dark:bg-blue-500/10 dark:text-blue-300 dark:ring-blue-500/20", dot: "bg-blue-500", color: "#3b82f6" },
  "Ready for Review": { badge: "bg-violet-50 text-violet-700 ring-violet-200 dark:bg-violet-500/10 dark:text-violet-300 dark:ring-violet-500/20", dot: "bg-violet-500", color: "#8b5cf6" },
  Completed: { badge: "bg-emerald-50 text-emerald-700 ring-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-300 dark:ring-emerald-500/20", dot: "bg-emerald-500", color: "#10b981" },
  Rejected: { badge: "bg-rose-50 text-rose-700 ring-rose-200 dark:bg-rose-500/10 dark:text-rose-300 dark:ring-rose-500/20", dot: "bg-rose-500", color: "#f43f5e" },
  "Clarification Needed": { badge: "bg-orange-50 text-orange-700 ring-orange-200 dark:bg-orange-500/10 dark:text-orange-300 dark:ring-orange-500/20", dot: "bg-orange-500", color: "#fb923c" },
  Fallback: { badge: "bg-slate-100 text-slate-600 ring-slate-200 dark:bg-slate-700/40 dark:text-slate-300 dark:ring-slate-600", dot: "bg-slate-400", color: "#94a3b8" },
};
const priorityStyles = {
  High: "bg-rose-50 text-rose-600 dark:bg-rose-500/10 dark:text-rose-300",
  Medium: "bg-amber-50 text-amber-600 dark:bg-amber-500/10 dark:text-amber-300",
  Low: "bg-slate-100 text-slate-600 dark:bg-slate-700/50 dark:text-slate-300",
};
const avatarColors = ["bg-blue-600", "bg-violet-600", "bg-emerald-600", "bg-rose-600", "bg-sky-600", "bg-amber-600"];

const card = "rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900";
const inputCls = "w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-4 focus:ring-blue-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:focus:ring-blue-500/20";
const primaryBtn = "inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-blue-700 disabled:opacity-60";
const solidBtn = (color) => `inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold text-white transition disabled:cursor-not-allowed disabled:opacity-50 ${color}`;

const initials = (name = "") =>
  name.split(" ").filter((w) => w && !w.endsWith(".")).map((w) => w[0]).join("").slice(0, 2).toUpperCase() || "?";

const StatusBadge = ({ status }) => {
  const s = statusStyles[status] || statusStyles.Fallback;
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${s.badge}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${s.dot}`} />
      {status}
    </span>
  );
};

const PriorityBadge = ({ priority }) => (
  <span className={`rounded-md px-2 py-0.5 text-xs font-semibold ${priorityStyles[priority] || priorityStyles.Medium}`}>{priority || "Medium"}</span>
);

const ProgressBar = ({ value = 0, tone = "blue" }) => (
  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
    <motion.div
      className={`h-full rounded-full ${tone === "green" ? "bg-emerald-500" : "bg-blue-600"}`}
      initial={{ width: 0 }}
      animate={{ width: `${value}%` }}
      transition={{ duration: 0.9, ease: "easeOut" }}
    />
  </div>
);

const CountUp = ({ value }) => {
  const [n, setN] = useState(0);
  useEffect(() => {
    const c = animate(0, value, { duration: 1, onUpdate: (v) => setN(Math.round(v)) });
    return () => c.stop();
  }, [value]);
  return <>{n}</>;
};

const Avatar = ({ name = "?", size = "h-8 w-8", text = "text-xs" }) => {
  const idx = [...name].reduce((a, c) => a + c.charCodeAt(0), 0) % avatarColors.length;
  return (
    <div title={name} className={`${size} ${text} flex shrink-0 items-center justify-center rounded-full ${avatarColors[idx]} font-semibold text-white`}>
      {initials(name)}
    </div>
  );
};

const Modal = ({ title, onClose, children }) => (
  <motion.div
    className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
    initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
    onClick={onClose}
  >
    <motion.div
      className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl bg-white dark:bg-slate-900 dark:text-slate-100"
      initial={{ scale: 0.94, opacity: 0, y: 20 }} animate={{ scale: 1, opacity: 1, y: 0 }} exit={{ scale: 0.94, opacity: 0 }}
      onClick={(e) => e.stopPropagation()}
    >
      <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4 dark:border-slate-800">
        <h3 className="text-lg font-bold">{title}</h3>
        <button onClick={onClose} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800" aria-label="Close">
          <X size={20} />
        </button>
      </div>
      <div className="p-5">{children}</div>
    </motion.div>
  </motion.div>
);

const EmptyState = ({ title, subtitle, action }) => (
  <div className="flex flex-col items-center justify-center py-14 text-center">
    <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-blue-50 text-blue-500 dark:bg-blue-500/10">
      <Inbox size={30} />
    </div>
    <p className="font-semibold">{title}</p>
    <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{subtitle}</p>
    {action}
  </div>
);

const SectionTitle = ({ title, subtitle, right }) => (
  <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
    <div>
      <h2 className="text-base font-bold text-slate-800 dark:text-slate-100">{title}</h2>
      {subtitle && <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{subtitle}</p>}
    </div>
    {right}
  </div>
);

const fadeUp = {
  hidden: { opacity: 0, y: 6 },
  show: (i = 0) => ({ opacity: 1, y: 0, transition: { delay: i * 0.06, duration: 0.4 } }),
};

const Label = ({ children }) => <label className="mb-1 block text-sm font-semibold">{children}</label>;
const InfoBox = ({ tone = "slate", children }) => {
  const tones = {
    slate: "bg-slate-50 text-slate-600 dark:bg-slate-800 dark:text-slate-300",
    orange: "bg-orange-50 text-orange-800 dark:bg-orange-500/10 dark:text-orange-300",
    amber: "bg-amber-50 text-amber-800 dark:bg-amber-500/10 dark:text-amber-300",
    rose: "bg-rose-50 text-rose-700 dark:bg-rose-500/10 dark:text-rose-300",
  };
  return <div className={`mt-3 rounded-xl p-3 text-sm ${tones[tone]}`}>{children}</div>;
};

/* ================================================================== */
/*  MAIN COMPONENT                                                     */
/* ================================================================== */
export default function DeveloperDashboard() {
  const navigate = useNavigate();
  const [user, setUser] = useState(() => {
    try { return JSON.parse(localStorage.getItem("user") || "null"); } catch { return null; }
  });
  const [milestones, setMilestones] = useState([]);
  const [dataVersion, setDataVersion] = useState(0); // goes up on Refresh / new notification, so open comments reload

  const [dark, setDark] = useState(() => {
    try { return localStorage.getItem("theme") === "dark"; } catch { return false; }
  });
  // light / dark theme (remembered in this browser)
  const setTheme = (isDark) => {
    setDark(isDark);
    try { localStorage.setItem("theme", isDark ? "dark" : "light"); } catch { /* storage unavailable */ }
  };
  const [tab, setTab] = useState("overview");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);

  // Server data
  const [tasks, setTasks] = useState([]);
  const [progress, setProgress] = useState(null);
  const [changes, setChanges] = useState([]);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  // UI state
  const [seen, setSeen] = useState(loadSeen);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");
  const [projectFilter, setProjectFilter] = useState("All");
  const [historyQuery, setHistoryQuery] = useState("");
  const [activeKey, setActiveKey] = useState(null);
  const [comments, setComments] = useState([]);
  const [commentText, setCommentText] = useState("");

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(""), 2800);
  };

  /* ---------- data loading ---------- */
  const load = useCallback(async () => {
    const [t, p, c, a, ms, me] = await Promise.all([
      axios.get(`${API}/developer/my-tasks`, authHeader()),
      axios.get(`${API}/developer/progress`, authHeader()),
      axios.get(`${API}/developer/requirement-changes`, authHeader()),
      axios.get(`${API}/developer/recent-activity`, authHeader()),
      axios.get(`${API}/developer/milestones`, authHeader()),
      axios.get(`${API}/developer/profile`, authHeader()),
    ]);
    setMilestones(ms.data.milestones || []);
    setUser(me.data.developer);
    setTasks(t.data.tasks || []);
    setProgress(p.data);
    setChanges(c.data.requirementChanges || []);
    setHistory(a.data.recentActivity || []);
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        await load();
      } catch (err) {
        if (!cancelled) setLoadError(getErrorMessage(err, "Could not load your dashboard"));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [load]);

  const activeTask = tasks.find((t) => taskKey(t) === activeKey) || null;

  // load comments when a task is opened
  useEffect(() => {
    if (!activeTask) return;
    let cancelled = false;
    axios.get(`${API}/developer/project/${activeTask.projectId}/task/${activeTask.requirementId}/comments`, authHeader())
      .then((r) => { if (!cancelled) setComments(r.data.comments || []); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [activeTask?.projectId, activeTask?.requirementId, dataVersion]); // eslint-disable-line react-hooks/exhaustive-deps

  /* ---------- derived ---------- */
  const devName = user?.name || "Developer";
  const openTasks = tasks.filter((t) => OPEN.includes(t.taskStatus)).sort((a, b) => PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority]);
  const unseen = changes.filter((c) => !seen.has(c._id));
  const projects = [...new Set([...tasks, ...changes, ...history].map((x) => x.projectName).filter(Boolean))].sort();
  const inProject = (x) => projectFilter === "All" || x.projectName === projectFilter;
  const filteredChanges = changes.filter(inProject);
  const filteredHistory = history.filter((h) => inProject(h) && h.activity.toLowerCase().includes(historyQuery.toLowerCase()));

  const stats = useMemo(() => ({
    todo: progress?.assigned ?? 0,
    inProgress: progress?.inProgress ?? 0,
    review: progress?.readyForReview ?? 0,
    completed: progress?.completed ?? 0,
    total: progress?.total ?? 0,
    overall: progress?.percentage ?? 0,
  }), [progress]);

  const statusChart = useMemo(
    () => Object.keys(TASK_LABEL)
      .map((k) => ({ name: TASK_LABEL[k], value: tasks.filter((t) => t.taskStatus === k).length, color: TASK_COLOR[k] }))
      .filter((d) => d.value > 0),
    [tasks]
  );
  const priorityChart = useMemo(
    () => ["High", "Medium", "Low"].map((p) => ({ name: p, count: tasks.filter((t) => t.priority === p).length })),
    [tasks]
  );

  const filtered = tasks.filter((t) => {
    const q = search.toLowerCase();
    return (statusFilter === "All" || t.displayStatus === statusFilter) &&
      (projectFilter === "All" || t.projectName === projectFilter) &&
      (t.title.toLowerCase().includes(q) || reqLabel(t).toLowerCase().includes(q));
  });

  // one project filter shared by My Tasks, Requirements, Change Updates and History
  const projectSelect = (extra = "") => (
    <select aria-label="Filter by project" className={`${inputCls} ${extra}`} value={projectFilter} onChange={(e) => setProjectFilter(e.target.value)}>
      <option value="All">All projects</option>
      {projects.map((p) => <option key={p} value={p}>{p}</option>)}
    </select>
  );

  /* ---------- actions ---------- */
  /* ---------- Refresh button: fetch fresh data + notifications now ---------- */
  const [refreshing, setRefreshing] = useState(false);
  const [refreshSignal, setRefreshSignal] = useState(0);
  const handleRefresh = async () => {
    if (refreshing) return;
    setRefreshing(true);
    setRefreshSignal((n) => n + 1); // tells the bell to reload too
    try {
      await load();
      setDataVersion((v) => v + 1);
      showToast("Dashboard updated");
    } catch (err) {
      showToast(getErrorMessage(err, "Could not refresh. Please try again."));
    } finally {
      setRefreshing(false);
    }
  };

  const openTask = (t) => { setComments([]); setCommentText(""); setActiveKey(taskKey(t)); };

  // Clicking a notification opens the matching task (or tab)
  const openNotification = (n) => {
    const t = n.requirementId && tasks.find((x) => String(x.requirementId) === String(n.requirementId));
    if (t) { setTab("tasks"); openTask(t); }
    else setTab("overview");
  };
  const saveProfile = (updated) => {
    setUser(updated);
    try { localStorage.setItem("user", JSON.stringify(updated)); } catch { /* ignore */ }
  };
  const upcomingMilestones = milestones.filter((m) => m.status !== "completed");
  const closeTask = () => { setActiveKey(null); setComments([]); setCommentText(""); };

  const moveTask = async (task, to) => {
    setBusy(true);
    try {
      await axios.put(`${API}/developer/project/${task.projectId}/task/${task.requirementId}/status`, { taskStatus: to }, authHeader());
      await load();
      showToast(to === "ready-for-review" ? `${reqLabel(task)} sent to the client for review` : `Started work on ${reqLabel(task)}`);
    } catch (err) {
      showToast(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const sendComment = async () => {
    if (!commentText.trim() || !activeTask) return;
    try {
      const r = await axios.post(
        `${API}/developer/project/${activeTask.projectId}/task/${activeTask.requirementId}/comments`,
        { text: commentText.trim() },
        authHeader()
      );
      setComments((c) => [...c, r.data.comment]);
      setCommentText("");
    } catch (err) {
      showToast(getErrorMessage(err, "Could not post comment"));
    }
  };

  const markSeen = (id) => {
    const next = new Set(seen);
    next.add(id);
    setSeen(next);
    try { localStorage.setItem(SEEN_KEY, JSON.stringify([...next])); } catch { /* ignore */ }
  };

  const logout = () => {
    clearSession();
    navigate("/login");
  };

  const navItems = [
    { key: "overview", label: "Overview", icon: LayoutDashboard },
    { key: "tasks", label: "My Tasks", icon: KanbanSquare, count: openTasks.length },
    { key: "requirements", label: "Requirements", icon: FileText },
    { key: "changes", label: "Change Updates", icon: ArrowLeftRight, count: unseen.length },
    { key: "history", label: "History", icon: History },
    { key: "profile", label: "My Profile", icon: UserRound },
  ];
  const pageTitle = navItems.find((n) => n.key === tab).label;

  const statCards = [
    { label: "To Do", value: stats.todo, icon: ListChecks, chip: "bg-blue-50 text-blue-600 dark:bg-blue-500/10 dark:text-blue-300", go: "tasks" },
    { label: "In Progress", value: stats.inProgress, icon: Loader2, chip: "bg-cyan-50 text-cyan-600 dark:bg-cyan-500/10 dark:text-blue-400", go: "tasks" },
    { label: "Waiting for Client", value: stats.review, icon: Clock, chip: "bg-violet-50 text-violet-600 dark:bg-violet-500/10 dark:text-violet-300", go: "tasks" },
    { label: "Completed", value: stats.completed, icon: CheckCircle2, chip: "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-300", go: "requirements" },
    { label: "Unread Changes", value: unseen.length, icon: Bell, chip: "bg-rose-50 text-rose-600 dark:bg-rose-500/10 dark:text-rose-300", go: "changes" },
  ];

  const tooltipStyle = {
    borderRadius: 12, border: "1px solid " + (dark ? "#1e293b" : "#e2e8f0"), boxShadow: "0 10px 30px rgba(15,23,42,.12)",
    background: dark ? "#0f172a" : "#fff", color: dark ? "#f1f5f9" : "#0f172a", fontSize: 12,
  };
  const axisColor = dark ? "#94a3b8" : "#64748b";
  const gridColor = dark ? "#1e293b" : "#e2e8f0";

  const nextStepButton = (task, small = false) => {
    const next = NEXT_STEP[task.taskStatus];
    if (!next) return null;
    const Icon = next.icon;
    return (
      <button
        disabled={busy}
        onClick={() => moveTask(task, next.to)}
        className={small
          ? "inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:underline disabled:opacity-50 dark:text-blue-400"
          : next.to === "in-progress" ? primaryBtn : solidBtn("bg-emerald-600 hover:bg-emerald-700")}
      >
        <Icon size={small ? 13 : 15} /> {next.label}
      </button>
    );
  };

  /* ================================================================ */
  return (
    <div className={dark ? "dark" : ""}>
      <div className="flex min-h-screen bg-slate-50 text-slate-800 dark:bg-slate-950 dark:text-slate-100">
        {/* ---------------- SIDEBAR ---------------- */}
        <aside
          className={`fixed inset-y-0 left-0 z-40 flex w-64 transform flex-col bg-[#0f1f3d] text-slate-300 transition-all duration-300 lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 ${
            sidebarOpen ? "translate-x-0" : "-translate-x-full"
          } ${collapsed ? "lg:w-20" : "lg:w-64"}`}
        >
          <div className={`flex items-center gap-3 px-5 py-6 ${collapsed ? "lg:justify-center lg:px-0" : ""}`}>
            <LogoMark size={38} />
            <div className={collapsed ? "lg:hidden" : ""}>
              <p className="text-xl font-bold leading-none text-white">ReqSync</p>
              <p className="mt-1 text-[10px] font-semibold uppercase tracking-[0.2em] text-blue-300">Developer</p>
            </div>
          </div>

          <nav className="mt-1 flex-1 space-y-1 overflow-y-auto px-3">
            <p className={`px-3 pb-1 text-[10px] font-semibold uppercase tracking-widest text-slate-500 ${collapsed ? "lg:hidden" : ""}`}>Menu</p>
            {navItems.map((n) => {
              const Icon = n.icon;
              const active = tab === n.key;
              return (
                <button
                  key={n.key}
                  onClick={() => { setTab(n.key); setSidebarOpen(false); }}
                  title={n.label}
                  className={`relative flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-medium transition ${
                    active ? "bg-white/10 text-white" : "text-slate-400 hover:bg-white/5 hover:text-white"
                  } ${collapsed ? "lg:justify-center" : ""}`}
                >
                  {active && <span className="absolute left-0 top-1/2 h-6 w-1 -translate-y-1/2 rounded-r-full bg-blue-400" />}
                  <Icon size={19} className={`shrink-0 ${active ? "text-white" : ""}`} />
                  <span className={collapsed ? "lg:hidden" : ""}>{n.label}</span>
                  {n.count > 0 && (
                    <span className={`ml-auto rounded-full bg-blue-500 px-2 py-0.5 text-[10px] font-bold text-white ${collapsed ? "lg:hidden" : ""}`}>{n.count}</span>
                  )}
                </button>
              );
            })}
          </nav>

          <button
            onClick={() => setCollapsed(!collapsed)}
            className="mx-3 mb-2 hidden items-center gap-3 rounded-xl px-3 py-2 text-sm text-slate-500 hover:bg-white/5 hover:text-slate-300 lg:flex"
          >
            {collapsed ? <PanelLeftOpen size={19} /> : <><PanelLeftClose size={19} /> Collapse</>}
          </button>

          <div className="border-t border-white/10 p-4">
            <div className={`flex items-center gap-3 ${collapsed ? "lg:justify-center" : ""}`}>
              <Avatar name={devName} size="h-10 w-10" text="text-sm" />
              <div className={`min-w-0 ${collapsed ? "lg:hidden" : ""}`}>
                  <p className="truncate text-sm font-semibold text-white">{devName}</p>
                  <p className="truncate text-xs text-slate-400">Developer{user?.skills?.length ? ` · ${user.skills[0]}` : ""}</p>
                </div>
            </div>
            <button onClick={logout} className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-white/5 py-2 text-sm text-slate-300 transition hover:bg-white/10">
              <LogOut size={16} /><span className={collapsed ? "lg:hidden" : ""}>Log out</span>
            </button>
          </div>
        </aside>
        {sidebarOpen && <div className="fixed inset-0 z-30 bg-black/50 lg:hidden" onClick={() => setSidebarOpen(false)} />}

        {/* ---------------- MAIN ---------------- */}
        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-20 flex items-center justify-between gap-3 border-b border-slate-200/70 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-900 sm:px-6">
            <div className="flex min-w-0 items-center gap-3">
              <button className="rounded-xl p-2 hover:bg-slate-100 dark:hover:bg-slate-800 lg:hidden" onClick={() => setSidebarOpen(true)} aria-label="Menu">
                <Menu size={22} />
              </button>
              <div className="min-w-0">
                <p className="truncate text-xs font-medium text-slate-400">ReqSync / Developer workspace</p>
                <h1 className="truncate text-lg font-bold tracking-tight sm:text-xl">{pageTitle}</h1>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1 sm:gap-2">
              <div className="hidden sm:block">
                <button onClick={() => setTab("tasks")} className={primaryBtn}>
                  <KanbanSquare size={16} /> Open Board
                </button>
              </div>
              <button
                onClick={handleRefresh}
                disabled={refreshing}
                title="Load the latest data"
                aria-label="Refresh dashboard"
                className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-60 sm:px-3 sm:py-2 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <RefreshCw size={16} className={refreshing ? "animate-spin" : ""} />
                <span className="hidden sm:inline">{refreshing ? "Refreshing…" : "Refresh"}</span>
              </button>
              <NotificationBell rolePath="developer" onSelect={openNotification} onNew={() => { setDataVersion((v) => v + 1); load().catch(() => {}); }} refreshSignal={refreshSignal} />
              <ThemeToggle dark={dark} onChange={setTheme} />
            </div>
          </header>

          <main className="flex-1 p-4 sm:p-6">
            {loadError ? (
              <section className={`${card} p-6`}>
                <EmptyState
                  title="Could not load your dashboard"
                  subtitle={loadError}
                  action={<button onClick={() => window.location.reload()} className={`${primaryBtn} mt-4`}>Try again</button>}
                />
              </section>
            ) : (
            <AnimatePresence mode="wait">
              <motion.div key={tab} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.25 }} className="space-y-6">

                {/* ================= OVERVIEW ================= */}
                {tab === "overview" && (
                  <>
                    <motion.section
                      variants={fadeUp} initial="hidden" animate="show"
                      className={`${card} p-5 sm:p-6`}
                    >
                      <div className="relative flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
                        <div>
                          <h2 className="text-xl font-bold sm:text-2xl">Welcome back, {devName.split(" ")[0]}</h2>
                          <p className="mt-2 max-w-xl text-sm text-slate-500 dark:text-slate-400">
                            You have <b>{openTasks.length}</b> open task{openTasks.length === 1 ? "" : "s"}, <b>{stats.review}</b> waiting for client review
                            and <b>{unseen.length}</b> unread requirement change{unseen.length === 1 ? "" : "s"}.
                          </p>
                          <div className="mt-5 flex flex-wrap gap-3">
                            <button onClick={() => setTab("tasks")} className={primaryBtn}>
                              <KanbanSquare size={16} /> Open my board
                            </button>
                          </div>
                        </div>
                        <div className="flex items-center gap-4 rounded-lg bg-slate-50 p-4 dark:bg-slate-800">
                          <div className="flex h-24 w-24 items-center justify-center rounded-full" style={{ background: `conic-gradient(#2563eb ${stats.overall * 3.6}deg, rgba(148,163,184,.3) 0deg)` }}>
                            <div className="flex h-[76px] w-[76px] flex-col items-center justify-center rounded-full bg-slate-50 dark:bg-slate-800">
                              <span className="text-xl font-bold">{stats.overall}%</span>
                            </div>
                          </div>
                          <div>
                            <p className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">My completion</p>
                            <p className="text-sm font-semibold">{stats.completed} of {stats.total} tasks done</p>
                            <p className="text-xs text-slate-500 dark:text-slate-400">{projects.length} project{projects.length === 1 ? "" : "s"}</p>
                          </div>
                        </div>
                      </div>
                    </motion.section>

                    <div className="grid grid-cols-2 gap-4 lg:grid-cols-3 xl:grid-cols-5">
                      {loading
                        ? Array.from({ length: 5 }).map((_, i) => <div key={i} className="h-28 animate-pulse rounded-xl bg-slate-200 dark:bg-slate-800" />)
                        : statCards.map((s, i) => {
                            const Icon = s.icon;
                            return (
                              <motion.button key={s.label} onClick={() => setTab(s.go)} custom={i} variants={fadeUp} initial="hidden" animate="show" className={`${card} p-4 text-left`}>
                                <div className={`mb-3 flex h-10 w-10 items-center justify-center rounded-xl ${s.chip}`}><Icon size={20} /></div>
                                <p className="text-3xl font-bold tracking-tight"><CountUp value={s.value} /></p>
                                <p className="mt-0.5 text-xs font-medium text-slate-500 dark:text-slate-400">{s.label}</p>
                              </motion.button>
                            );
                          })}
                    </div>

                    <div className="grid gap-6 lg:grid-cols-2">
                      <motion.section custom={1} variants={fadeUp} initial="hidden" animate="show" className={`${card} p-5`}>
                        <SectionTitle title="My Tasks by Status" />
                        {statusChart.length === 0 ? (
                          <p className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">No tasks assigned yet.</p>
                        ) : (
                          <>
                            <div className="h-44">
                              <ResponsiveContainer width="100%" height="100%">
                                <PieChart>
                                  <Pie data={statusChart} dataKey="value" nameKey="name" innerRadius={48} outerRadius={72} paddingAngle={3} stroke="none">
                                    {statusChart.map((d) => <Cell key={d.name} fill={d.color} />)}
                                  </Pie>
                                  <Tooltip contentStyle={tooltipStyle} />
                                </PieChart>
                              </ResponsiveContainer>
                            </div>
                            <div className="mt-2 flex flex-wrap justify-center gap-x-3 gap-y-1">
                              {statusChart.map((d) => (
                                <span key={d.name} className="flex items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-300">
                                  <span className="h-2 w-2 rounded-full" style={{ background: d.color }} />{d.name} ({d.value})
                                </span>
                              ))}
                            </div>
                          </>
                        )}
                      </motion.section>

                      <motion.section custom={2} variants={fadeUp} initial="hidden" animate="show" className={`${card} p-5`}>
                        <SectionTitle title="My Tasks by Priority" />
                        <div className="h-48">
                          <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={priorityChart}>
                              <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                              <XAxis dataKey="name" stroke={axisColor} fontSize={12} tickLine={false} axisLine={false} />
                              <YAxis allowDecimals={false} stroke={axisColor} fontSize={12} tickLine={false} axisLine={false} />
                              <Tooltip contentStyle={tooltipStyle} cursor={{ fill: "transparent" }} />
                              <Bar dataKey="count" radius={[8, 8, 0, 0]} maxBarSize={48}>
                                <Cell fill="#f43f5e" /><Cell fill="#f59e0b" /><Cell fill="#94a3b8" />
                              </Bar>
                            </BarChart>
                          </ResponsiveContainer>
                        </div>
                      </motion.section>
                    </div>

                    <div className="grid gap-6 lg:grid-cols-2">
                      <motion.section custom={3} variants={fadeUp} initial="hidden" animate="show" className={`${card} p-5`}>
                        <SectionTitle
                          title="My Next Tasks"
                          right={<button className="flex items-center text-sm font-medium text-blue-600 hover:underline dark:text-blue-400" onClick={() => setTab("tasks")}>Open board <ChevronRight size={16} /></button>}
                        />
                        {openTasks.length === 0 ? (
                          <p className="text-sm text-slate-500 dark:text-slate-400">No open tasks. Nice work.</p>
                        ) : (
                          <ul className="space-y-3">
                            {openTasks.map((t) => (
                              <li key={taskKey(t)} className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 p-3 dark:border-slate-800">
                                <div className="min-w-0">
                                  <p className="truncate text-sm font-semibold"><span className="text-blue-600 dark:text-blue-400">{reqLabel(t)}</span> · {t.title}</p>
                                  <p className="text-xs text-slate-400">
                                    {t.projectName} · {TASK_LABEL[t.taskStatus]}
                                    {t.reworkReason && t.taskStatus === "in-progress" && <span className="text-amber-500"> · rework requested</span>}
                                  </p>
                                </div>
                                <div className="flex shrink-0 items-center gap-2">
                                  <PriorityBadge priority={t.priority} />
                                  <button onClick={() => openTask(t)} className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700">Open</button>
                                </div>
                              </li>
                            ))}
                          </ul>
                        )}
                      </motion.section>

                      <div className="space-y-6">
                        <motion.section custom={4} variants={fadeUp} initial="hidden" animate="show" className={`${card} p-5`}>
                          <SectionTitle title="Requirement Changes" right={<button className="flex items-center text-sm font-medium text-blue-600 hover:underline dark:text-blue-400" onClick={() => setTab("changes")}>View all <ChevronRight size={16} /></button>} />
                          {unseen.length === 0 ? (
                            <p className="text-sm text-slate-500 dark:text-slate-400">No unread changes. You're up to date.</p>
                          ) : (
                            <div className="space-y-3">
                              {unseen.slice(0, 3).map((c) => (
                                <div key={c._id} className="rounded-xl border border-orange-200 bg-orange-50 p-3 text-sm text-orange-800 dark:border-orange-500/30 dark:bg-orange-500/10 dark:text-orange-200">{c.change}</div>
                              ))}
                            </div>
                          )}
                        </motion.section>

                        <motion.section custom={5} variants={fadeUp} initial="hidden" animate="show" className={`${card} p-5`}>
                          <SectionTitle title="Recent Activity" />
                          {history.length === 0 ? (
                            <p className="text-sm text-slate-500 dark:text-slate-400">No activity yet.</p>
                          ) : (
                            <ul className="space-y-3">
                              {history.slice(0, 5).map((h) => (
                                <li key={h._id} className="flex gap-3 text-sm">
                                  <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-blue-600" />
                                  <div>
                                    <p>{h.activity}</p>
                                    <p className="text-xs text-slate-400">{formatDateTime(h.date)}</p>
                                  </div>
                                </li>
                              ))}
                            </ul>
                          )}
                        </motion.section>
                      </div>
                    </div>

                    {upcomingMilestones.length > 0 && (
                      <motion.section custom={6} variants={fadeUp} initial="hidden" animate="show" className={`${card} p-5`}>
                        <SectionTitle title="Upcoming Milestones" subtitle="From the project plans of the projects you work on" />
                        <MilestoneTimeline milestones={upcomingMilestones.slice(0, 4)} showProject compact />
                      </motion.section>
                    )}
                  </>
                )}

                {/* ================= TASK BOARD ================= */}
                {tab === "tasks" && (
                  <section className="space-y-4">
                    <div className={`${card} flex flex-col gap-2 p-4 sm:flex-row sm:items-center`}>
                      <div className="relative flex-1">
                        <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                        <input className={`${inputCls} pl-9`} placeholder="Search my tasks…" value={search} onChange={(e) => setSearch(e.target.value)} />
                      </div>
                      {projectSelect("sm:w-56")}
                    </div>
                    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                      {TASK_COLUMNS.map((col) => {
                        const items = tasks.filter((t) => t.taskStatus === col.key &&
                          (projectFilter === "All" || t.projectName === projectFilter) &&
                          `${reqLabel(t)} ${t.title}`.toLowerCase().includes(search.toLowerCase()));
                        return (
                          <div key={col.key} className="rounded-xl bg-slate-100/80 p-3 dark:bg-slate-900/60">
                            <div className="mb-3 flex items-center gap-2 px-1">
                              <span className={`h-2.5 w-2.5 rounded-full ${col.dot}`} />
                              <h4 className="text-sm font-bold">{col.label}</h4>
                              <span className="ml-auto text-xs text-slate-500">{items.length}</span>
                            </div>
                            <div className="space-y-3">
                              {items.map((t) => (
                                <motion.div key={taskKey(t)} layout className={`${card} p-3`}>
                                  <div className="mb-1 flex items-center justify-between">
                                    <span className="text-xs font-bold text-blue-600 dark:text-blue-400">{reqLabel(t)}</span>
                                    <PriorityBadge priority={t.priority} />
                                  </div>
                                  <button onClick={() => openTask(t)} className="text-left text-sm font-semibold hover:text-blue-600 dark:hover:text-blue-400">{t.title}</button>
                                  <p className="mt-0.5 text-xs text-slate-400">{t.projectName}</p>
                                  {t.reworkReason && t.taskStatus === "in-progress" && (
                                    <span className="mt-2 inline-block rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-700 dark:bg-amber-500/10 dark:text-amber-300">Rework requested</span>
                                  )}
                                  {NEXT_STEP[t.taskStatus] && <div className="mt-2 text-right">{nextStepButton(t, true)}</div>}
                                </motion.div>
                              ))}
                              {items.length === 0 && <p className="py-4 text-center text-xs text-slate-400">No tasks</p>}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </section>
                )}

                {/* ================= REQUIREMENTS ================= */}
                {tab === "requirements" && (
                  <section className={`${card} p-4 sm:p-5`}>
                    <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                      <SectionTitle
                        title="My Requirements"
                        subtitle={projectFilter === "All" ? `${tasks.length} requirements assigned to you` : `${tasks.filter(inProject).length} of ${tasks.length} requirements · ${projectFilter}`}
                      />
                      <div className="flex flex-col gap-2 sm:flex-row">
                        {projectSelect("sm:w-48")}
                        <div className="relative">
                          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                          <input className={`${inputCls} pl-9`} placeholder="Search by ID or title…" value={search} onChange={(e) => setSearch(e.target.value)} />
                        </div>
                        <select className={inputCls} value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                          {["All", "Approved", "In Progress", "Ready for Review", "Completed"].map((s) => <option key={s}>{s}</option>)}
                        </select>
                      </div>
                    </div>
                    {loading ? (
                      <div className="space-y-2">{Array.from({ length: 4 }).map((_, i) => <div key={i} className="h-12 animate-pulse rounded-xl bg-slate-200 dark:bg-slate-800" />)}</div>
                    ) : filtered.length === 0 ? (
                      <EmptyState title="No requirements found" subtitle="Requirements appear here once your project manager assigns them to you." />
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full min-w-[780px] text-left text-sm">
                          <thead>
                            <tr className="border-b border-slate-100 text-[11px] uppercase tracking-wider text-slate-400 dark:border-slate-800">
                              <th className="px-3 py-3 font-semibold">ID</th><th className="px-3 py-3 font-semibold">Title</th><th className="px-3 py-3 font-semibold">Project</th><th className="px-3 py-3 font-semibold">Category</th>
                              <th className="px-3 py-3 font-semibold">Priority</th><th className="px-3 py-3 font-semibold">Status</th><th className="px-3 py-3 font-semibold">Actions</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                            {filtered.map((t, i) => (
                              <motion.tr key={taskKey(t)} custom={i} variants={fadeUp} initial="hidden" animate="show" className="transition hover:bg-blue-50/50 dark:hover:bg-slate-800/50">
                                <td className="px-3 py-3.5 font-bold text-blue-600 dark:text-blue-400">{reqLabel(t)}</td>
                                <td className="px-3 py-3.5 font-medium">{t.title}</td>
                                <td className="px-3 py-3.5 text-slate-500 dark:text-slate-400">{t.projectName}</td>
                                <td className="px-3 py-3.5 text-slate-500 dark:text-slate-400">{t.category || "General"}</td>
                                <td className="px-3 py-3.5"><PriorityBadge priority={t.priority} /></td>
                                <td className="px-3 py-3.5"><StatusBadge status={t.displayStatus} /></td>
                                <td className="px-3 py-3.5"><button className="font-semibold text-blue-600 hover:underline dark:text-blue-400" onClick={() => openTask(t)}>View</button></td>
                              </motion.tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </section>
                )}

                {/* ================= CHANGE UPDATES ================= */}
                {tab === "changes" && (
                  <section className={`${card} p-4 sm:p-5`}>
                    <SectionTitle
                      title="Change Updates"
                      subtitle="Changes the project manager approved on requirements assigned to you."
                      right={projectSelect("sm:w-56")}
                    />
                    {filteredChanges.length === 0 ? (
                      <EmptyState
                        title="No changes"
                        subtitle={projectFilter === "All" ? "No approved changes on your requirements yet." : `No approved changes in ${projectFilter}.`}
                      />
                    ) : (
                      <ul className="space-y-3">
                        {filteredChanges.map((c, i) => (
                          <motion.li key={c._id} custom={i} variants={fadeUp} initial="hidden" animate="show" className="rounded-xl border border-slate-200 p-4 dark:border-slate-800">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <p className="font-semibold">Requirement changed</p>
                              {seen.has(c._id)
                                ? <span className="text-xs text-slate-400">Read</span>
                                : <span className="rounded-full bg-orange-50 px-2.5 py-1 text-xs font-semibold text-orange-700 ring-1 ring-inset ring-orange-200 dark:bg-orange-500/10 dark:text-orange-300 dark:ring-orange-500/20">New</span>}
                            </div>
                            <p className="mt-2 text-sm">{c.change}</p>
                            <div className="mt-3 flex items-center justify-between">
                              <span className="text-xs text-slate-400">{c.projectName ? `${c.projectName} · ` : ""}{c.changedBy} · {formatDateTime(c.date)}</span>
                              {!seen.has(c._id) && <button onClick={() => markSeen(c._id)} className={primaryBtn}>Mark as read</button>}
                            </div>
                          </motion.li>
                        ))}
                      </ul>
                    )}
                  </section>
                )}

                {/* ================= HISTORY ================= */}
                {tab === "history" && (
                  <section className={`${card} p-4 sm:p-5`}>
                    <SectionTitle
                      title="My History"
                      subtitle="Read-only audit trail. Records cannot be edited."
                      right={
                        <div className="flex flex-col gap-2 sm:flex-row">
                          {projectSelect("sm:w-48")}
                          <div className="relative">
                            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                            <input className={`${inputCls} pl-9`} placeholder="Search history…" value={historyQuery} onChange={(e) => setHistoryQuery(e.target.value)} />
                          </div>
                        </div>
                      }
                    />
                    {filteredHistory.length === 0 ? (
                      <EmptyState
                        title="No history"
                        subtitle={history.length === 0 ? "Your work will appear here." : "Nothing matches this project or search."}
                      />
                    ) : (
                      <ol className="relative ml-2 border-l-2 border-blue-100 dark:border-slate-700">
                        {filteredHistory.map((h) => (
                          <li key={h._id} className="mb-5 ml-5">
                            <span className="absolute -left-[7px] mt-1.5 h-3 w-3 rounded-full border-2 border-white bg-blue-600 dark:border-slate-900" />
                            <p className="text-sm">{h.activity}</p>
                            <p className="text-xs text-slate-400">{h.projectName ? `${h.projectName} · ` : ""}{formatDateTime(h.date)}</p>
                          </li>
                        ))}
                      </ol>
                    )}
                  </section>
                )}

                {/* ================= PROFILE ================= */}
                {tab === "profile" && (
                  <section className={`${card} p-5`}>
                    <div className="flex flex-col items-center gap-4 text-center sm:flex-row sm:text-left">
                      <Avatar name={devName} size="h-20 w-20" text="text-2xl" />
                      <div>
                        <h2 className="text-lg font-bold">{devName}</h2>
                        <p className="text-sm text-slate-500 dark:text-slate-400">Developer</p>
                      </div>
                    </div>
                    <dl className="mt-6 grid gap-4 text-sm sm:grid-cols-2">
                      <div><dt className="text-xs text-slate-400">Email</dt><dd className="font-medium">{user?.email || "—"}</dd></div>
                      <div><dt className="text-xs text-slate-400">Phone</dt><dd className="font-medium">{user?.phoneNumber || "—"}</dd></div>
                      <div><dt className="text-xs text-slate-400">Skills</dt><dd className="font-medium">{user?.skills?.join(", ") || "—"}</dd></div>
                      <div><dt className="text-xs text-slate-400">Tasks completed</dt><dd className="font-medium">{stats.completed} of {stats.total}</dd></div>
                    </dl>
                  </section>
                )}
                {tab === "profile" && user && (
                  <EditProfileCard
                    initial={user}
                    endpoint="developer/profile"
                    responseKey="developer"
                    onSaved={saveProfile}
                    fields={[
                      { name: "name", label: "Full name", required: true },
                      { name: "phoneNumber", label: "Phone number", required: true },
                      { name: "skills", label: "Skills (comma separated)", required: true, list: true, placeholder: "React, Node.js" },
                    ]}
                  />
                )}
                {tab === "profile" && <ChangePasswordCard endpoint="developer/change-password" />}
                {tab === "profile" && <AppearanceCard dark={dark} onChange={setTheme} />}
              </motion.div>
            </AnimatePresence>
            )}
          </main>
        </div>

        {/* ---------------- TASK MODAL ---------------- */}
        <AnimatePresence>
          {activeTask && (
            <Modal title={`${reqLabel(activeTask)} · Details`} onClose={closeTask}>
              <h4 className="text-base font-bold">{activeTask.title}</h4>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <StatusBadge status={activeTask.displayStatus} />
                <PriorityBadge priority={activeTask.priority} />
                <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">{activeTask.category || "General"}</span>
                <span className="text-xs text-slate-400">{activeTask.projectName}</span>
              </div>

              {activeTask.reworkReason && activeTask.taskStatus === "in-progress" && (
                <InfoBox tone="amber"><b>The client asked for changes:</b> {activeTask.reworkReason}</InfoBox>
              )}

              <p className="mt-3 whitespace-pre-line text-sm text-slate-600 dark:text-slate-300">{activeTask.description}</p>
              {activeTask.pmRemarks && <InfoBox><b>Manager note:</b> {activeTask.pmRemarks}</InfoBox>}

              <div className="mt-4 rounded-xl border border-slate-200 p-4 dark:border-slate-800">
                <p className="mb-2 text-sm font-semibold">Update status</p>
                {NEXT_STEP[activeTask.taskStatus] ? (
                  nextStepButton(activeTask)
                ) : (
                  <p className="text-sm text-slate-500 dark:text-slate-400">
                    {activeTask.taskStatus === "ready-for-review" ? "Waiting for the client to accept this work or ask for changes." : "This task is completed."}
                  </p>
                )}
              </div>

              <h5 className="mb-2 mt-5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm font-bold"><MessageSquare size={15} /> Comments <span className="text-xs font-normal text-slate-500 dark:text-slate-400">(chat for everyone: client, PM and you)</span></h5>
              {comments.length === 0 ? (
                <p className="text-sm text-slate-500 dark:text-slate-400">No comments yet.</p>
              ) : (
                <ul className="max-h-48 space-y-2 overflow-y-auto">
                  {comments.map((c) => (
                    <li key={c._id} className="rounded-xl bg-slate-50 p-2.5 text-sm dark:bg-slate-800">
                      <p>{c.text}</p>
                      <p className="mt-0.5 text-xs text-slate-400">{c.authorName} · {ROLE_NAME[c.authorRole]} · {formatDateTime(c.createdAt)}</p>
                    </li>
                  ))}
                </ul>
              )}
              <div className="mt-2 flex gap-2">
                <input className={inputCls} placeholder="Write a progress note or question…" value={commentText} onChange={(e) => setCommentText(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") sendComment(); }} />
                <button onClick={sendComment} disabled={!commentText.trim()} className={primaryBtn} aria-label="Post comment"><Send size={15} /></button>
              </div>
            </Modal>
          )}
        </AnimatePresence>

        {/* ---------------- TOAST ---------------- */}
        <AnimatePresence>
          {toast && (
            <motion.div
              initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 30 }}
              className="fixed bottom-6 left-1/2 z-[60] flex -translate-x-1/2 items-center gap-2 rounded-xl bg-[#0b1b3a] px-5 py-3 text-sm font-medium text-white"
            >
              <CheckCircle2 size={18} className="text-emerald-400" /> {toast}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}