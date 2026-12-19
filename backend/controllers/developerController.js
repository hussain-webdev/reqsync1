import bcrypt from "bcryptjs"
import developerModel from "../models/developerModel.js"
import projectModel from "../models/projectModel.js"
import { generateToken } from "../utils/token.js"
import { text, email as emailField, password as passwordField, objectId, stringList } from "../utils/validate.js"
import { badRequest, forbidden, notFound, unauthorized } from "../utils/httpError.js"
import { logActivity } from "../utils/activity.js"
import { refreshProjectProgress, milestoneView } from "../utils/progress.js"
import { notify } from "../utils/notify.js"
import { changePasswordHandler } from "../utils/account.js"
import { listComments, addComment } from "../utils/requirements.js"
import { TASK_STATUS, DEVELOPER_TRANSITIONS, clientStatusLabel } from "../constants/status.js"

const developerPayload = (d) => ({
  _id: d._id,
  name: d.name,
  email: d.email,
  phoneNumber: d.phoneNumber,
  skills: d.skills,
  status: d.status,
})

const isMine = (requirement, developerId) => String(requirement.assignedTo) === String(developerId)

// All projects with at least one requirement assigned to this developer
const myProjects = (developerId) => projectModel.find({ "requirements.assignedTo": developerId })

// A project + requirement that is assigned to this developer, or 404
const getMyTask = async (projectId, reqId, developerId) => {
  objectId(projectId, "project ID")
  const project = await projectModel.findById(projectId)
  if (!project) throw notFound("Assigned requirement not found")
  const requirement = project.requirements.find(
    (r) => (String(r._id) === String(reqId) || r.reqId === reqId) && isMine(r, developerId),
  )
  if (!requirement) throw notFound("Assigned requirement not found")
  return { project, requirement }
}

const taskView = (project, r) => ({
  projectId: project._id,
  projectName: project.name,
  requirementId: r._id,
  reqId: r.reqId,
  title: r.title,
  description: r.description,
  priority: r.priority,
  category: r.category,
  status: r.status,
  taskStatus: r.taskStatus,
  displayStatus: clientStatusLabel(r),
  pmRemarks: r.pmRemarks,
  reworkReason: r.reworkReason,
  commentCount: r.comments.length,
  updatedAt: r.updatedAt,
})

// ==================== AUTH ====================

// POST /register   body: { name, email, password, phoneNumber, skills: [] }
export const registerDeveloper = async (req, res) => {
  const name = text(req.body.name, "Name", { max: 100 })
  const email = emailField(req.body.email)
  const password = passwordField(req.body.password)
  const phoneNumber = text(req.body.phoneNumber, "Phone number", { max: 20 })
  const skills = stringList(req.body.skills, "skills")

  if (await developerModel.exists({ email })) {
    throw badRequest("Unable to register with these details")
  }

  const developer = await developerModel.create({
    name,
    email,
    password: await bcrypt.hash(password, 10),
    phoneNumber,
    skills,
    status: "active",
  })

  res.status(201).json({
    success: true,
    message: "Developer registered successfully",
    token: generateToken(developer._id, "developer"),
    developer: developerPayload(developer),
  })
}

// POST /login
export const loginDeveloper = async (req, res) => {
  const { email, password } = req.body
  if (typeof email !== "string" || typeof password !== "string" || !email || !password) {
    throw badRequest("Email and password are required")
  }

  const developer = await developerModel.findOne({ email: email.trim().toLowerCase() }).select("+password")
  if (!developer || !(await bcrypt.compare(password, developer.password))) {
    throw unauthorized("Invalid email or password")
  }
  if (developer.status !== "active") throw forbidden("Account is inactive")

  res.json({
    success: true,
    message: "Login successful",
    token: generateToken(developer._id, "developer"),
    developer: developerPayload(developer),
  })
}

// ==================== PROFILE ====================

