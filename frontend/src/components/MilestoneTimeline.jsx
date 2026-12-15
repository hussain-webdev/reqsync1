import React from "react";
import { motion } from "framer-motion";
import { CalendarDays, CheckCircle2, Flag, AlertTriangle } from "lucide-react";

const STATUS = {
  planned: { label: "Planned", cls: "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300" },
  "in-progress": { label: "In Progress", cls: "bg-blue-50 text-blue-600 dark:bg-blue-500/10 dark:text-blue-300" },
  completed: { label: "Completed", cls: "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-300" },
};

const formatDate = (d) =>
  d ? new Date(`${d}T00:00:00`).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) : "—";

const daysLeft = (d) => Math.round((new Date(`${d}T00:00:00`) - new Date(new Date().toDateString())) / 86400000);

/**
 * Project plan as a vertical timeline.
 *   milestones   from the API (already sorted by due date)
 *   actions(m)   optional buttons for each milestone (PM only)
 *   showProject  show the project name (developer view)
 *   compact      hide descriptions and linked requirements
 */
export default function MilestoneTimeline({ milestones, actions, showProject = false, compact = false }) {
  return (
    <ol className="relative ml-3 border-l-2 border-blue-100 dark:border-slate-700">
      {milestones.map((m, i) => {
        const st = STATUS[m.status] || STATUS.planned;
        const left = daysLeft(m.dueDate);
        const done = m.status === "completed";
        return (
          <motion.li
            key={m._id}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.04 }}
            className="relative mb-5 ml-6 last:mb-0"
          >
            <span
              className={`absolute -left-[37px] top-3 flex h-6 w-6 items-center justify-center rounded-full border-2 border-white dark:border-slate-900 ${
                done ? "bg-emerald-500 text-white" : m.overdue ? "bg-rose-500 text-white" : "bg-blue-600 text-white"
              }`}
            >
              {done ? <CheckCircle2 size={13} /> : m.overdue ? <AlertTriangle size={12} /> : <Flag size={12} />}
            </span>

            <div className="rounded-xl border border-slate-200 p-4 dark:border-slate-800">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-semibold">{m.title}</p>
                  <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-slate-500 dark:text-slate-400">
                    {showProject && m.projectName && <span className="font-medium text-blue-600 dark:text-blue-400">{m.projectName}</span>}
                    <span className="flex items-center gap-1"><CalendarDays size={12} /> Due {formatDate(m.dueDate)}</span>
                    {!done && (
                      <span className={m.overdue ? "font-semibold text-rose-500" : ""}>
                        {m.overdue ? `${Math.abs(left)} day${Math.abs(left) === 1 ? "" : "s"} overdue` : left === 0 ? "due today" : `${left} day${left === 1 ? "" : "s"} left`}
                      </span>
                    )}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {actions ? actions(m) : <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${st.cls}`}>{st.label}</span>}
                </div>
              </div>

              {!compact && m.description && <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">{m.description}</p>}

              <div className="mt-3 flex items-center gap-3">
                <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${m.progress}%` }}
                    transition={{ duration: 0.8, ease: "easeOut" }}
                    className={`h-full rounded-full ${done ? "bg-emerald-500" : "bg-blue-600"}`}
                  />
                </div>
                <span className="w-10 text-right text-xs font-bold">{m.progress}%</span>
              </div>

              {!compact && m.requirements?.length > 0 && (
                <ul className="mt-3 flex flex-wrap gap-1.5">
                  {m.requirements.map((r) => (
                    <li
                      key={r._id}
                      title={`${r.title} · ${r.progress}%`}
                      className={`rounded-md px-2 py-0.5 text-xs font-semibold ${
                        r.progress === 100
                          ? "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-300"
                          : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                      }`}
                    >
                      {r.reqId} · {r.title}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </motion.li>
        );
      })}
    </ol>
  );
}