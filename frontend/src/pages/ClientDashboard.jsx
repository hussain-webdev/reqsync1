import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { LogoMark, LogoFull } from "../components/Logo.jsx";
import NotificationBell from "../components/NotificationBell.jsx";
import ThemeToggle, { AppearanceCard } from "../components/ThemeToggle.jsx";
import { EditProfileCard, ChangePasswordCard } from "../components/AccountSettings.jsx";
import MilestoneTimeline from "../components/MilestoneTimeline.jsx";
import { motion, AnimatePresence, animate } from "framer-motion";
import {
  LayoutDashboard, FileText, ArrowLeftRight, History, Plus, Search, X, Sun, Moon,
  LogOut, Menu, CheckCircle2, Clock, Loader2, ListChecks, GitPullRequest, AlertCircle,
  Inbox, ChevronRight, PanelLeftClose, PanelLeftOpen, UserRound, MessageSquare, Send, ThumbsUp, RotateCcw, Flag, RefreshCw,
} from "lucide-react";
import {
  ResponsiveContainer, PieChart, Pie, Cell, Tooltip, XAxis, YAxis,
  CartesianGrid, BarChart, Bar,
} from "recharts";
import axios from "axios"

// Backend address comes from the .env file (VITE_BACKEND_URL=http://localhost:4000)
const API = `${(import.meta.env.VITE_BACKEND_URL || "").replace(/\/$/, "")}/api`
// Every protected request sends the login token saved by the login page
const authHeader = () => ({ headers: { Authorization: `Bearer ${localStorage.getItem("token")}` } })