// GET /profile
export const getDeveloperProfile = async (req, res) => {
  res.json({ success: true, developer: developerPayload(req.developer) })
}

// PUT /profile   body: { name?, phoneNumber?, skills?: [] }   (email cannot be changed here)
export const updateDeveloperProfile = async (req, res) => {
  const updates = {}
  if (req.body.name !== undefined) updates.name = text(req.body.name, "Name", { max: 100 })
  if (req.body.phoneNumber !== undefined) updates.phoneNumber = text(req.body.phoneNumber, "Phone number", { max: 20 })
  if (req.body.skills !== undefined) updates.skills = stringList(req.body.skills, "skills")
  if (Object.keys(updates).length === 0) throw badRequest("Nothing to update")

  await developerModel.updateOne({ _id: req.developer._id }, updates, { runValidators: true })
  const developer = await developerModel.findById(req.developer._id)
  res.json({ success: true, message: "Profile updated", developer: developerPayload(developer) })
}

// PUT /change-password   body: { currentPassword, newPassword }
export const changeDeveloperPassword = changePasswordHandler(developerModel, "developer")

// ==================== TASKS ====================

// GET /my-tasks
export const getMyTasks = async (req, res) => {
  const devId = req.developer._id
  const projects = await myProjects(devId)
  const tasks = projects.flatMap((p) => p.requirements.filter((r) => isMine(r, devId)).map((r) => taskView(p, r)))
  res.json({ success: true, tasks })
}

// GET /project/:projectId/task/:reqId
export const getTaskDetails = async (req, res) => {
  const { project, requirement } = await getMyTask(req.params.projectId, req.params.reqId, req.developer._id)
  res.json({ success: true, task: taskView(project, requirement) })
}

// PUT /project/:projectId/task/:reqId/status   body: { taskStatus }   (UC-05, FR-4.3)
// Allowed: "in-progress" or "ready-for-review". "completed" is accepted from the old
// frontend and treated as "ready-for-review": only the client can mark work Completed.
export const updateTaskStatus = async (req, res) => {
  let target = req.body.taskStatus
  if (target === TASK_STATUS.COMPLETED) target = TASK_STATUS.READY_FOR_REVIEW
  if (![TASK_STATUS.IN_PROGRESS, TASK_STATUS.READY_FOR_REVIEW].includes(target)) {
    throw badRequest("Task status must be in-progress or ready-for-review")
  }

  const { project, requirement } = await getMyTask(req.params.projectId, req.params.reqId, req.developer._id)
  const allowed = DEVELOPER_TRANSITIONS[requirement.taskStatus] || []
  if (!allowed.includes(target)) {
    const reasons = {
      [TASK_STATUS.READY_FOR_REVIEW]: "This work is waiting for the client's review",
      [TASK_STATUS.COMPLETED]: "Completed requirements cannot be changed",
    }
    throw badRequest(reasons[requirement.taskStatus] || `Cannot move from ${requirement.taskStatus} to ${target}`)
  }

  requirement.taskStatus = target
  const label = requirement.reqId || requirement.title
  logActivity(
    project,
    req.user,
    `task.${target}`,
    target === TASK_STATUS.READY_FOR_REVIEW
      ? `${req.user.name} submitted ${label} for client review`
      : `${req.user.name} started work on ${label}`,
    { requirementId: requirement._id },
  )
  refreshProjectProgress(project)
  await project.save()
  if (target === TASK_STATUS.READY_FOR_REVIEW) {
    await notify(project, req.user, {
      to: ["client", "pm"],
      kind: "requirement",
      requirement,
      message: `${label} "${requirement.title}" is ready for your review`,
    })
  } else {
    await notify(project, req.user, {
      to: ["pm"],
      kind: "task",
      requirement,
      message: `${req.user.name} started work on ${label}`,
    })
  }

  res.json({ success: true, message: "Task status updated successfully", taskStatus: requirement.taskStatus })
}

// ==================== PROGRESS & ACTIVITY ====================

