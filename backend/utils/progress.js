import { REQUIREMENT_STATUS, TASK_STATUS } from "../constants/status.js"

// One progress calculation for the whole system (client, PM and project list all agree).
// Only approved requirements count. Each one contributes by how far its work has gone.
const STAGE_PERCENT = {
  [TASK_STATUS.NOT_ASSIGNED]: 0,
  [TASK_STATUS.ASSIGNED]: 0,
  [TASK_STATUS.IN_PROGRESS]: 50,
  [TASK_STATUS.READY_FOR_REVIEW]: 75,
  [TASK_STATUS.COMPLETED]: 100,
}

export const requirementProgress = (r) =>
  r.status === REQUIREMENT_STATUS.APPROVED ? STAGE_PERCENT[r.taskStatus] ?? 0 : 0

export const computeProgress = (project) => {
  const reqs = project.requirements || []
  const crs = project.changeRequests || []
  const byStatus = (s) => reqs.filter((r) => r.status === s)
  const approved = byStatus(REQUIREMENT_STATUS.APPROVED)
  const byTask = (t) => approved.filter((r) => r.taskStatus === t).length

  const overallProgress =
    approved.length === 0
      ? 0
      : Math.round(approved.reduce((sum, r) => sum + requirementProgress(r), 0) / approved.length)

  return {
    overallProgress,
    requirements: {
      total: reqs.length,
      pending: byStatus(REQUIREMENT_STATUS.PENDING).length,
      clarification: byStatus(REQUIREMENT_STATUS.CLARIFICATION).length,
      approved: approved.length,
      rejected: byStatus(REQUIREMENT_STATUS.REJECTED).length,
    },
    tasks: {
      notAssigned: byTask(TASK_STATUS.NOT_ASSIGNED),
      assigned: byTask(TASK_STATUS.ASSIGNED),
      inProgress: byTask(TASK_STATUS.IN_PROGRESS),
      readyForReview: byTask(TASK_STATUS.READY_FOR_REVIEW),
      completed: byTask(TASK_STATUS.COMPLETED),
    },
    changeRequests: {
      total: crs.length,
      pending: crs.filter((c) => c.status === "pending").length,
    },
  }
}

// Call before project.save() whenever a requirement changes, so the stored
// progress and status stay correct without GET requests writing to the database.
export const refreshProjectProgress = (project) => {
  const { overallProgress, requirements, tasks } = computeProgress(project)
  project.progress = overallProgress

  const allDone = requirements.approved > 0 && tasks.completed === requirements.approved
  if (allDone) project.status = "Completed"
  else if (requirements.approved > 0) project.status = "In Progress"
  else if (project.status === "Completed") project.status = "In Progress"
}

// ---------- Milestones (FR-6.2) ----------
// A milestone's progress is the average progress of the requirements linked to it
// (rejected ones are ignored). With no linked requirements it is 0 or 100 by its status.
export const milestoneView = (project, m) => {
  const linked = project.requirements.filter(
    (r) => m.requirements.some((id) => String(id) === String(r._id)) && r.status !== REQUIREMENT_STATUS.REJECTED,
  )
  let progress
  if (m.status === "completed") progress = 100
  else if (linked.length === 0) progress = 0
  else progress = Math.round(linked.reduce((sum, r) => sum + requirementProgress(r), 0) / linked.length)

  const todayStr = new Date().toISOString().slice(0, 10)
  return {
    _id: m._id,
    title: m.title,
    description: m.description,
    dueDate: m.dueDate,
    status: m.status,
    completedAt: m.completedAt,
    progress,
    overdue: m.status !== "completed" && m.dueDate < todayStr,
    requirements: linked.map((r) => ({
      _id: r._id,
      reqId: r.reqId,
      title: r.title,
      taskStatus: r.taskStatus,
      progress: requirementProgress(r),
    })),
  }
}

export const milestoneList = (project) =>
  [...(project.milestones || [])]
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
    .map((m) => milestoneView(project, m))