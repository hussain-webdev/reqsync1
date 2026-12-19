import counterModel from "../models/counterModel.js"
import { clientStatusLabel, changeRequestLabel } from "../constants/status.js"
import { requirementProgress } from "./progress.js"
import { logActivity } from "./activity.js"
import { notFound } from "./httpError.js"
import { text } from "./validate.js"

// Find a requirement by its Mongo _id or its REQ- number
export const findRequirement = (project, requirementId) => {
  const id = String(requirementId)
  const found = project.requirements.find((r) => String(r._id) === id || r.reqId === id)
  if (!found) throw notFound("Requirement not found")
  return found
}

export const findChangeRequest = (project, crId) => {
  const id = String(crId)
  const found = project.changeRequests.find((c) => String(c._id) === id || c.crId === id)
  if (!found) throw notFound("Change request not found")
  return found
}

// Atomic counters, so two requests at the same time never get the same number
const nextNumber = async (projectId, kind) => {
  const counter = await counterModel.findOneAndUpdate(
    { _id: `${projectId}:${kind}` },
    { $inc: { seq: 1 } },
    { upsert: true, returnDocument: "after" },
  )
  return counter.seq
}
export const nextReqId = async (projectId) => `REQ-${100 + (await nextNumber(projectId, "req"))}`
export const nextCrId = async (projectId) => `CR-${200 + (await nextNumber(projectId, "cr"))}`

// The activity-log entries about one requirement, oldest first (shown as its History)
export const historyFor = (project, requirement) =>
  project.activity
    .filter((e) => String(e.requirementId) === String(requirement._id))
    .sort((a, b) => new Date(a.at) - new Date(b.at))
    .map((e) => ({
      date: new Date(e.at).toISOString().slice(0, 10),
      at: e.at,
      text: e.message,
      by: e.actorName,
      role: e.actorRole,
    }))

// The requirement as the client frontend expects it (status as a readable label)
export const toClientRequirement = (project, r) => ({
  _id: r._id,
  reqId: r.reqId,
  id: r.reqId || String(r._id),
  title: r.title,
  description: r.description,
  category: r.category,
  priority: r.priority,
  status: clientStatusLabel(r),
  progress: requirementProgress(r),
  assignedTo: r.assignedTo,
  pmRemarks: r.pmRemarks,
  clarification: r.clarification,
  clarificationReply: r.clarificationReply,
  reworkReason: r.reworkReason,
  submittedOn: r.submittedOn,
  createdAt: r.createdAt,
  updatedAt: r.updatedAt,
  commentCount: r.comments.length,
  history: historyFor(project, r),
})

export const toClientChangeRequest = (project, cr) => {
  const requirement = project.requirements.find((r) => String(r._id) === String(cr.requirementId))
  const status = changeRequestLabel(cr.status)
  return {
    _id: cr._id,
    crId: cr.crId,
    id: cr.crId || String(cr._id),
    requirement: cr.requirementId,
    requirementId: cr.requirementId,
    reqId: requirement?.reqId || null,
    requirementTitle: requirement?.title || null,
    title: cr.title,
    description: cr.description,
    reason: cr.reason,
    newTitle: cr.newTitle,
    newDescription: cr.newDescription,
    status,
    decision: cr.status === "pending" ? null : status,
    pmRemarks: cr.pmRemarks,
    date: cr.date,
    decidedAt: cr.decidedAt,
  }
}

// ---------- Comments (FR-1.9, UC-07), shared by all three roles ----------

export const listComments = (requirement) =>
  requirement.comments.map((c) => ({
    _id: c._id,
    authorRole: c.authorRole,
    authorName: c.authorName,
    text: c.text,
    createdAt: c.createdAt,
  }))

export const addComment = (project, requirement, actor, body) => {
  const message = text(body?.text ?? body?.comment ?? body?.message, "Comment", { max: 2000 })
  requirement.comments.push({
    authorRole: actor.role,
    authorId: actor.id,
    authorName: actor.name,
    text: message,
  })
  logActivity(project, actor, "comment.added", `${actor.name} commented on ${requirement.reqId || requirement.title}`, {
    requirementId: requirement._id,
  })
  return requirement.comments[requirement.comments.length - 1]
}