// GET /progress
export const getDeveloperProgress = async (req, res) => {
  const devId = req.developer._id
  const projects = await myProjects(devId)
  const mine = projects.flatMap((p) => p.requirements.filter((r) => isMine(r, devId)))
  const count = (s) => mine.filter((r) => r.taskStatus === s).length

  const total = mine.length
  const completed = count(TASK_STATUS.COMPLETED)
  res.json({
    success: true,
    total,
    assigned: count(TASK_STATUS.ASSIGNED),
    inProgress: count(TASK_STATUS.IN_PROGRESS),
    readyForReview: count(TASK_STATUS.READY_FOR_REVIEW),
    completed,
    percentage: total === 0 ? 0 : Math.round((completed / total) * 100),
  })
}

// Activity entries about this developer's requirements, newest first
const myActivity = async (developerId) => {
  const projects = await myProjects(developerId)
  const entries = []
  for (const p of projects) {
    const mineIds = new Set(p.requirements.filter((r) => isMine(r, developerId)).map((r) => String(r._id)))
    for (const e of p.activity) {
      if (String(e.actorId) === String(developerId) || mineIds.has(String(e.requirementId))) {
        // remember which project each entry belongs to, so the dashboard can filter by project
        entries.push({ ...e.toObject(), projectId: p._id, projectName: p.name })
      }
    }
  }
  return entries.sort((a, b) => new Date(b.at) - new Date(a.at)).slice(0, 200)
}

// GET /recent-activity
export const getRecentActivity = async (req, res) => {
  const entries = await myActivity(req.developer._id)
  res.json({
    success: true,
    recentActivity: entries.map((e) => ({ _id: e._id, activity: e.message, date: e.at, projectId: e.projectId, projectName: e.projectName })),
  })
}

// GET /requirement-changes   (approved change requests on my requirements)
export const getRequirementChanges = async (req, res) => {
  const entries = await myActivity(req.developer._id)
  res.json({
    success: true,
    requirementChanges: entries
      .filter((e) => e.action === "change-request.approved")
      .map((e) => ({ _id: e._id, change: e.message, changedBy: e.actorName, date: e.at, projectId: e.projectId, projectName: e.projectName })),
  })
}

// GET /update-changes   (things other people did to my requirements)
export const getUpdateChanges = async (req, res) => {
  const devId = String(req.developer._id)
  const entries = await myActivity(req.developer._id)
  res.json({
    success: true,
    updateChanges: entries
      .filter((e) => String(e.actorId) !== devId)
      .map((e) => ({ _id: e._id, update: e.message, date: e.at, projectId: e.projectId, projectName: e.projectName })),
  })
}

// GET /milestones   (project plan of every project this developer works on)
export const getDeveloperMilestones = async (req, res) => {
  const projects = await myProjects(req.developer._id)
  const milestones = projects
    .flatMap((p) => (p.milestones || []).map((m) => ({ ...milestoneView(p, m), projectId: p._id, projectName: p.name })))
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
  res.json({ success: true, milestones })
}

// ==================== COMMENTS (UC-07) ====================

// GET /project/:projectId/task/:reqId/comments
export const getTaskComments = async (req, res) => {
  const { requirement } = await getMyTask(req.params.projectId, req.params.reqId, req.developer._id)
  res.json({ success: true, comments: listComments(requirement) })
}

// POST /project/:projectId/task/:reqId/comments   body: { text }
export const addTaskComment = async (req, res) => {
  const { project, requirement } = await getMyTask(req.params.projectId, req.params.reqId, req.developer._id)
  const comment = addComment(project, requirement, req.user, req.body)
  await project.save()
  await notify(project, req.user, {
    to: ["pm", "client"],
    kind: "comment",
    requirement,
    message: `${req.user.name} commented on ${requirement.reqId}: "${comment.text.slice(0, 120)}"`,
  })
  res.status(201).json({ success: true, comment })
}