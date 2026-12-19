import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { LogoMark } from "../components/Logo.jsx";
import NotificationBell from "../components/NotificationBell.jsx";
import ThemeToggle, { AppearanceCard } from "../components/ThemeToggle.jsx";
import { EditProfileCard, ChangePasswordCard } from "../components/AccountSettings.jsx";
import MilestoneTimeline from "../components/MilestoneTimeline.jsx";
import { motion, AnimatePresence, animate } from "framer-motion";
import {
  LayoutDashboard, FileText, ArrowLeftRight, History, Plus, Search, X, Sun, Moon,
  LogOut, Menu, CheckCircle2, Clock, Loader2, ListChecks, GitPullRequest, Inbox, ChevronRight,
  PanelLeftClose, PanelLeftOpen, UserRound, MessageSquare, Send, Users, FolderKanban, KanbanSquare,
  Trash2, UserPlus, Link2, Eye, AlertTriangle, Flag, Pencil, RefreshCw,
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
const dateOnly = (d) => (d ? String(d).slice(0, 10) : "");

/* ================================================================== */
/*  HELPERS (same design as the client dashboard)                      */
/* ================================================================== */
const STATUSES = ["Pending", "Clarification Needed", "Approved", "In Progress", "Ready for Review", "Completed", "Rejected"];
const CR_LABEL = { pending: "Pending", approved: "Approved", rejected: "Rejected" };
const OPEN_TASKS = ["assigned", "in-progress", "ready-for-review"];
const TASK_COLUMNS = [
  { key: "not-assigned", label: "Not Assigned", dot: "bg-slate-400" },
  { key: "assigned", label: "To Do", dot: "bg-sky-500" },
  { key: "in-progress", label: "In Progress", dot: "bg-blue-500" },
  { key: "ready-for-review", label: "Client Review", dot: "bg-violet-500" },
  { key: "completed", label: "Done", dot: "bg-emerald-500" },
];
const ROLE_NAME = { client: "Client", projectManager: "Project Manager", developer: "Developer" };

const reqLabel = (r) => r.reqId || String(r._id).slice(-6);
const crLabel = (c) => c.crId || String(c._id).slice(-6);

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
const ghostBtn = "rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800";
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
/*  COMMENTS                                                           */
/* ================================================================== */
const Comments = ({ projectId, reqId, notify, version = 0 }) => {
  const [list, setList] = useState([]);
  const [text, setText] = useState("");
  useEffect(() => {
    let cancelled = false;
    axios.get(`${API}/pm/requirement-comments/${projectId}/${reqId}`, authHeader())
      .then((r) => { if (!cancelled) setList(r.data.comments || []); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [projectId, reqId, version]); // version changes on Refresh / new notification
  const send = async () => {
    if (!text.trim()) return;
    try {
      const r = await axios.post(`${API}/pm/requirement-comments/${projectId}/${reqId}`, { text: text.trim() }, authHeader());
      setList((l) => [...l, r.data.comment]);
      setText("");
    } catch (err) { notify(getErrorMessage(err)); }
  };
  return (
    <>
      <h5 className="mb-2 mt-5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm font-bold"><MessageSquare size={15} /> Comments <span className="text-xs font-normal text-slate-500 dark:text-slate-400">(chat for everyone: client, dev and you)</span></h5>
      {list.length === 0 ? (
        <p className="text-sm text-slate-500 dark:text-slate-400">No comments yet.</p>
      ) : (
        <ul className="max-h-48 space-y-2 overflow-y-auto">
          {list.map((c) => (
            <li key={c._id} className="rounded-xl bg-slate-50 p-2.5 text-sm dark:bg-slate-800">
              <p>{c.text}</p>
              <p className="mt-0.5 text-xs text-slate-400">{c.authorName} · {ROLE_NAME[c.authorRole]} · {formatDateTime(c.createdAt)}</p>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-2 flex gap-2">
        <input className={inputCls} placeholder="Write a comment…" value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") send(); }} />
        <button onClick={send} disabled={!text.trim()} className={primaryBtn} aria-label="Post comment"><Send size={15} /></button>
      </div>
    </>
  );
};

/* ================================================================== */
/*  MAIN COMPONENT                                                     */
/* ================================================================== */
export default function ProjectManagerDashboard() {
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
  const [manager, setManager] = useState(null);
  const [projects, setProjects] = useState([]);
  const [projectId, setProjectIdState] = useState(() => localStorage.getItem("pmProjectId") || "");
  const [team, setTeam] = useState([]);
  const [requirements, setRequirements] = useState([]);
  const [changeRequests, setChangeRequests] = useState([]);
  const [progress, setProgress] = useState(null);
  const [activity, setActivity] = useState([]);
  const [milestones, setMilestones] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  // UI state
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");
  const [historyQuery, setHistoryQuery] = useState("");
  const [devFilter, setDevFilter] = useState("All");
  const [activeReqId, setActiveReqId] = useState(null);
  const [activeCRId, setActiveCRId] = useState(null);
  const [remarks, setRemarks] = useState("");
  const [assignTo, setAssignTo] = useState("");
  const [crRemarks, setCrRemarks] = useState("");
  const [devEmail, setDevEmail] = useState("");
  const [clientEmail, setClientEmail] = useState("");
  const [projectForm, setProjectForm] = useState({ name: "", description: "", startDate: "", endDate: "" });
  const [toDelete, setToDelete] = useState(null);
  const [msForm, setMsForm] = useState(null); // milestone being created/edited
  const [msDelete, setMsDelete] = useState(null);

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(""), 2800);
  };
  const setProjectId = (id) => {
    setProjectIdState(id);
    localStorage.setItem("pmProjectId", id);
  };
  const devName = (id) => team.find((d) => String(d._id) === String(id))?.name || "Developer";

  /* ---------- data loading ---------- */
  const loadBase = useCallback(async () => {
    const [p, pr, tm] = await Promise.all([
      axios.get(`${API}/pm/get-profile`, authHeader()),
      axios.get(`${API}/pm/managed-projects`, authHeader()),
      axios.get(`${API}/pm/my-team`, authHeader()),
    ]);
    setManager(p.data.manager);
    setProjects(pr.data.projects || []);
    setTeam(tm.data.developers || []);
    return pr.data.projects || [];
  }, []);

  const loadProject = useCallback(async (pid) => {
    if (!pid) return;
    const [r, c, pg, a, ms] = await Promise.all([
      axios.get(`${API}/pm/requirement-list/${pid}`, authHeader()),
      axios.get(`${API}/pm/change-request-list/${pid}`, authHeader()),
      axios.get(`${API}/pm/project-progress/${pid}`, authHeader()),
      axios.get(`${API}/pm/activity/${pid}`, authHeader()),
      axios.get(`${API}/pm/milestones/${pid}`, authHeader()),
    ]);
    setMilestones(ms.data.milestones || []);
    setRequirements(r.data.requirements || []);
    setChangeRequests(c.data.changeRequests || []);
    setProgress(pg.data);
    setActivity(a.data.activity || []);
  }, []);

  // first load
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const list = await loadBase();
        if (cancelled) return;
        const saved = localStorage.getItem("pmProjectId");
        const pick = list.find((p) => p._id === saved)?._id || list[0]?._id || "";
        setProjectId(pick);
        if (!pick) setTab("projects");
      } catch (err) {
        if (!cancelled) setLoadError(getErrorMessage(err, "Could not load your dashboard"));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [loadBase]);

  // load the selected project's data
  useEffect(() => {
    if (loading || !projectId) return;
    (async () => {
      try {
        await loadProject(projectId);
      } catch (err) {
        showToast(getErrorMessage(err, "Could not load the project"));
      }
    })();
  }, [projectId, loading, loadProject]);

  const refresh = () => Promise.all([loadBase(), loadProject(projectId)]);

  /* ---------- Refresh button: fetch fresh data + notifications now ---------- */
  const [refreshing, setRefreshing] = useState(false);
  const [dataVersion, setDataVersion] = useState(0);
  const [refreshSignal, setRefreshSignal] = useState(0);
  const handleRefresh = async () => {
    if (refreshing) return;
    setRefreshing(true);
    setRefreshSignal((n) => n + 1); // tells the bell to reload too
    try {
      await refresh();
      setDataVersion((v) => v + 1);
      showToast("Dashboard updated");
    } catch (err) {
      showToast(getErrorMessage(err, "Could not refresh. Please try again."));
    } finally {
      setRefreshing(false);
    }
  };

  // run an action, show a message, reload data; returns true on success
  const run = async (action, successMsg) => {
    setBusy(true);
    try {
      await action();
      await refresh();
      showToast(successMsg);
      return true;
    } catch (err) {
      showToast(getErrorMessage(err));
      return false;
    } finally {
      setBusy(false);
    }
  };

  /* ---------- derived ---------- */
  const currentProject = projects.find((p) => p._id === projectId);
  const pendingReqs = requirements.filter((r) => r.status === "pending");
  const pendingCRs = changeRequests.filter((c) => c.status === "pending");
  const activeTeam = team.filter((d) => d.status === "active");
  const activeReq = requirements.find((r) => r._id === activeReqId) || null;
  const activeCR = changeRequests.find((c) => c._id === activeCRId) || null;
  const managerName = manager?.name || "Project Manager";
  const projectName = currentProject?.name || "No project";

  const stats = useMemo(() => {
    const t = progress?.tasks || {};
    return {
      total: progress?.requirements?.total ?? 0,
      pending: pendingReqs.length,
      active: (t.assigned || 0) + (t.inProgress || 0),
      review: t.readyForReview || 0,
      completed: t.completed || 0,
      overall: progress?.project?.progress ?? 0,
    };
  }, [progress, pendingReqs.length]);

  const statusChart = useMemo(
    () => STATUSES
      .map((s) => ({ name: s, value: requirements.filter((r) => r.displayStatus === s).length, color: statusStyles[s].color }))
      .filter((d) => d.value > 0),
    [requirements]
  );
  const workloadChart = useMemo(
    () => team.map((d) => ({
      name: d.name.split(" ")[0],
      open: requirements.filter((r) => String(r.assignedTo) === String(d._id) && OPEN_TASKS.includes(r.taskStatus)).length,
    })),
    [team, requirements]
  );

  const filtered = requirements.filter((r) => {
    const q = search.toLowerCase();
    return (statusFilter === "All" || r.displayStatus === statusFilter) &&
      (r.title.toLowerCase().includes(q) || reqLabel(r).toLowerCase().includes(q));
  });

  /* ---------- actions ---------- */
  const openReq = (r) => { setActiveReqId(r._id); setRemarks(""); setAssignTo(""); };
  const closeReq = () => { setActiveReqId(null); setRemarks(""); setAssignTo(""); };
  const openCR = (c) => { setActiveCRId(c._id); setCrRemarks(""); };

  const reviewRequirement = async (action) => {
    const req = activeReq;
    const msg = { approve: assignTo ? `${reqLabel(req)} approved and assigned` : `${reqLabel(req)} approved`, reject: `${reqLabel(req)} rejected`, clarification: "Question sent to the client" }[action];
    const ok = await run(async () => {
      await axios.put(`${API}/pm/requirement-review/${projectId}/${req._id}`, { action, remarks: remarks.trim() }, authHeader());
      if (action === "approve" && assignTo) {
        await axios.put(`${API}/pm/requirement-assign/${projectId}/${req._id}`, { developerId: assignTo }, authHeader());
      }
    }, msg);
    if (ok) closeReq();
  };

  const assign = (req, developerId) =>
    run(() => axios.put(`${API}/pm/requirement-assign/${projectId}/${req._id}`, { developerId }, authHeader()), `${reqLabel(req)} assigned to ${devName(developerId)}`);

  const decideChange = async (action) => {
    const cr = activeCR;
    const ok = await run(
      () => axios.put(`${API}/pm/change-request-review/${projectId}/${cr._id}`, { action, remarks: crRemarks.trim() }, authHeader()),
      `${crLabel(cr)} ${action === "approve" ? "approved" : "rejected"}`
    );
    if (ok) setActiveCRId(null);
  };

  const addDeveloper = async () => {
    if (await run(() => axios.post(`${API}/pm/add-developer`, { email: devEmail.trim() }, authHeader()), "Developer added to your team")) setDevEmail("");
  };
  const setDeveloperStatus = (d, status) =>
    run(() => axios.put(`${API}/pm/developer-status/${d._id}`, { status }, authHeader()), `${d.name} is now ${status}`);
  const removeDeveloper = (d) => run(() => axios.delete(`${API}/pm/remove-developer/${d._id}`, authHeader()), `${d.name} removed from your team`);

  const createProject = async () => {
    let created;
    const ok = await run(async () => {
      const r = await axios.post(`${API}/project/create`, { ...projectForm, name: projectForm.name.trim(), description: projectForm.description.trim() }, authHeader());
      created = r.data.project;
    }, "Project created");
    if (ok && created) {
      setProjectId(created._id);
      setProjectForm({ name: "", description: "", startDate: "", endDate: "" });
    }
  };

  const linkClient = async () => {
    if (await run(() => axios.post(`${API}/pm/link-client`, { projectId, email: clientEmail.trim() }, authHeader()), "Client linked to the project")) setClientEmail("");
  };

  const deleteProject = async () => {
    const project = toDelete;
    setBusy(true);
    try {
      await axios.delete(`${API}/pm/delete-project/${project._id}`, authHeader());
      const list = await loadBase();
      if (project._id === projectId) {
        // the open project was deleted: clear its data and open the next one (if any)
        setRequirements([]); setChangeRequests([]); setProgress(null); setActivity([]); setMilestones([]);
        setProjectId(list[0]?._id || "");
      }
      setToDelete(null);
      showToast(`"${project.name}" deleted`);
    } catch (err) {
      showToast(getErrorMessage(err, "Could not delete the project"));
    } finally {
      setBusy(false);
    }
  };

  /* ---------- project plan / milestones ---------- */
  const emptyMilestone = { _id: null, title: "", description: "", dueDate: "", status: "planned", requirements: [] };
  const openNewMilestone = () => setMsForm(emptyMilestone);
  const openEditMilestone = (m) =>
    setMsForm({ _id: m._id, title: m.title, description: m.description || "", dueDate: m.dueDate, status: m.status, requirements: m.requirements.map((x) => x._id) });
  const toggleMsRequirement = (id) =>
    setMsForm((f) => ({ ...f, requirements: f.requirements.includes(id) ? f.requirements.filter((x) => x !== id) : [...f.requirements, id] }));

  const saveMilestone = async (e) => {
    e.preventDefault();
    const { _id, ...body } = msForm;
    const ok = await run(
      () => (_id
        ? axios.put(`${API}/pm/milestones/${projectId}/${_id}`, body, authHeader())
        : axios.post(`${API}/pm/milestones/${projectId}`, body, authHeader())),
      _id ? "Milestone updated" : "Milestone added"
    );
    if (ok) setMsForm(null);
  };
  const setMilestoneStatus = (m, status) =>
    run(() => axios.put(`${API}/pm/milestones/${projectId}/${m._id}`, { status }, authHeader()), `"${m.title}" is now ${status.replace("-", " ")}`);
  const deleteMilestone = async () => {
    const m = msDelete;
    if (await run(() => axios.delete(`${API}/pm/milestones/${projectId}/${m._id}`, authHeader()), `"${m.title}" removed`)) setMsDelete(null);
  };

  /* ---------- notifications & profile ---------- */
  const openNotification = (n) => {
    if (n.project && n.project !== projectId && projects.some((p) => p._id === n.project)) setProjectId(n.project);
    const tabFor = { "change-request": "changes", milestone: "plan", team: "team", task: "tasks" };
    if (n.kind === "change-request") setTab("changes");
    else if (n.requirementId && (n.kind === "requirement" || n.kind === "comment")) {
      setTab("requirements");
      setActiveReqId(n.requirementId);
      setRemarks(""); setAssignTo("");
    } else setTab(tabFor[n.kind] || "overview");
  };
  const saveProfile = (updated) => {
    setManager(updated);
    try {
      const stored = JSON.parse(localStorage.getItem("user") || "{}");
      localStorage.setItem("user", JSON.stringify({ ...stored, name: updated.name }));
    } catch { /* ignore */ }
  };

  const logout = () => {
    clearSession();
    localStorage.removeItem("pmProjectId");
    navigate("/login");
  };

  const navItems = [
    { key: "overview", label: "Overview", icon: LayoutDashboard },
    { key: "requirements", label: "Requirements", icon: FileText, count: pendingReqs.length },
    { key: "changes", label: "Change Requests", icon: ArrowLeftRight, count: pendingCRs.length },
    { key: "tasks", label: "Tasks", icon: KanbanSquare },
    { key: "plan", label: "Project Plan", icon: Flag },
    { key: "team", label: "My Team", icon: Users },
    { key: "projects", label: "Projects", icon: FolderKanban },
    { key: "history", label: "History", icon: History },
    { key: "profile", label: "My Profile", icon: UserRound },
  ];
  const needsProject = ["overview", "requirements", "changes", "tasks", "history"].includes(tab);
  const pageTitle = navItems.find((n) => n.key === tab).label;

  const statCards = [
    { label: "Total Requirements", value: stats.total, icon: ListChecks, chip: "bg-blue-50 text-blue-600 dark:bg-blue-500/10 dark:text-blue-300", go: "requirements" },
    { label: "Awaiting Review", value: stats.pending, icon: Clock, chip: "bg-amber-50 text-amber-600 dark:bg-amber-500/10 dark:text-amber-300", go: "requirements" },
    { label: "In Development", value: stats.active, icon: Loader2, chip: "bg-cyan-50 text-cyan-600 dark:bg-cyan-500/10 dark:text-blue-400", go: "tasks" },
    { label: "Completed", value: stats.completed, icon: CheckCircle2, chip: "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-300", go: "tasks" },
    { label: "Pending Changes", value: pendingCRs.length, icon: GitPullRequest, chip: "bg-rose-50 text-rose-600 dark:bg-rose-500/10 dark:text-rose-300", go: "changes" },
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
              <p className="mt-1 text-[10px] font-semibold uppercase tracking-[0.2em] text-blue-300">Project Manager</p>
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
              <Avatar name={managerName} size="h-10 w-10" text="text-sm" />
              <div className={`min-w-0 ${collapsed ? "lg:hidden" : ""}`}>
                  <p className="truncate text-sm font-semibold text-white">{managerName}</p>
                  <p className="truncate text-xs text-slate-400">{manager?.designation || "Project Manager"}</p>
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
          <header className="sticky top-0 z-20 flex items-center justify-between gap-2 border-b border-slate-200/70 bg-white px-3 py-3 dark:border-slate-800 dark:bg-slate-900 sm:gap-3 sm:px-6">
            <div className="flex min-w-0 items-center gap-2 sm:gap-3">
              <button className="rounded-xl p-1.5 sm:p-2 hover:bg-slate-100 dark:hover:bg-slate-800 lg:hidden" onClick={() => setSidebarOpen(true)} aria-label="Menu">
                <Menu size={22} />
              </button>
              <div className="min-w-0">
                <p className="truncate text-xs font-medium text-slate-400">ReqSync / {projectName}</p>
                <h1 className="truncate text-base font-bold tracking-tight sm:text-xl">{pageTitle}</h1>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1 sm:gap-2">
              {projects.length > 0 && (
                <select
                  value={projectId}
                  onChange={(e) => setProjectId(e.target.value)}
                  aria-label="Select project"
                  className="w-20 rounded-lg border border-slate-200 bg-white px-1.5 py-1.5 text-sm sm:w-auto sm:py-2 sm:max-w-[11rem] sm:px-3 font-medium text-slate-700 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  {projects.map((p) => <option key={p._id} value={p._id}>{p.name}</option>)}
                </select>
              )}
              <div className="hidden sm:block">
                <button onClick={() => setTab("projects")} className={primaryBtn}>
                  <Plus size={16} /> New Project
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
              <NotificationBell rolePath="pm" onSelect={openNotification} onNew={() => { setDataVersion((v) => v + 1); refresh().catch(() => {}); }} refreshSignal={refreshSignal} />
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
            ) : loading ? (
              <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
                {Array.from({ length: 5 }).map((_, i) => <div key={i} className="h-28 animate-pulse rounded-xl bg-slate-200 dark:bg-slate-800" />)}
              </div>
            ) : !projectId && needsProject ? (
              <section className={`${card} p-6`}>
                <EmptyState
                  title="No project yet"
                  subtitle="Create your first project to start receiving requirements."
                  action={<button onClick={() => setTab("projects")} className={`${primaryBtn} mt-4`}><Plus size={16} /> Create a project</button>}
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
                          <h2 className="text-xl font-bold sm:text-2xl">Welcome back, {managerName.split(" ")[0]}</h2>
                          <p className="mt-2 max-w-xl text-sm text-slate-500 dark:text-slate-400">
                            {projectName}{currentProject?.client ? ` · ${currentProject.client.name}` : " · no client linked yet"}. You have <b>{pendingReqs.length}</b> requirement{pendingReqs.length === 1 ? "" : "s"} to review
                            and <b>{pendingCRs.length}</b> change request{pendingCRs.length === 1 ? "" : "s"} waiting for a decision.
                          </p>
                          <div className="mt-5 flex flex-wrap gap-3">
                            <button onClick={() => setTab("requirements")} className={primaryBtn}>
                              <FileText size={16} /> Review requirements
                            </button>
                            {!currentProject?.client && (
                              <button onClick={() => setTab("projects")} className="inline-flex items-center gap-2 rounded-xl bg-white/10 px-4 py-2 text-sm font-semibold text-white ring-1 ring-white/30 transition hover:bg-white/20">
                                <Link2 size={16} /> Link a client
                              </button>
                            )}
                          </div>
                        </div>
                        <div className="flex items-center gap-4 rounded-lg bg-slate-50 p-4 dark:bg-slate-800">
                          <div className="flex h-24 w-24 items-center justify-center rounded-full" style={{ background: `conic-gradient(#2563eb ${stats.overall * 3.6}deg, rgba(148,163,184,.3) 0deg)` }}>
                            <div className="flex h-[76px] w-[76px] flex-col items-center justify-center rounded-full bg-slate-50 dark:bg-slate-800">
                              <span className="text-xl font-bold">{stats.overall}%</span>
                            </div>
                          </div>
                          <div>
                            <p className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">Project progress</p>
                            {progress?.project?.status && <p className="text-sm font-semibold">{progress.project.status}</p>}
                            {progress?.project?.endDate && <p className="text-xs text-slate-500 dark:text-slate-400">Due {dateOnly(progress.project.endDate)}</p>}
                          </div>
                        </div>
                      </div>
                    </motion.section>

                    <div className="grid grid-cols-2 gap-4 lg:grid-cols-3 xl:grid-cols-5">
                      {statCards.map((s, i) => {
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
                        <SectionTitle title="Developer Workload" subtitle="Open tasks in this project" />
                        {workloadChart.length === 0 ? (
                          <p className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">No developers in your team yet.</p>
                        ) : (
                          <div className="h-48">
                            <ResponsiveContainer width="100%" height="100%">
                              <BarChart data={workloadChart}>
                                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                                <XAxis dataKey="name" stroke={axisColor} fontSize={12} tickLine={false} axisLine={false} />
                                <YAxis allowDecimals={false} stroke={axisColor} fontSize={12} tickLine={false} axisLine={false} />
                                <Tooltip contentStyle={tooltipStyle} cursor={{ fill: "transparent" }} />
                                <Bar dataKey="open" name="Open tasks" radius={[8, 8, 0, 0]} maxBarSize={48} fill="#3b82f6" />
                              </BarChart>
                            </ResponsiveContainer>
                          </div>
                        )}
                      </motion.section>
                    </div>

                    <div className="grid gap-6 lg:grid-cols-2">
                      <motion.section custom={3} variants={fadeUp} initial="hidden" animate="show" className={`${card} p-5`}>
                        <SectionTitle
                          title="Awaiting Your Review"
                          right={<button className="flex items-center text-sm font-medium text-blue-600 hover:underline dark:text-blue-400" onClick={() => setTab("requirements")}>View all <ChevronRight size={16} /></button>}
                        />
                        {pendingReqs.length === 0 ? (
                          <p className="text-sm text-slate-500 dark:text-slate-400">Nothing to review.</p>
                        ) : (
                          <ul className="space-y-3">
                            {pendingReqs.map((r) => (
                              <li key={r._id} className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 p-3 dark:border-slate-800">
                                <div className="min-w-0">
                                  <p className="truncate text-sm font-semibold"><span className="text-blue-600 dark:text-blue-400">{reqLabel(r)}</span> · {r.title}</p>
                                  <p className="text-xs text-slate-400">{r.submittedOn || dateOnly(r.createdAt)}</p>
                                </div>
                                <div className="flex shrink-0 items-center gap-2">
                                  <PriorityBadge priority={r.priority} />
                                  <button onClick={() => openReq(r)} className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700">Review</button>
                                </div>
                              </li>
                            ))}
                          </ul>
                        )}
                      </motion.section>

                      <motion.section custom={4} variants={fadeUp} initial="hidden" animate="show" className={`${card} p-5`}>
                        <SectionTitle
                          title="Recent Activity"
                          right={<button className="flex items-center text-sm font-medium text-blue-600 hover:underline dark:text-blue-400" onClick={() => setTab("history")}>Full history <ChevronRight size={16} /></button>}
                        />
                        {activity.length === 0 ? (
                          <p className="text-sm text-slate-500 dark:text-slate-400">No activity yet.</p>
                        ) : (
                          <ul className="space-y-3">
                            {activity.slice(0, 5).map((h) => (
                              <li key={h._id} className="flex gap-3 text-sm">
                                <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-blue-600" />
                                <div>
                                  <p>{h.message}</p>
                                  <p className="text-xs text-slate-400">{formatDateTime(h.at)}</p>
                                </div>
                              </li>
                            ))}
                          </ul>
                        )}
                      </motion.section>
                    </div>
                  </>
                )}

                {/* ================= REQUIREMENTS ================= */}
                {tab === "requirements" && (
                  <section className={`${card} p-4 sm:p-5`}>
                    <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                      <SectionTitle title="Requirements" subtitle={`${requirements.length} requirements in ${projectName}`} />
                      <div className="flex flex-col gap-2 sm:flex-row">
                        <div className="relative">
                          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                          <input className={`${inputCls} pl-9`} placeholder="Search by ID or title…" value={search} onChange={(e) => setSearch(e.target.value)} />
                        </div>
                        <select className={inputCls} value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                          {["All", ...STATUSES].map((s) => <option key={s}>{s}</option>)}
                        </select>
                      </div>
                    </div>

                    {filtered.length === 0 ? (
                      <EmptyState title="No requirements found" subtitle="Try another filter, or wait for the client to submit requirements." />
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
                            {filtered.map((r, i) => (
                              <motion.tr key={r._id} custom={i} variants={fadeUp} initial="hidden" animate="show" className="transition hover:bg-blue-50/50 dark:hover:bg-slate-800/50">
                                <td className="px-3 py-3.5 font-bold text-blue-600 dark:text-blue-400">{reqLabel(r)}</td>
                                <td className="px-3 py-3.5 font-medium">{r.title}</td>
                                <td className="px-3 py-3.5 text-slate-500 dark:text-slate-400">{r.category || "General"}</td>
                                <td className="px-3 py-3.5"><PriorityBadge priority={r.priority} /></td>
                                <td className="px-3 py-3.5"><StatusBadge status={r.displayStatus} /></td>
                                <td className="px-3 py-3.5">
                                  {r.assignedTo ? <span className="flex items-center gap-2"><Avatar name={devName(r.assignedTo)} />{devName(r.assignedTo)}</span> : <span className="text-slate-400">—</span>}
                                </td>
                                <td className="px-3 py-3.5">
                                  <button className="font-semibold text-blue-600 hover:underline dark:text-blue-400" onClick={() => openReq(r)}>{r.status === "pending" ? "Review" : "View"}</button>
                                </td>
                              </motion.tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </section>
                )}

                {/* ================= CHANGE REQUESTS ================= */}
                {tab === "changes" && (
                  <section className={`${card} p-4 sm:p-5`}>
                    <SectionTitle title="Change Requests" subtitle="Every decision needs remarks and is saved in the history." />
                    {changeRequests.length === 0 ? (
                      <EmptyState title="No change requests" subtitle="The client hasn't raised any change requests on this project." />
                    ) : (
                      <ul className="space-y-3">
                        {changeRequests.map((c, i) => {
                          const req = requirements.find((r) => String(r._id) === String(c.requirementId));
                          return (
                            <motion.li key={c._id} custom={i} variants={fadeUp} initial="hidden" animate="show" className="rounded-xl border border-slate-200 p-4 dark:border-slate-800">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <p className="font-semibold"><span className="text-blue-600 dark:text-blue-400">{crLabel(c)}</span> · {c.title}</p>
                                <StatusBadge status={CR_LABEL[c.status]} />
                              </div>
                              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Against <span className="font-medium">{req ? `${reqLabel(req)} · ${req.title}` : "—"}</span> · {c.date || dateOnly(c.createdAt)}</p>
                              {c.description && <p className="mt-2 text-sm"><span className="font-semibold">Change:</span> {c.description}</p>}
                              <p className="mt-1 text-sm"><span className="font-semibold">Reason:</span> {c.reason}</p>
                              {c.status !== "pending" && c.pmRemarks && <p className="mt-1 text-sm text-slate-500 dark:text-slate-400"><span className="font-semibold">Your remarks:</span> {c.pmRemarks}</p>}
                              <div className="mt-3 flex justify-end">
                                <button onClick={() => openCR(c)} className={c.status === "pending" ? primaryBtn : ghostBtn}>{c.status === "pending" ? "Decide" : "View"}</button>
                              </div>
                            </motion.li>
                          );
                        })}
                      </ul>
                    )}
                  </section>
                )}

                {/* ================= TASKS ================= */}
                {tab === "tasks" && (
                  <section className="space-y-4">
                    <div className={`${card} flex flex-wrap items-center gap-3 p-4`}>
                      <label className="text-sm font-semibold">Developer</label>
                      <select className={`${inputCls} w-auto`} value={devFilter} onChange={(e) => setDevFilter(e.target.value)}>
                        <option value="All">Everyone</option>
                        {team.map((d) => <option key={d._id} value={d._id}>{d.name}</option>)}
                      </select>
                      <p className="text-xs text-slate-500 dark:text-slate-400">Developers move their own tasks; the client accepts finished work.</p>
                    </div>
                    <div className="grid gap-4 md:grid-cols-3 xl:grid-cols-5">
                      {TASK_COLUMNS.map((col) => {
                        const items = requirements.filter((r) => r.status === "approved" && r.taskStatus === col.key && (devFilter === "All" || String(r.assignedTo) === devFilter));
                        return (
                          <div key={col.key} className="rounded-xl bg-slate-100/80 p-3 dark:bg-slate-900/60">
                            <div className="mb-3 flex items-center gap-2 px-1">
                              <span className={`h-2.5 w-2.5 rounded-full ${col.dot}`} />
                              <h4 className="text-sm font-bold">{col.label}</h4>
                              <span className="ml-auto text-xs text-slate-500">{items.length}</span>
                            </div>
                            <div className="space-y-3">
                              {items.map((t) => {
                                const locked = ["ready-for-review", "completed"].includes(t.taskStatus);
                                return (
                                  <div key={t._id} className={`${card} p-3`}>
                                    <div className="mb-1 flex items-center justify-between">
                                      <span className="text-xs font-bold text-blue-600 dark:text-blue-400">{reqLabel(t)}</span>
                                      <PriorityBadge priority={t.priority} />
                                    </div>
                                    <button onClick={() => openReq(t)} className="mb-2 text-left text-sm font-semibold hover:text-blue-600 dark:hover:text-blue-400">{t.title}</button>
                                    {locked ? (
                                      <p className="flex items-center gap-2 text-xs text-slate-500"><Avatar name={devName(t.assignedTo)} size="h-6 w-6" text="text-[10px]" />{devName(t.assignedTo)}</p>
                                    ) : (
                                      <select value={t.assignedTo || ""} disabled={busy} onChange={(e) => e.target.value && assign(t, e.target.value)} className={`${inputCls} py-1.5 text-xs`}>
                                        <option value="">Unassigned</option>
                                        {activeTeam.map((d) => <option key={d._id} value={d._id}>{d.name}</option>)}
                                      </select>
                                    )}
                                  </div>
                                );
                              })}
                              {items.length === 0 && <p className="py-4 text-center text-xs text-slate-400">No tasks</p>}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </section>
                )}

                {/* ================= PROJECT PLAN (FR-6.2) ================= */}
                {tab === "plan" && (
                  <section className={`${card} p-4 sm:p-5`}>
                    <SectionTitle
                      title="Project Plan"
                      subtitle="Milestones with due dates. Progress comes from the linked requirements. The client can see this plan."
                      right={<button onClick={openNewMilestone} disabled={!projectId} className={primaryBtn}><Plus size={16} /> Add milestone</button>}
                    />
                    {milestones.length === 0 ? (
                      <EmptyState
                        title="No milestones yet"
                        subtitle="Break the project into milestones (e.g. Design, MVP, Launch) and link the requirements each one delivers."
                        action={<button onClick={openNewMilestone} disabled={!projectId} className={`${primaryBtn} mt-4`}><Flag size={16} /> Create the first milestone</button>}
                      />
                    ) : (
                      <MilestoneTimeline
                        milestones={milestones}
                        actions={(m) => (
                          <>
                            <select
                              aria-label={`Status of ${m.title}`}
                              value={m.status}
                              disabled={busy}
                              onChange={(e) => setMilestoneStatus(m, e.target.value)}
                              className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-900"
                            >
                              <option value="planned">Planned</option>
                              <option value="in-progress">In Progress</option>
                              <option value="completed">Completed</option>
                            </select>
                            <button onClick={() => openEditMilestone(m)} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-blue-600 dark:hover:bg-slate-800" aria-label={`Edit ${m.title}`}><Pencil size={15} /></button>
                            <button onClick={() => setMsDelete(m)} className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/10" aria-label={`Delete ${m.title}`}><Trash2 size={15} /></button>
                          </>
                        )}
                      />
                    )}
                  </section>
                )}

                {/* ================= TEAM ================= */}
                {tab === "team" && (
                  <>
                    <section className={`${card} p-5`}>
                      <SectionTitle title="Add a developer" subtitle="The developer must register first. Enter the email they registered with." />
                      <div className="flex flex-col gap-2 sm:flex-row">
                        <input type="email" className={inputCls} placeholder="developer@example.com" value={devEmail} onChange={(e) => setDevEmail(e.target.value)} />
                        <button onClick={addDeveloper} disabled={busy || !devEmail.trim()} className={`${primaryBtn} whitespace-nowrap`}><UserPlus size={16} /> Add developer</button>
                      </div>
                    </section>
                    <section className={`${card} p-5`}>
                      <SectionTitle title="My Team" subtitle={`${team.length} developer${team.length === 1 ? "" : "s"}`} />
                      {team.length === 0 ? (
                        <EmptyState title="No developers yet" subtitle="Add developers by email to assign them work." />
                      ) : (
                        <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                          {team.map((d) => {
                            const open = requirements.filter((r) => String(r.assignedTo) === String(d._id) && OPEN_TASKS.includes(r.taskStatus)).length;
                            return (
                              <li key={d._id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                                <div className="flex items-center gap-3">
                                  <Avatar name={d.name} size="h-10 w-10" text="text-sm" />
                                  <div>
                                    <p className="flex items-center gap-2 text-sm font-semibold">
                                      {d.name}
                                      <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${d.status === "active" ? "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-300" : "bg-rose-50 text-rose-600 dark:bg-rose-500/10 dark:text-rose-300"}`}>
                                        {d.status === "active" ? "Active" : "Inactive"}
                                      </span>
                                    </p>
                                    <p className="text-xs text-slate-500 dark:text-slate-400">{d.email} · {d.skills?.join(", ")}</p>
                                  </div>
                                </div>
                                <div className="flex items-center gap-3">
                                  <span className="rounded-full bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-600 dark:bg-blue-500/10 dark:text-blue-300">{open} open here</span>
                                  <button
                                    onClick={() => setDeveloperStatus(d, d.status === "active" ? "inactive" : "active")}
                                    disabled={busy}
                                    title={d.status === "active" ? "Inactive developers cannot log in or receive new tasks" : "Let this developer log in and receive tasks again"}
                                    className={ghostBtn}
                                  >
                                    {d.status === "active" ? "Deactivate" : "Activate"}
                                  </button>
                                  <button onClick={() => removeDeveloper(d)} disabled={busy} className={ghostBtn}>Remove</button>
                                </div>
                              </li>
                            );
                          })}
                        </ul>
                      )}
                    </section>
                  </>
                )}

                {/* ================= PROJECTS ================= */}
                {tab === "projects" && (
                  <div className="grid gap-6 lg:grid-cols-2">
                    <section className={`${card} p-5`}>
                      <SectionTitle title="My Projects" subtitle={`${projects.length} project${projects.length === 1 ? "" : "s"}`} />
                      {projects.length === 0 ? (
                        <EmptyState title="No projects yet" subtitle="Create your first project on the right." />
                      ) : (
                        <ul className="space-y-3">
                          {projects.map((p) => (
                            <li key={p._id} className={`rounded-xl border p-4 transition ${p._id === projectId ? "border-blue-300 bg-blue-50/50 dark:border-blue-500/40 dark:bg-blue-500/10" : "border-slate-200 dark:border-slate-800"}`}>
                              <div className="flex items-center justify-between gap-2">
                                <p className="font-semibold">{p.name}</p>
                                <div className="flex items-center gap-3 text-sm">
                                  {p._id === projectId ? <span className="text-xs font-semibold text-blue-600 dark:text-blue-400">Selected</span> : (
                                    <button onClick={() => setProjectId(p._id)} className="flex items-center gap-1 font-semibold text-blue-600 hover:underline dark:text-blue-400"><Eye size={14} /> Open</button>
                                  )}
                                  <button onClick={() => setToDelete(p)} className="flex items-center gap-1 font-semibold text-rose-500 hover:underline"><Trash2 size={14} /> Delete</button>
                                </div>
                              </div>
                              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                                {p.client ? `Client: ${p.client.name} (${p.client.email})` : "No client linked yet"} · {dateOnly(p.startDate)} to {dateOnly(p.endDate)}
                              </p>
                              <div className="mt-3 flex items-center gap-3">
                                <ProgressBar value={p.progress || 0} tone={p.progress === 100 ? "green" : "blue"} />
                                <span className="text-xs font-semibold text-slate-500">{p.progress || 0}%</span>
                              </div>
                            </li>
                          ))}
                        </ul>
                      )}
                    </section>

                    <div className="space-y-6">
                      <section className={`${card} p-5`}>
                        <SectionTitle title="Create a project" />
                        <div className="space-y-3">
                          <div><Label>Project name</Label><input className={inputCls} placeholder="e.g. BrightMart Website" value={projectForm.name} onChange={(e) => setProjectForm({ ...projectForm, name: e.target.value })} /></div>
                          <div><Label>Description</Label><textarea rows={3} className={inputCls} placeholder="What is this project about?" value={projectForm.description} onChange={(e) => setProjectForm({ ...projectForm, description: e.target.value })} /></div>
                          <div className="grid grid-cols-2 gap-3">
                            <div><Label>Start date</Label><input type="date" className={inputCls} value={projectForm.startDate} onChange={(e) => setProjectForm({ ...projectForm, startDate: e.target.value })} /></div>
                            <div><Label>End date</Label><input type="date" className={inputCls} value={projectForm.endDate} onChange={(e) => setProjectForm({ ...projectForm, endDate: e.target.value })} /></div>
                          </div>
                          <button
                            onClick={createProject}
                            disabled={busy || !projectForm.name.trim() || !projectForm.description.trim() || !projectForm.startDate || !projectForm.endDate}
                            className={primaryBtn}
                          >
                            <Plus size={16} /> Create project
                          </button>
                        </div>
                      </section>

                      {currentProject && !currentProject.client && (
                        <section className={`${card} p-5`}>
                          <SectionTitle title={`Link a client to ${currentProject.name}`} subtitle="The client must register first. After linking, they can submit requirements." />
                          <div className="flex flex-col gap-2 sm:flex-row">
                            <input type="email" className={inputCls} placeholder="client@example.com" value={clientEmail} onChange={(e) => setClientEmail(e.target.value)} />
                            <button onClick={linkClient} disabled={busy || !clientEmail.trim()} className={`${primaryBtn} whitespace-nowrap`}><Link2 size={16} /> Link client</button>
                          </div>
                        </section>
                      )}
                    </div>
                  </div>
                )}

                {/* ================= HISTORY ================= */}
                {tab === "history" && (
                  <section className={`${card} p-4 sm:p-5`}>
                    <SectionTitle
                      title="Project History"
                      subtitle="Read-only audit trail. Records cannot be edited."
                      right={
                        <div className="relative">
                          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                          <input className={`${inputCls} pl-9`} placeholder="Search history…" value={historyQuery} onChange={(e) => setHistoryQuery(e.target.value)} />
                        </div>
                      }
                    />
                    {activity.length === 0 ? (
                      <EmptyState title="No history yet" subtitle="Actions on this project will appear here." />
                    ) : (
                      <ol className="relative ml-2 border-l-2 border-blue-100 dark:border-slate-700">
                        {activity
                          .filter((h) => `${h.message} ${h.actorName}`.toLowerCase().includes(historyQuery.toLowerCase()))
                          .map((h) => (
                            <li key={h._id} className="mb-5 ml-5">
                              <span className="absolute -left-[7px] mt-1.5 h-3 w-3 rounded-full border-2 border-white bg-blue-600 dark:border-slate-900" />
                              <p className="text-sm">{h.message}</p>
                              <p className="text-xs text-slate-400">{h.actorName || "System"} — {formatDateTime(h.at)}</p>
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
                      <Avatar name={managerName} size="h-20 w-20" text="text-2xl" />
                      <div>
                        <h2 className="text-lg font-bold">{managerName}</h2>
                        <p className="text-sm text-slate-500 dark:text-slate-400">{manager?.designation || "Project Manager"}{manager?.department ? ` · ${manager.department}` : ""}</p>
                      </div>
                    </div>
                    <dl className="mt-6 grid gap-4 text-sm sm:grid-cols-2">
                      <div><dt className="text-xs text-slate-400">Email</dt><dd className="font-medium">{manager?.email || "—"}</dd></div>
                      <div><dt className="text-xs text-slate-400">Phone</dt><dd className="font-medium">{manager?.phNumber || "—"}</dd></div>
                      <div><dt className="text-xs text-slate-400">Projects</dt><dd className="font-medium">{projects.length}</dd></div>
                      <div><dt className="text-xs text-slate-400">Team size</dt><dd className="font-medium">{team.length}</dd></div>
                      <div><dt className="text-xs text-slate-400">Member since</dt><dd className="font-medium">{dateOnly(manager?.createdAt) || "—"}</dd></div>
                      <div><dt className="text-xs text-slate-400">Last login</dt><dd className="font-medium">{formatDateTime(manager?.lastLogin) || "—"}</dd></div>
                    </dl>
                  </section>
                )}
                {tab === "profile" && manager && (
                  <EditProfileCard
                    initial={manager}
                    endpoint="pm/update-profile"
                    responseKey="manager"
                    onSaved={saveProfile}
                    fields={[
                      { name: "name", label: "Full name", required: true },
                      { name: "phNumber", label: "Phone number", required: true },
                      { name: "designation", label: "Designation", placeholder: "Project Manager" },
                      { name: "department", label: "Department" },
                    ]}
                  />
                )}
                {tab === "profile" && <ChangePasswordCard endpoint="pm/change-password" />}
                {tab === "profile" && <AppearanceCard dark={dark} onChange={setTheme} />}
              </motion.div>
            </AnimatePresence>
            )}
          </main>
        </div>

        {/* ---------------- MODALS ---------------- */}
        <AnimatePresence>
          {activeReq && (
            <Modal title={`${reqLabel(activeReq)} · Details`} onClose={closeReq}>
              <h4 className="text-base font-bold">{activeReq.title}</h4>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <StatusBadge status={activeReq.displayStatus} />
                <PriorityBadge priority={activeReq.priority} />
                <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">{activeReq.category || "General"}</span>
              </div>
              <p className="mt-3 whitespace-pre-line text-sm text-slate-600 dark:text-slate-300">{activeReq.description}</p>

              <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
                <div><dt className="text-xs text-slate-400">Submitted</dt><dd className="font-medium">{activeReq.submittedOn || dateOnly(activeReq.createdAt)}</dd></div>
                <div>
                  <dt className="text-xs text-slate-400">Assigned to</dt>
                  <dd className="flex items-center gap-2 font-medium">{activeReq.assignedTo ? <><Avatar name={devName(activeReq.assignedTo)} />{devName(activeReq.assignedTo)}</> : "Not assigned yet"}</dd>
                </div>
              </dl>

              {activeReq.clarificationReply && <InfoBox tone="orange"><b>Client's answer:</b> {activeReq.clarificationReply}</InfoBox>}
              {activeReq.pmRemarks && <InfoBox><b>Your remarks:</b> {activeReq.pmRemarks}</InfoBox>}
              {activeReq.reworkReason && activeReq.taskStatus === "in-progress" && <InfoBox tone="amber"><b>Client asked for rework:</b> {activeReq.reworkReason}</InfoBox>}
              {activeReq.status === "clarification" && <InfoBox tone="orange">Waiting for the client to answer your question.</InfoBox>}

              {activeReq.status === "pending" && (
                <div className="mt-4 space-y-3 rounded-xl border border-slate-200 p-4 dark:border-slate-800">
                  <div>
                    <Label>Assign to developer <span className="font-normal text-slate-400">(optional, when approving)</span></Label>
                    <select className={inputCls} value={assignTo} onChange={(e) => setAssignTo(e.target.value)}>
                      <option value="">Assign later</option>
                      {activeTeam.map((d) => <option key={d._id} value={d._id}>{d.name} ({d.skills?.join(", ")})</option>)}
                    </select>
                  </div>
                  <div>
                    <Label>Remarks <span className="font-normal text-slate-400">(needed to reject or ask for clarification)</span></Label>
                    <textarea rows={3} className={inputCls} placeholder="Write your remarks for the client…" value={remarks} onChange={(e) => setRemarks(e.target.value)} />
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button disabled={busy} onClick={() => reviewRequirement("approve")} className={solidBtn("bg-emerald-600 hover:bg-emerald-700")}>{assignTo ? "Approve and Assign" : "Approve"}</button>
                    <button disabled={busy || !remarks.trim()} onClick={() => reviewRequirement("clarification")} className={solidBtn("bg-orange-500 hover:bg-orange-600")}>Ask Clarification</button>
                    <button disabled={busy || !remarks.trim()} onClick={() => reviewRequirement("reject")} className={solidBtn("bg-rose-600 hover:bg-rose-700")}>Reject</button>
                  </div>
                </div>
              )}

              {activeReq.status === "approved" && !["ready-for-review", "completed"].includes(activeReq.taskStatus) && (
                <div className="mt-4 rounded-xl border border-slate-200 p-4 dark:border-slate-800">
                  <Label>{activeReq.assignedTo ? "Reassign to" : "Assign to developer"}</Label>
                  <div className="flex gap-2">
                    <select className={inputCls} value={assignTo} onChange={(e) => setAssignTo(e.target.value)}>
                      <option value="">Select developer</option>
                      {activeTeam.map((d) => <option key={d._id} value={d._id}>{d.name}</option>)}
                    </select>
                    <button disabled={busy || !assignTo} onClick={async () => { if (await assign(activeReq, assignTo)) closeReq(); }} className={primaryBtn}>Assign</button>
                  </div>
                  {activeTeam.length === 0 && <p className="mt-2 text-xs text-slate-500">Add developers in My Team first.</p>}
                </div>
              )}

              <h5 className="mb-2 mt-5 text-sm font-bold">History</h5>
              {(activeReq.history || []).length === 0 ? (
                <p className="text-sm text-slate-500 dark:text-slate-400">No history yet.</p>
              ) : (
                <ol className="relative ml-2 border-l-2 border-blue-100 dark:border-slate-700">
                  {activeReq.history.map((h, i) => (
                    <li key={i} className="mb-3 ml-4">
                      <span className="absolute -left-[6px] mt-1.5 h-2.5 w-2.5 rounded-full bg-blue-600" />
                      <p className="text-sm">{h.text}</p>
                      <p className="text-xs text-slate-400">{formatDateTime(h.at) || h.date}</p>
                    </li>
                  ))}
                </ol>
              )}

              <Comments projectId={projectId} reqId={activeReq._id} notify={showToast} version={dataVersion} />
            </Modal>
          )}

          {activeCR && (
            <Modal title={`${crLabel(activeCR)} · Change Request`} onClose={() => setActiveCRId(null)}>
              {(() => {
                const req = requirements.find((r) => String(r._id) === String(activeCR.requirementId));
                return (
                  <>
                    <h4 className="text-base font-bold">{activeCR.title}</h4>
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      <StatusBadge status={CR_LABEL[activeCR.status]} />
                      <span className="text-xs text-slate-400">{activeCR.date || dateOnly(activeCR.createdAt)}</span>
                    </div>
                    {req && <p className="mt-3 rounded-xl bg-slate-50 p-3 text-sm text-slate-600 dark:bg-slate-800 dark:text-slate-300">{reqLabel(req)} · {req.title}</p>}
                    {activeCR.description && <InfoBox><b>Description of the change:</b> {activeCR.description}</InfoBox>}
                    <InfoBox><b>Reason:</b> {activeCR.reason}</InfoBox>
                    {activeCR.newTitle && <InfoBox><b>Proposed new title:</b> {activeCR.newTitle}</InfoBox>}
                    {activeCR.newDescription && <InfoBox><b>Proposed new description:</b> {activeCR.newDescription}</InfoBox>}
                    {activeCR.status === "pending" ? (
                      <div className="mt-4">
                        <Label>Decision remarks <span className="font-normal text-slate-400">(required)</span></Label>
                        <textarea rows={3} className={inputCls} value={crRemarks} onChange={(e) => setCrRemarks(e.target.value)} />
                        <div className="mt-3 flex gap-2">
                          <button disabled={busy || !crRemarks.trim()} onClick={() => decideChange("approve")} className={solidBtn("bg-emerald-600 hover:bg-emerald-700")}>Approve Change</button>
                          <button disabled={busy || !crRemarks.trim()} onClick={() => decideChange("reject")} className={solidBtn("bg-rose-600 hover:bg-rose-700")}>Reject Change</button>
                        </div>
                        <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">Approving updates the requirement and sends finished work back to the developer.</p>
                      </div>
                    ) : (
                      <InfoBox tone={activeCR.status === "approved" ? "slate" : "rose"}><b>Your decision:</b> {activeCR.pmRemarks}</InfoBox>
                    )}
                  </>
                );
              })()}
            </Modal>
          )}

          {msForm && (
            <Modal title={msForm._id ? "Edit milestone" : "Add milestone"} onClose={() => setMsForm(null)}>
              <form onSubmit={saveMilestone} className="space-y-4">
                <div>
                  <Label>Title</Label>
                  <input required maxLength={200} className={inputCls} placeholder="e.g. MVP release" value={msForm.title} onChange={(e) => setMsForm({ ...msForm, title: e.target.value })} />
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <Label>Due date</Label>
                    <input required type="date" className={inputCls} value={msForm.dueDate} onChange={(e) => setMsForm({ ...msForm, dueDate: e.target.value })} />
                  </div>
                  <div>
                    <Label>Status</Label>
                    <select className={inputCls} value={msForm.status} onChange={(e) => setMsForm({ ...msForm, status: e.target.value })}>
                      <option value="planned">Planned</option>
                      <option value="in-progress">In Progress</option>
                      <option value="completed">Completed</option>
                    </select>
                  </div>
                </div>
                <div>
                  <Label>Description <span className="font-normal text-slate-400">(optional)</span></Label>
                  <textarea rows={2} maxLength={2000} className={inputCls} placeholder="What will be delivered at this point?" value={msForm.description} onChange={(e) => setMsForm({ ...msForm, description: e.target.value })} />
                </div>
                <div>
                  <Label>Requirements in this milestone <span className="font-normal text-slate-400">({msForm.requirements.length} selected)</span></Label>
                  {requirements.filter((x) => x.status !== "rejected").length === 0 ? (
                    <p className="rounded-xl bg-slate-50 p-3 text-sm text-slate-500 dark:bg-slate-800 dark:text-slate-400">No requirements yet. You can link them later.</p>
                  ) : (
                    <ul className="max-h-48 space-y-1 overflow-y-auto rounded-xl border border-slate-200 p-2 dark:border-slate-700">
                      {requirements.filter((x) => x.status !== "rejected").map((x) => (
                        <li key={x._id}>
                          <label className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-slate-50 dark:hover:bg-slate-800">
                            <input type="checkbox" className="h-4 w-4 accent-blue-600" checked={msForm.requirements.includes(x._id)} onChange={() => toggleMsRequirement(x._id)} />
                            <span className="font-semibold text-blue-600 dark:text-blue-400">{reqLabel(x)}</span>
                            <span className="truncate">{x.title}</span>
                            <span className="ml-auto shrink-0 text-xs text-slate-400">{x.displayStatus}</span>
                          </label>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
                <div className="flex justify-end gap-2 pt-1">
                  <button type="button" onClick={() => setMsForm(null)} className={ghostBtn}>Cancel</button>
                  <button type="submit" disabled={busy} className={primaryBtn}>{busy ? "Saving…" : msForm._id ? "Save changes" : "Add milestone"}</button>
                </div>
              </form>
            </Modal>
          )}

          {msDelete && (
            <Modal title="Delete milestone?" onClose={() => setMsDelete(null)}>
              <p className="text-sm">Remove <b>{msDelete.title}</b> from the project plan? The linked requirements are not affected.</p>
              <div className="mt-5 flex justify-end gap-2">
                <button onClick={() => setMsDelete(null)} className={ghostBtn}>Cancel</button>
                <button disabled={busy} onClick={deleteMilestone} className={solidBtn("bg-rose-600 hover:bg-rose-700")}>
                  <Trash2 size={15} /> {busy ? "Deleting…" : "Delete milestone"}
                </button>
              </div>
            </Modal>
          )}

          {toDelete && (
            <Modal title="Delete project?" onClose={() => setToDelete(null)}>
              <div className="flex gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-rose-50 text-rose-600 dark:bg-rose-500/10"><AlertTriangle size={20} /></div>
                <div>
                  <p className="text-sm">You are about to permanently delete <b>{toDelete.name}</b>.</p>
                  <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-slate-600 dark:text-slate-300">
                    <li>All its requirements, change requests, comments and history will be deleted.</li>
                    <li>{toDelete.client ? `${toDelete.client.name} will no longer have a project.` : "No client is linked to it."}</li>
                    <li>This cannot be undone.</li>
                  </ul>
                </div>
              </div>
              <div className="mt-5 flex justify-end gap-2">
                <button onClick={() => setToDelete(null)} className={ghostBtn}>Cancel</button>
                <button disabled={busy} onClick={deleteProject} className={solidBtn("bg-rose-600 hover:bg-rose-700")}>
                  <Trash2 size={15} /> {busy ? "Deleting…" : "Yes, delete project"}
                </button>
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