const getErrorMessage = (err, fallback = "Something went wrong") => {
  if (!err?.response) return "Cannot reach the server. Is the backend running?"
  return err.response.data?.message || fallback
}
const clearSession = () => ["token", "role", "user"].forEach((k) => localStorage.removeItem(k))
const formatDateTime = (value) =>
  value ? new Date(value).toLocaleString("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : ""

/* ================================================================== */
/*  HELPERS                                                            */
/* ================================================================== */
const CANONICAL_STATUSES = ["Pending", "Clarification Needed", "Approved", "In Progress", "Ready for Review", "Completed", "Rejected"];

// Backend may store statuses in different casing; normalise for display and logic
const canon = (s = "") => {
  const l = String(s).toLowerCase();
  if (l === "clarification") return "Clarification Needed";
  return CANONICAL_STATUSES.find((c) => c.toLowerCase() === l) || s;
};

const reqLabel = (r) => r.reqId || r.id || r._id;

const assignedLabel = (a) => {
  if (!a) return null;
  if (typeof a === "object") return a.name || "Assigned";
  if (/^[a-f\d]{24}$/i.test(a)) return "Assigned";
  return a;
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
const ghostBtn = "rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800";

const initials = (name = "") =>
  name.split(" ").filter((w) => w && !w.endsWith(".")).map((w) => w[0]).join("").slice(0, 2).toUpperCase();

const StatusBadge = ({ status }) => {
  const label = canon(status);
  const s = statusStyles[label] || statusStyles.Fallback;
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${s.badge}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${s.dot}`} />
      {label}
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

const emptyReqForm = { title: "", description: "", category: "General", priority: "Medium" };
const CATEGORIES = ["General", "UI/UX", "Feature", "Bug Fix", "Performance", "Security", "Content", "Integration"];
const emptyChForm = { title: "", description: "", reason: "", newTitle: "" };

/* ================================================================== */
/*  MAIN COMPONENT                                                     */
/* ================================================================== */
export default function ClientDashboard() {
  const navigate = useNavigate();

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
  const [client, setClient] = useState(null);
  const [projectId, setProjectId] = useState(null);
  const [requirements, setRequirements] = useState([]);
  const [changes, setChanges] = useState([]);
  const [progress, setProgress] = useState(null);
  const [milestones, setMilestones] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  // UI state
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");
  const [showReqModal, setShowReqModal] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [reqForm, setReqForm] = useState(emptyReqForm);
  const [changeTarget, setChangeTarget] = useState(null);
  const [chForm, setChForm] = useState(emptyChForm);
  const [selectedId, setSelectedId] = useState(null);
  const [reply, setReply] = useState("");
  const [reworkReason, setReworkReason] = useState("");
  const [comments, setComments] = useState([]);
  const [commentText, setCommentText] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [toast, setToast] = useState("");
  const [dataVersion, setDataVersion] = useState(0); // goes up on Refresh / new notification, so open comments reload

  const selected = requirements.find((r) => r._id === selectedId) || null;

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(""), 2500);
  };

  /* ---------- data loading ---------- */
  const loadProjectData = useCallback(async (pid) => {
    const [reqs, crs, prog, plan] = await Promise.all([
      axios.get(`${API}/client/${pid}/requirements`, authHeader()).then((r) => r.data),
      axios.get(`${API}/client/${pid}/change-requests`, authHeader()).then((r) => r.data),
      axios.get(`${API}/client/${pid}/progress`, authHeader()).then((r) => r.data),
      axios.get(`${API}/client/${pid}/milestones`, authHeader()).then((r) => r.data),
    ]);
    setRequirements(Array.isArray(reqs) ? reqs : []);
    setChanges(Array.isArray(crs) ? crs : []);
    setProgress(prog);
    setMilestones(plan.milestones || []);
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const c = await axios.get(`${API}/client/profile`, authHeader()).then((r) => r.data);
        if (cancelled) return;
        setClient(c);
        const pid = c.project?._id || c.project;
        if (!pid) return; // no project yet: profile still works, project tabs show a waiting message
        setProjectId(pid);
        await loadProjectData(pid);
      } catch (err) {
        if (!cancelled) setLoadError(getErrorMessage(err, "Failed to load dashboard"));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [navigate, loadProjectData]);

  const refresh = () => loadProjectData(projectId);

  // Refresh button: profile (name, company, project details) + every section's data
  const reloadAll = async () => {
    const c = await axios.get(`${API}/client/profile`, authHeader()).then((r) => r.data);
    setClient(c);
    const pid = c.project?._id || c.project;
    if (!pid || String(pid) !== String(projectId)) { window.location.reload(); return; } // project linked/unlinked meanwhile
    await loadProjectData(pid);
    setDataVersion((v) => v + 1);
  };

  /* ---------- Refresh button: fetch fresh data + notifications now ---------- */
  const [refreshing, setRefreshing] = useState(false);
  const [refreshSignal, setRefreshSignal] = useState(0);
  const handleRefresh = async () => {
    if (refreshing) return;
    if (!projectId) { window.location.reload(); return; } // no project yet: reload everything
    setRefreshing(true);
    setRefreshSignal((n) => n + 1); // tells the bell to reload too
    try {
      await reloadAll();
      showToast("Dashboard updated");
    } catch (err) {
      showToast(getErrorMessage(err, "Could not refresh. Please try again."));
    } finally {
      setRefreshing(false);
    }
  };

  // New notifications: reload the data (or the whole page if a project was just linked)
  const onNewNotifications = () => {
    setDataVersion((v) => v + 1);
    if (projectId) refresh().catch(() => {});
    else window.location.reload();
  };

  // Clicking a notification opens the matching tab (and the requirement, if any)
  const openNotification = (n) => {
    if (!projectId) return;
    if (n.kind === "change-request") setTab("changes");
    else if (n.kind === "milestone") setTab("plan");
    else if (n.requirementId) {
      setTab("requirements");
      if (requirements.some((x) => x._id === n.requirementId)) setSelectedId(n.requirementId);
    } else setTab("overview");
  };

  const saveProfile = (updated) => {
    setClient(updated);
    try {
      const stored = JSON.parse(localStorage.getItem("user") || "{}");
      localStorage.setItem("user", JSON.stringify({ ...stored, name: updated.name, company: updated.company }));
    } catch { /* ignore */ }
  };

  useEffect(() => {
    if (!selectedId || !projectId) return;
    let cancelled = false;
    axios.get(`${API}/client/${projectId}/requirements/${selectedId}/comments`, authHeader()).then((r) => r.data)
      .then((r) => { if (!cancelled) setComments(r.comments || []); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [selectedId, projectId, dataVersion]);

  /* ---------- derived ---------- */
  const stats = useMemo(() => {
    const p = progress || {};
    return {
      total: p.total ?? requirements.length,
      pending: p.pending ?? 0,
      active: p.active ?? 0,
      completed: p.completed ?? 0,
      overall: p.overallProgress ?? 0,
      pendingChanges: p.pendingChanges ?? 0,
    };
  }, [progress, requirements]);

  const statusChart = useMemo(
    () => CANONICAL_STATUSES
      .map((s) => ({ name: s, value: requirements.filter((r) => canon(r.status) === s).length, color: statusStyles[s].color }))
      .filter((d) => d.value > 0),
    [requirements]
  );
  const priorityChart = useMemo(
    () => ["High", "Medium", "Low"].map((p) => ({ name: p, count: requirements.filter((r) => r.priority === p).length })),
    [requirements]
  );

  const filtered = requirements.filter((r) => {
    const q = search.toLowerCase();
    return (
      (statusFilter === "All" || canon(r.status) === statusFilter) &&
      ((r.title || "").toLowerCase().includes(q) || String(reqLabel(r)).toLowerCase().includes(q))
    );
  });

  const allHistory = useMemo(
    () => requirements
      .flatMap((r) => (r.history || []).map((h) => ({ ...h, id: reqLabel(r), title: r.title })))
      .sort((a, b) => String(b.at || b.date).localeCompare(String(a.at || a.date))),
    [requirements]
  );

  const clarificationList = requirements.filter((r) => ["Clarification Needed", "Ready for Review"].includes(canon(r.status)));
  // A change can be requested on any approved requirement (not pending, not rejected)
  const canRequestChange = (r) => !["Pending", "Clarification Needed", "Rejected"].includes(canon(r.status));
  const clientName = client?.name || "Client";
  const projectName = progress?.project?.name || client?.project?.name || "Your project";

  /* ---------- actions ---------- */
  const openNewRequirement = () => {
    setEditingId(null);
    setReqForm(emptyReqForm);
    setShowReqModal(true);
  };

  const openEditRequirement = (r) => {
    setEditingId(r._id);
    setReqForm({ title: r.title, description: r.description, category: r.category || "General", priority: r.priority || "Medium" });
    setSelectedId(null);
    setShowReqModal(true);
  };

  const closeReqModal = () => {
    setShowReqModal(false);
    setEditingId(null);
    setReqForm(emptyReqForm);
  };

  const submitRequirement = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      if (editingId) {
        await axios.put(`${API}/client/${projectId}/requirements/${editingId}`, reqForm, authHeader()).then((r) => r.data);
        showToast("Requirement updated");
      } else {
        await axios.post(`${API}/client/${projectId}/requirements`, reqForm, authHeader()).then((r) => r.data);
        showToast("Requirement submitted successfully");
      }
      await refresh();
      closeReqModal();
      setTab("requirements");
    } catch (err) {
      showToast(getErrorMessage(err, "Could not save requirement"));
    } finally {
      setSubmitting(false);
    }
  };

  const submitChange = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await axios.post(`${API}/client/${projectId}/change-requests`, {
        requirementId: changeTarget._id,
        title: chForm.title,
        description: chForm.description,
        reason: chForm.reason,
        ...(chForm.newTitle.trim() ? { newTitle: chForm.newTitle.trim() } : {}),
      }, authHeader());
      await refresh();
      setChForm(emptyChForm);
      setChangeTarget(null);
      setTab("changes");
      showToast("Change request sent to manager");
    } catch (err) {
      showToast(getErrorMessage(err, "Could not send change request"));
    } finally {
      setSubmitting(false);
    }
  };

  const sendClarification = async () => {
    if (!reply.trim()) return;
    setSubmitting(true);
    try {
      await axios.post(`${API}/client/${projectId}/requirements/${selected._id}/clarify`, { reply: reply.trim() }, authHeader()).then((r) => r.data);
      await refresh();
      setSelectedId(null);
      setReply("");
      showToast("Clarification sent to manager");
    } catch (err) {
      showToast(getErrorMessage(err, "Could not send reply"));
    } finally {
      setSubmitting(false);
    }
  };

  const closeDetails = () => {
    setSelectedId(null);
    setReply("");
    setReworkReason("");
    setCommentText("");
    setComments([]);
  };

  const acceptWork = async () => {
    setSubmitting(true);
    try {
      await axios.post(`${API}/client/${projectId}/requirements/${selected._id}/accept`, {}, authHeader()).then((r) => r.data);
      await refresh();
      closeDetails();
      showToast("Work accepted. Requirement completed");
    } catch (err) {
      showToast(getErrorMessage(err, "Could not accept the work"));
    } finally {
      setSubmitting(false);
    }
  };

  const sendRework = async () => {
    if (!reworkReason.trim()) return;
    setSubmitting(true);
    try {
      await axios.post(`${API}/client/${projectId}/requirements/${selected._id}/rework`, { reason: reworkReason.trim() }, authHeader()).then((r) => r.data);
      await refresh();
      closeDetails();
      showToast("Rework requested");
    } catch (err) {
      showToast(getErrorMessage(err, "Could not request rework"));
    } finally {
      setSubmitting(false);
    }
  };

  const sendComment = async () => {
    if (!commentText.trim()) return;
    try {
      const r = await axios.post(`${API}/client/${projectId}/requirements/${selected._id}/comments`, { text: commentText.trim() }, authHeader()).then((r) => r.data);
      setComments((c) => [...c, r.comment]);
      setCommentText("");
    } catch (err) {
      showToast(getErrorMessage(err, "Could not post comment"));
    }
  };

  const logout = () => {
    clearSession();
    navigate("/login");
  };

  const navItems = [
    { key: "overview", label: "Overview", icon: LayoutDashboard },
    { key: "requirements", label: "My Requirements", icon: FileText },
    { key: "changes", label: "Change Requests", icon: ArrowLeftRight },
    { key: "plan", label: "Project Plan", icon: Flag },
    { key: "history", label: "History", icon: History },
    { key: "profile", label: "My Profile", icon: UserRound },
  ];
  const pageTitle = navItems.find((n) => n.key === tab).label;

  const statCards = [
    { label: "Total Requirements", value: stats.total, icon: ListChecks, chip: "bg-blue-50 text-blue-600 dark:bg-blue-500/10 dark:text-blue-300" },
    { label: "Awaiting Review", value: stats.pending, icon: Clock, chip: "bg-amber-50 text-amber-600 dark:bg-amber-500/10 dark:text-amber-300" },
    { label: "In Development", value: stats.active, icon: Loader2, chip: "bg-cyan-50 text-cyan-600 dark:bg-cyan-500/10 dark:text-blue-400" },
    { label: "Completed", value: stats.completed, icon: CheckCircle2, chip: "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-300" },
    { label: "Pending Changes", value: stats.pendingChanges, icon: GitPullRequest, chip: "bg-rose-50 text-rose-600 dark:bg-rose-500/10 dark:text-rose-300" },
  ];

  const tooltipStyle = {
    borderRadius: 12, border: "1px solid " + (dark ? "#1e293b" : "#e2e8f0"), boxShadow: "0 10px 30px rgba(15,23,42,.12)",
    background: dark ? "#0f172a" : "#fff", color: dark ? "#f1f5f9" : "#0f172a", fontSize: 12,
  };
  const axisColor = dark ? "#94a3b8" : "#64748b";
  const gridColor = dark ? "#1e293b" : "#e2e8f0";

  /* ================================================================ */
  return (
    <div className={dark ? "dark" : ""}>
      <div
        className="flex min-h-screen bg-slate-50 text-slate-800 dark:bg-slate-950 dark:text-slate-100"
      >
        {/* ---------------- SIDEBAR ---------------- */}
        <aside
          className={`fixed inset-y-0 left-0 z-40 flex w-64 transform flex-col bg-[#0f1f3d] text-slate-300 transition-all duration-300 lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 ${
            sidebarOpen ? "translate-x-0" : "-translate-x-full"
          } ${collapsed ? "lg:w-20" : "lg:w-64"}`}
        >
          <div className={`flex items-center px-5 py-6 ${collapsed ? "lg:justify-center lg:px-0" : ""}`}>
            {collapsed ? (
              <>
                <LogoMark size={34} className="hidden lg:block" />
                <LogoFull height={52} className="lg:hidden" />
              </>
            ) : (
              <LogoFull height={52} />
            )}
          </div>

          <nav className="mt-1 flex-1 space-y-1 px-3">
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
              <Avatar name={clientName} size="h-10 w-10" text="text-sm" />
              <div className={`min-w-0 ${collapsed ? "lg:hidden" : ""}`}>
                  <p className="truncate text-sm font-semibold text-white">{clientName}</p>
                  <p className="truncate text-xs text-slate-400">Client{client?.company ? ` · ${client.company}` : ""}</p>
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
                <p className="truncate text-xs font-medium text-slate-400">ReqSync / {projectName}</p>
                <h1 className="truncate text-lg font-bold tracking-tight sm:text-xl">{pageTitle}</h1>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1 sm:gap-2">
              <div className="hidden sm:block">
                <button onClick={openNewRequirement} disabled={!projectId} className={primaryBtn}>
                  <Plus size={16} /> New Requirement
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
              <NotificationBell rolePath="client" onSelect={openNotification} onNew={onNewNotifications} refreshSignal={refreshSignal} />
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
            ) : !loading && !projectId && tab !== "profile" ? (
              <section className={`${card} p-6`}>
                <EmptyState
                  title="Waiting for your project"
                  subtitle="Your project manager has not linked a project to your account yet. It will appear here automatically once they do. Meanwhile, you can update your profile."
                  action={<button onClick={() => setTab("profile")} className={`${primaryBtn} mt-4`}><UserRound size={16} /> Go to My Profile</button>}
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
                          <h2 className="text-xl font-bold sm:text-2xl">Welcome back, {clientName.split(" ")[0]}</h2>
                          <p className="mt-2 max-w-xl text-sm text-slate-500 dark:text-slate-400">
                            {projectName}{client?.company ? ` · ${client.company}` : ""}. You have <b>{stats.pending}</b> requirement{stats.pending === 1 ? "" : "s"} awaiting review
                            and <b>{stats.pendingChanges}</b> pending change request{stats.pendingChanges === 1 ? "" : "s"}.
                          </p>
                          <div className="mt-5 flex flex-wrap gap-3">
                            <button onClick={openNewRequirement} disabled={!projectId} className={primaryBtn}>
                              <Plus size={16} /> New Requirement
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
                            <p className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">Overall progress</p>
                            {progress?.project?.status && <p className="text-sm font-semibold">{progress.project.status}</p>}
                            {progress?.project?.endDate && (
                              <p className="text-xs text-slate-500 dark:text-slate-400">Due {String(progress.project.endDate).slice(0, 10)}</p>
                            )}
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
                              <motion.div key={s.label} custom={i} variants={fadeUp} initial="hidden" animate="show" className={`${card} p-4`}>
                                <div className={`mb-3 flex h-10 w-10 items-center justify-center rounded-xl ${s.chip}`}><Icon size={20} /></div>
                                <p className="text-3xl font-bold tracking-tight"><CountUp value={s.value} /></p>
                                <p className="mt-0.5 text-xs font-medium text-slate-500 dark:text-slate-400">{s.label}</p>
                              </motion.div>
                            );
                          })}
                    </div>

                    <div className="grid gap-6 lg:grid-cols-2">
                      <motion.section custom={1} variants={fadeUp} initial="hidden" animate="show" className={`${card} p-5`}>
                        <SectionTitle title="Requirements by Status" />
                        {statusChart.length === 0 ? (
                          <p className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">No requirements yet.</p>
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
                        <SectionTitle title="Requirements by Priority" />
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
                          title="Requirement Progress"
                          right={<button className="flex items-center text-sm font-medium text-blue-600 hover:underline dark:text-blue-400" onClick={() => setTab("requirements")}>View all <ChevronRight size={16} /></button>}
                        />
                        <ul className="space-y-4">
                          {requirements.filter((r) => ["Approved", "In Progress", "Ready for Review", "Completed"].includes(canon(r.status))).length === 0 && (
                            <p className="text-sm text-slate-500 dark:text-slate-400">No approved requirements yet.</p>
                          )}
                          {requirements.filter((r) => ["Approved", "In Progress", "Ready for Review", "Completed"].includes(canon(r.status))).map((r) => (
                            <li key={r._id}>
                              <div className="mb-1 flex items-center justify-between gap-2 text-sm">
                                <span className="truncate font-medium">{reqLabel(r)} · {r.title}</span>
                                <span className="shrink-0 text-xs text-slate-500 dark:text-slate-400">{r.progress || 0}%</span>
                              </div>
                              <ProgressBar value={r.progress || 0} tone={r.progress === 100 ? "green" : "blue"} />
                            </li>
                          ))}
                        </ul>
                      </motion.section>

                      <div className="space-y-6">
                        <motion.section custom={4} variants={fadeUp} initial="hidden" animate="show" className={`${card} p-5`}>
                          <SectionTitle title="Action Needed" />
                          {clarificationList.length === 0 ? (
                            <p className="text-sm text-slate-500 dark:text-slate-400">You're all caught up.</p>
                          ) : (
                            <div className="space-y-3">
                              {clarificationList.map((r) => (
                                <div key={r._id} className="rounded-xl border border-orange-200 bg-orange-50 p-4 dark:border-orange-500/30 dark:bg-orange-500/10">
                                  <p className="flex items-center gap-2 text-sm font-semibold text-orange-800 dark:text-orange-300"><AlertCircle size={16} />{reqLabel(r)}: {r.title}</p>
                                  {canon(r.status) === "Ready for Review" ? (
                                    <p className="mt-1 text-sm text-orange-700 dark:text-orange-200">The developer finished this. Please review it.</p>
                                  ) : (
                                    r.clarification && <p className="mt-1 text-sm text-orange-700 dark:text-orange-200">Manager asks: {r.clarification}</p>
                                  )}
                                  <button onClick={() => setSelectedId(r._id)} className="mt-3 rounded-lg bg-orange-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-orange-700">
                                    {canon(r.status) === "Ready for Review" ? "Review work" : "Respond"}
                                  </button>
                                </div>
                              ))}
                            </div>
                          )}
                        </motion.section>

                        <motion.section custom={5} variants={fadeUp} initial="hidden" animate="show" className={`${card} p-5`}>
                          <SectionTitle title="Recent Activity" />
                          {allHistory.length === 0 ? (
                            <p className="text-sm text-slate-500 dark:text-slate-400">No activity yet.</p>
                          ) : (
                            <ul className="space-y-3">
                              {allHistory.slice(0, 5).map((h, i) => (
                                <li key={i} className="flex gap-3 text-sm">
                                  <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-blue-600" />
                                  <div>
                                    <p><span className="font-semibold">{h.id}</span> · {h.text}</p>
                                    <p className="text-xs text-slate-400">{h.date}</p>
                                  </div>
                                </li>
                              ))}
                            </ul>
                          )}
                        </motion.section>
                      </div>
                    </div>
                  </>
                )}

                {/* ================= REQUIREMENTS ================= */}
                {tab === "requirements" && (
                  <section className={`${card} p-4 sm:p-5`}>
                    <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                      <SectionTitle title="My Requirements" subtitle={`${requirements.length} requirements submitted`} />
                      <div className="flex flex-col gap-2 sm:flex-row">
                        <div className="relative">
                          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                          <input className={`${inputCls} pl-9`} placeholder="Search by ID or title…" value={search} onChange={(e) => setSearch(e.target.value)} />
                        </div>
                        <select className={inputCls} value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                          {["All", ...CANONICAL_STATUSES].map((s) => <option key={s}>{s}</option>)}
                        </select>
                        <button onClick={openNewRequirement} className={`${primaryBtn} whitespace-nowrap`}><Plus size={16} /> New</button>
                      </div>
                    </div>

                    {loading ? (
                      <div className="space-y-2">{Array.from({ length: 4 }).map((_, i) => <div key={i} className="h-12 animate-pulse rounded-xl bg-slate-200 dark:bg-slate-800" />)}</div>
                    ) : filtered.length === 0 ? (
                      <EmptyState
                        title="No requirements found"
                        subtitle="Try another filter or submit your first requirement."
                        action={<button onClick={openNewRequirement} className={`${primaryBtn} mt-4`}>Submit a requirement</button>}
                      />
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full min-w-[780px] text-left text-sm">
                          <thead>
                            <tr className="border-b border-slate-100 text-[11px] uppercase tracking-wider text-slate-400 dark:border-slate-800">
                              <th className="px-3 py-3 font-semibold">ID</th><th className="px-3 py-3 font-semibold">Title</th><th className="px-3 py-3 font-semibold">Category</th><th className="px-3 py-3 font-semibold">Priority</th>
                              <th className="px-3 py-3 font-semibold">Status</th><th className="px-3 py-3 font-semibold">Assigned</th><th className="px-3 py-3 font-semibold">Actions</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                            {filtered.map((r, i) => {
                                    const who = assignedLabel(r.assignedTo);
                              return (
                                <motion.tr key={r._id} custom={i} variants={fadeUp} initial="hidden" animate="show" className="transition hover:bg-blue-50/50 dark:hover:bg-slate-800/50">
                                  <td className="px-3 py-3.5 font-bold text-blue-600 dark:text-blue-400">{reqLabel(r)}</td>
                                  <td className="px-3 py-3.5 font-medium">{r.title}</td>
                                  <td className="px-3 py-3.5 text-slate-500 dark:text-slate-400">{r.category || "General"}</td>
                                  <td className="px-3 py-3.5"><PriorityBadge priority={r.priority} /></td>
                                  <td className="px-3 py-3.5"><StatusBadge status={r.status} /></td>
                                  <td className="px-3 py-3.5">
                                    {who ? <span className="flex items-center gap-2"><Avatar name={who} />{who}</span> : <span className="text-slate-400">—</span>}
                                  </td>
                                  <td className="space-x-3 whitespace-nowrap px-3 py-3.5">
                                    <button className="font-semibold text-blue-600 hover:underline dark:text-blue-400" onClick={() => setSelectedId(r._id)}>View</button>
                                    {canRequestChange(r) && (
                                      <button className="font-semibold text-slate-500 hover:underline dark:text-slate-300" onClick={() => setChangeTarget(r)}>Request change</button>
                                    )}
                                  </td>
                                </motion.tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </section>
                )}

                {/* ================= CHANGE REQUESTS ================= */}
                {tab === "changes" && (
                  <section className={`${card} p-4 sm:p-5`}>
                    <SectionTitle title="Change Requests" subtitle="To raise a change, open an approved requirement and choose “Request change”." />
                    {changes.length === 0 ? (
                      <EmptyState title="No change requests" subtitle="You haven't raised any change requests yet." />
                    ) : (
                      <ul className="space-y-3">
                        {changes.map((c, i) => (
                          <motion.li key={c._id || c.crId} custom={i} variants={fadeUp} initial="hidden" animate="show" className="rounded-xl border border-slate-200 p-4 dark:border-slate-800">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <p className="font-semibold"><span className="text-blue-600 dark:text-blue-400">{c.crId || c.id}</span> · {c.title}</p>
                              <StatusBadge status={c.status} />
                            </div>
                            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Against <span className="font-medium">{c.reqId}</span> · {c.date}</p>
                            {c.description && <p className="mt-2 text-sm"><span className="font-semibold">Change:</span> {c.description}</p>}
                            <p className="mt-1 text-sm"><span className="font-semibold">Reason:</span> {c.reason}</p>
                            {c.newTitle && <p className="mt-1 text-sm"><span className="font-semibold">Proposed title:</span> {c.newTitle}</p>}
                            {c.newDescription && <p className="mt-1 text-sm"><span className="font-semibold">Proposed wording:</span> {c.newDescription}</p>}
                            {c.decision && (
                              <p className={`mt-1 text-sm ${c.decision === "Approved" ? "text-emerald-600 dark:text-emerald-400" : "text-rose-500"}`}>
                                <span className="font-semibold">Manager decision:</span> {c.decision}{c.pmRemarks ? ` · ${c.pmRemarks}` : ""}
                              </p>
                            )}
                          </motion.li>
                        ))}
                      </ul>
                    )}
                  </section>
                )}

                {/* ================= PROJECT PLAN (FR-6.2) ================= */}
                {tab === "plan" && (
                  <section className={`${card} p-4 sm:p-5`}>
                    <SectionTitle
                      title="Project Plan"
                      subtitle={`Milestones set by your project manager${progress?.project?.endDate ? ` · project ends ${String(progress.project.endDate).slice(0, 10)}` : ""}`}
                    />
                    {milestones.length === 0 ? (
                      <EmptyState title="No milestones yet" subtitle="Your project manager hasn't published the project plan yet." />
                    ) : (
                      <>
                        <div className="mb-5 grid gap-3 sm:grid-cols-3">
                          {[
                            ["Milestones", milestones.length],
                            ["Completed", milestones.filter((m) => m.status === "completed").length],
                            ["Overdue", milestones.filter((m) => m.overdue).length],
                          ].map(([label, value]) => (
                            <div key={label} className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800/60">
                              <p className="text-xs text-slate-500 dark:text-slate-400">{label}</p>
                              <p className="text-2xl font-bold">{value}</p>
                            </div>
                          ))}
                        </div>
                        <MilestoneTimeline milestones={milestones} />
                      </>
                    )}
                  </section>
                )}

                {/* ================= PROFILE ================= */}
                {tab === "profile" && (
                  <section className={`${card} p-5`}>
                    <div className="flex flex-col items-center gap-4 text-center sm:flex-row sm:text-left">
                      <Avatar name={clientName} size="h-20 w-20" text="text-2xl" />
                      <div>
                        <h2 className="text-lg font-bold">{clientName}</h2>
                        <p className="text-sm text-slate-500 dark:text-slate-400">Client{client?.company ? ` · ${client.company}` : ""}</p>
                      </div>
                    </div>
                    <dl className="mt-6 grid gap-4 text-sm sm:grid-cols-2">
                      <div><dt className="text-xs text-slate-400">Email</dt><dd className="font-medium">{client?.email || "—"}</dd></div>
                      <div><dt className="text-xs text-slate-400">Company</dt><dd className="font-medium">{client?.company || "—"}</dd></div>
                      <div><dt className="text-xs text-slate-400">Project</dt><dd className="font-medium">{projectId ? projectName : "Not linked yet"}</dd></div>
                      <div><dt className="text-xs text-slate-400">Member since</dt><dd className="font-medium">{client?.createdAt ? String(client.createdAt).slice(0, 10) : "—"}</dd></div>
                    </dl>
                  </section>
                )}
                {tab === "profile" && client && (
                  <EditProfileCard
                    initial={client}
                    endpoint="client/profile"
                    responseKey="client"
                    onSaved={saveProfile}
                    fields={[
                      { name: "name", label: "Full name", required: true },
                      { name: "company", label: "Company", placeholder: "Your company name" },
                    ]}
                  />
                )}
                {tab === "profile" && <ChangePasswordCard endpoint="client/change-password" />}
                {tab === "profile" && <AppearanceCard dark={dark} onChange={setTheme} />}

                {/* ================= HISTORY ================= */}
                {tab === "history" && (
                  <section className={`${card} p-4 sm:p-5`}>
                    <SectionTitle title="Requirement & Change History" subtitle="Read-only audit trail. Records cannot be edited." />
                    {allHistory.length === 0 ? (
                      <EmptyState title="No history yet" subtitle="Activity will appear here once you submit requirements." />
                    ) : (
                      <ol className="relative ml-2 border-l-2 border-blue-100 dark:border-slate-700">
                        {allHistory.map((h, i) => (
                          <li key={i} className="mb-5 ml-5">
                            <span className="absolute -left-[7px] mt-1.5 h-3 w-3 rounded-full border-2 border-white bg-blue-600 dark:border-slate-900" />
                            <p className="text-sm"><span className="font-bold text-blue-600 dark:text-blue-400">{h.id}</span> · {h.text}</p>
                            <p className="text-xs text-slate-400">{h.title} — {h.date}</p>
                          </li>
                        ))}
                      </ol>
                    )}
                  </section>
                )}
              </motion.div>
            </AnimatePresence>
            )}
          </main>

          <button
            onClick={openNewRequirement}
            disabled={!projectId}
            className="fixed bottom-5 right-5 z-30 flex h-14 w-14 items-center justify-center rounded-full bg-blue-600 text-white shadow-md sm:hidden"
            aria-label="New requirement"
          >
            <Plus size={28} />
          </button>
        </div>

        {/* ---------------- MODALS ---------------- */}
        <AnimatePresence>
          {showReqModal && (
            <Modal title={editingId ? "Edit Requirement" : "Submit New Requirement"} onClose={closeReqModal}>
              <form onSubmit={submitRequirement} className="space-y-4">
                <div>
                  <label className="mb-1 block text-sm font-semibold">Title</label>
                  <input required className={inputCls} value={reqForm.title} onChange={(e) => setReqForm({ ...reqForm, title: e.target.value })} placeholder="e.g. Wishlist feature" />
                </div>
                <div>
                  <label className="mb-1 block text-sm font-semibold">Description</label>
                  <textarea required rows={4} className={inputCls} value={reqForm.description} onChange={(e) => setReqForm({ ...reqForm, description: e.target.value })} placeholder="Describe what you need…" />
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-sm font-semibold">Category</label>
                    <select className={inputCls} value={reqForm.category} onChange={(e) => setReqForm({ ...reqForm, category: e.target.value })}>
                      {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                      {/* an older requirement may have a category that is not in the list: keep it selectable */}
                      {reqForm.category && !CATEGORIES.includes(reqForm.category) && <option value={reqForm.category}>{reqForm.category}</option>}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-sm font-semibold">Priority</label>
                    <select className={inputCls} value={reqForm.priority} onChange={(e) => setReqForm({ ...reqForm, priority: e.target.value })}>
                      <option>High</option><option>Medium</option><option>Low</option>
                    </select>
                  </div>
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <button type="button" onClick={closeReqModal} className={ghostBtn}>Cancel</button>
                  <button type="submit" disabled={submitting} className={primaryBtn}>{submitting ? "Saving…" : editingId ? "Save changes" : "Submit"}</button>
                </div>
              </form>
            </Modal>
          )}

          {changeTarget && (
            <Modal title={`Request Change · ${reqLabel(changeTarget)}`} onClose={() => setChangeTarget(null)}>
              {/* what the client entered before, so they can see it while writing the change */}
              <div className="mb-4 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-800">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Current requirement</p>
                <p className="mt-1 text-sm font-semibold">{changeTarget.title}</p>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{changeTarget.category || "General"} · {changeTarget.priority} priority</p>
                {changeTarget.description && (
                  <p className="mt-2 max-h-28 overflow-y-auto whitespace-pre-line text-sm text-slate-600 dark:text-slate-300">{changeTarget.description}</p>
                )}
              </div>
              <form onSubmit={submitChange} className="space-y-4">
                <div>
                  <label className="mb-1 block text-sm font-semibold">Change title</label>
                  <input required maxLength={200} className={inputCls} placeholder={`e.g. Update "${changeTarget.title}"`} value={chForm.title} onChange={(e) => setChForm({ ...chForm, title: e.target.value })} />
                </div>
                <div>
                  <label className="mb-1 block text-sm font-semibold">Description of the change</label>
                  <p className="mb-1 text-xs text-slate-500 dark:text-slate-400">Describe what should be different. When the manager approves it, this is added to the requirement.</p>
                  <textarea required rows={4} className={inputCls} placeholder={changeTarget.description ? `Currently: ${changeTarget.description}` : "What exactly should be different?"} value={chForm.description} onChange={(e) => setChForm({ ...chForm, description: e.target.value })} />
                </div>
                <div>
                  <label className="mb-1 block text-sm font-semibold">Reason for change</label>
                  <textarea required rows={3} className={inputCls} placeholder="Why is this change needed?" value={chForm.reason} onChange={(e) => setChForm({ ...chForm, reason: e.target.value })} />
                </div>
                <div>
                  <label className="mb-1 block text-sm font-semibold">New title <span className="font-normal text-slate-400">(optional, leave empty to keep the current title)</span></label>
                  <input maxLength={200} className={inputCls} placeholder={changeTarget.title} value={chForm.newTitle} onChange={(e) => setChForm({ ...chForm, newTitle: e.target.value })} />
                </div>
                <div className="flex justify-end gap-2">
                  <button type="button" onClick={() => setChangeTarget(null)} className={ghostBtn}>Cancel</button>
                  <button type="submit" disabled={submitting} className={primaryBtn}>{submitting ? "Sending…" : "Send to manager"}</button>
                </div>
              </form>
            </Modal>
          )}

          {selected && (
            <Modal title={`${reqLabel(selected)} · Details`} onClose={closeDetails}>
              <h4 className="text-base font-bold">{selected.title}</h4>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <StatusBadge status={selected.status} />
                <PriorityBadge priority={selected.priority} />
                <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">{selected.category || "General"}</span>
              </div>
              <p className="mt-3 whitespace-pre-line text-sm text-slate-600 dark:text-slate-300">{selected.description}</p>

              <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
                <div><dt className="text-xs text-slate-400">Submitted</dt><dd className="font-medium">{selected.submittedOn || "—"}</dd></div>
                <div>
                  <dt className="text-xs text-slate-400">Assigned to</dt>
                  <dd className="flex items-center gap-2 font-medium">
                    {assignedLabel(selected.assignedTo) ? <><Avatar name={assignedLabel(selected.assignedTo)} />{assignedLabel(selected.assignedTo)}</> : "Not assigned yet"}
                  </dd>
                </div>
              </dl>

              {selected.progress > 0 && (
                <div className="mt-4">
                  <div className="mb-1 flex justify-between text-xs text-slate-500"><span>Progress</span><span>{selected.progress}%</span></div>
                  <ProgressBar value={selected.progress} tone={selected.progress === 100 ? "green" : "blue"} />
                </div>
              )}

              {canon(selected.status) === "Rejected" && selected.pmRemarks && (
                <p className="mt-4 rounded-xl bg-rose-50 p-3 text-sm text-rose-700 dark:bg-rose-500/10 dark:text-rose-300"><b>Reason for rejection:</b> {selected.pmRemarks}</p>
              )}
              {canon(selected.status) !== "Rejected" && canon(selected.status) !== "Clarification Needed" && selected.pmRemarks && (
                <p className="mt-4 rounded-xl bg-slate-50 p-3 text-sm text-slate-600 dark:bg-slate-800 dark:text-slate-300"><b>Manager note:</b> {selected.pmRemarks}</p>
              )}
              {selected.reworkReason && canon(selected.status) === "In Progress" && (
                <p className="mt-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-800 dark:bg-amber-500/10 dark:text-amber-300"><b>Rework you requested:</b> {selected.reworkReason}</p>
              )}

              {canon(selected.status) === "Ready for Review" && (
                <div className="mt-4 rounded-xl bg-violet-50 p-3 dark:bg-violet-500/10">
                  <p className="text-sm font-semibold text-violet-800 dark:text-violet-300">The developer has finished this work. Is it done the way you wanted?</p>
                  <button onClick={acceptWork} disabled={submitting} className="mt-2 inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60">
                    <ThumbsUp size={15} /> Accept work
                  </button>
                  <textarea rows={2} className={`${inputCls} mt-3`} placeholder="Or explain what still needs to change…" value={reworkReason} onChange={(e) => setReworkReason(e.target.value)} />
                  <button onClick={sendRework} disabled={submitting || !reworkReason.trim()} className="mt-2 inline-flex items-center gap-2 rounded-lg bg-amber-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-amber-700 disabled:opacity-50">
                    <RotateCcw size={15} /> Request rework
                  </button>
                </div>
              )}

              {canon(selected.status) === "Clarification Needed" && (
                <div className="mt-4 rounded-xl bg-orange-50 p-3 dark:bg-orange-500/10">
                  {selected.clarification && <p className="text-sm text-orange-800 dark:text-orange-300"><b>Manager asks:</b> {selected.clarification}</p>}
                  <textarea rows={3} className={`${inputCls} mt-2`} placeholder="Type your reply…" value={reply} onChange={(e) => setReply(e.target.value)} />
                  <button onClick={sendClarification} disabled={submitting} className="mt-2 rounded-lg bg-orange-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-orange-700 disabled:opacity-60">
                    {submitting ? "Sending…" : "Send reply"}
                  </button>
                </div>
              )}

              <h5 className="mb-2 mt-5 text-sm font-bold">History</h5>
              <ol className="relative ml-2 border-l-2 border-blue-100 dark:border-slate-700">
                {(selected.history || []).map((h, i) => (
                  <li key={i} className="mb-3 ml-4">
                    <span className="absolute -left-[6px] mt-1.5 h-2.5 w-2.5 rounded-full bg-blue-600" />
                    <p className="text-sm">{h.text}</p>
                    <p className="text-xs text-slate-400">{h.date}</p>
                  </li>
                ))}
              </ol>

              <h5 className="mb-2 mt-5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm font-bold"><MessageSquare size={15} /> Comments <span className="text-xs font-normal text-slate-500 dark:text-slate-400">(chat for everyone: dev, PM and you)</span></h5>
              {comments.length === 0 ? (
                <p className="text-sm text-slate-500 dark:text-slate-400">No comments yet.</p>
              ) : (
                <ul className="max-h-48 space-y-2 overflow-y-auto">
                  {comments.map((c) => (
                    <li key={c._id} className="rounded-xl bg-slate-50 p-2.5 text-sm dark:bg-slate-800">
                      <p>{c.text}</p>
                      <p className="mt-0.5 text-xs text-slate-400">{c.authorName} · {c.authorRole === "projectManager" ? "Project Manager" : c.authorRole === "developer" ? "Developer" : "Client"} · {formatDateTime(c.createdAt)}</p>
                    </li>
                  ))}
                </ul>
              )}
              <div className="mt-2 flex gap-2">
                <input className={inputCls} placeholder="Write a comment…" value={commentText} onChange={(e) => setCommentText(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") sendComment(); }} />
                <button onClick={sendComment} disabled={!commentText.trim()} className={primaryBtn} aria-label="Post comment"><Send size={15} /></button>
              </div>

              <div className="mt-4 flex flex-wrap justify-end gap-2">
                {canon(selected.status) === "Pending" && <button onClick={() => openEditRequirement(selected)} className={ghostBtn}>Edit requirement</button>}
                {canRequestChange(selected) && (
                  <button onClick={() => { setChangeTarget(selected); setSelectedId(null); }} className={primaryBtn}>Request change</button>
                )}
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