import bcrypt from "bcryptjs"
import Client from "../models/clientModel.js"
import developerModel from "../models/developerModel.js"
import { generateToken } from "../utils/token.js"
import { text, email as emailField, password as passwordField, oneOf } from "../utils/validate.js"
import { badRequest, forbidden, conflict, unauthorized } from "../utils/httpError.js"
import { logActivity, today, formatActivity } from "../utils/activity.js"
import { computeProgress, refreshProjectProgress, milestoneList } from "../utils/progress.js"
import { notify } from "../utils/notify.js"
import { changePasswordHandler } from "../utils/account.js"
import {
  findRequirement,
  nextReqId,
  nextCrId,
  toClientRequirement,
  toClientChangeRequest,
  listComments,
  addComment,
} from "../utils/requirements.js"
import {
  REQUIREMENT_STATUS,
  TASK_STATUS,
  CHANGE_REQUEST_STATUS,
  PRIORITIES,
  clientStatusLabel,
} from "../constants/status.js"

const PROJECT_SUMMARY = "name description status progress startDate endDate"

const clientPayload = (client) => ({
  _id: client._id,
  name: client.name,
  email: client.email,
  company: client.company,
  project: client.project,
  createdAt: client.createdAt,
  updatedAt: client.updatedAt,
})

const normalizePriority = (value) => {
  if (value === undefined || value === null || value === "") return undefined
  if (typeof value !== "string") throw badRequest("Priority must be text")
  const v = value.trim().toLowerCase()
  return oneOf(v.charAt(0).toUpperCase() + v.slice(1), PRIORITIES, "Priority")
}

// ==================== AUTHENTICATION ====================

// POST /register
// A new client is not linked to any project. The project manager links them
// with POST /api/pm/link-client, so a client cannot attach themselves to someone else's project.
export const registerClient = async (req, res) => {
  const name = text(req.body.name, "Name", { max: 100 })
  const email = emailField(req.body.email)
  const password = passwordField(req.body.password)
  const company = text(req.body.company, "Company", { required: false, max: 200 })

  if (await Client.exists({ email })) {
    throw badRequest("Client with this email already exists")
  }

  const client = await Client.create({
    name,
    email,
    password: await bcrypt.hash(password, 10),
    ...(company ? { company } : {}),
  })

  const user = clientPayload(client)
  res.status(201).json({
    success: true,
    message: "Client registered successfully",
    token: generateToken(client._id, "client"),
    user,
    client: user,
  })
}

// POST /login
export const loginClient = async (req, res) => {
  const { email, password } = req.body
  if (typeof email !== "string" || typeof password !== "string" || !email || !password) {
    throw badRequest("Email and password are required")
  }

  const client = await Client.findOne({ email: email.trim().toLowerCase() })
    .select("+password")
    .populate("project", PROJECT_SUMMARY)

  if (!client || !(await bcrypt.compare(password, client.password))) {
    throw unauthorized("Invalid email or password")
  }
  if (client.status !== "active") throw forbidden("Account is inactive")

  const payload = clientPayload(client)
  res.json({
    success: true,
    message: "Login successful",
    token: generateToken(client._id, "client"),
    client: payload,
    user: payload,
  })
}

// ==================== PROFILE ====================

// GET /profile  (also GET /:clientId/profile for the existing frontend, own profile only)
export const getClientProfile = async (req, res) => {
  const { clientId } = req.params
  if (clientId && clientId !== String(req.client._id) && clientId !== req.client.email) {
    throw forbidden("You can only view your own profile")
  }
  await req.client.populate("project", PROJECT_SUMMARY)
  res.json(req.client.toJSON())
}

// PUT /profile   body: { name?, company? }   (email cannot be changed here)
export const updateClientProfile = async (req, res) => {
  const updates = {}
  if (req.body.name !== undefined) updates.name = text(req.body.name, "Name", { max: 100 })
  if (req.body.company !== undefined) {
    updates.company = text(req.body.company, "Company", { required: false, max: 200 }) ?? ""
  }
  if (Object.keys(updates).length === 0) throw badRequest("Nothing to update")

  await Client.updateOne({ _id: req.client._id }, updates, { runValidators: true })
  const client = await Client.findById(req.client._id).populate("project", PROJECT_SUMMARY)
  res.json({ success: true, message: "Profile updated", client: client.toJSON() })
}

// PUT /change-password   body: { currentPassword, newPassword }
export const changeClientPassword = changePasswordHandler(Client, "client")

// ==================== REQUIREMENTS ====================

// GET /:projectId/requirements?status=Pending&search=login
export const getClientRequirements = async (req, res) => {
  const project = req.project
  const status = typeof req.query.status === "string" ? req.query.status.trim().toLowerCase() : ""
  const search = typeof req.query.search === "string" ? req.query.search.trim().toLowerCase() : ""

  let list = project.requirements
  if (status && status !== "all") {
    list = list.filter((r) => clientStatusLabel(r).toLowerCase() === status)
  }
  if (search) {
    list = list.filter(
      (r) =>
        r.title.toLowerCase().includes(search) ||
        (r.reqId || "").toLowerCase().includes(search) ||
        r.description.toLowerCase().includes(search),
    )
  }

  // show the assigned developer's name (only the name) instead of just an ID
  const devIds = [...new Set(list.filter((r) => r.assignedTo).map((r) => String(r.assignedTo)))]
  const devs = devIds.length ? await developerModel.find({ _id: { $in: devIds } }).select("name") : []
  const names = new Map(devs.map((d) => [String(d._id), d.name]))

  res.json(
    list.map((r) => {
      const view = toClientRequirement(project, r)
      if (r.assignedTo) view.assignedTo = { _id: r.assignedTo, name: names.get(String(r.assignedTo)) || "Developer" }
      return view
    }),
  )
}

// POST /:projectId/requirements   (UC-01)
export const addClientRequirement = async (req, res) => {
  const project = req.project
  const title = text(req.body.title, "Title", { max: 200 })
  const description = text(req.body.description, "Description", { max: 5000 })
  const priority = normalizePriority(req.body.priority) || "Medium"
  const category = text(req.body.category, "Category", { required: false, max: 100 }) || "General"

  const reqId = await nextReqId(project._id)
  project.requirements.push({
    reqId,
    title,
    description,
    category,
    priority,
    status: REQUIREMENT_STATUS.PENDING,
    taskStatus: TASK_STATUS.NOT_ASSIGNED,
    submittedBy: req.client._id,
    submittedOn: today(),
  })
  const requirement = project.requirements[project.requirements.length - 1]

  logActivity(project, req.user, "requirement.submitted", `${req.user.name} submitted ${reqId}: ${title}`, {
    requirementId: requirement._id,
  })
  refreshProjectProgress(project)
  await project.save()
  await notify(project, req.user, {
    to: ["pm"],
    kind: "requirement",
    requirement,
    message: `${req.user.name} submitted ${reqId}: "${title}" (${priority} priority)`,
  })

  res.status(201).json(toClientRequirement(project, requirement))
}

// PUT /:projectId/requirements/:requirementId   (only while Pending)
export const updateClientRequirement = async (req, res) => {
  const project = req.project
  const requirement = findRequirement(project, req.params.requirementId)

  if (requirement.status !== REQUIREMENT_STATUS.PENDING) {
    throw badRequest(
      `Only requirements with status 'Pending' can be edited. Current status: '${clientStatusLabel(requirement)}'`,
    )
  }

  const title = text(req.body.title, "Title", { required: false, max: 200 })
  const description = text(req.body.description, "Description", { required: false, max: 5000 })
  const category = text(req.body.category, "Category", { required: false, max: 100 })
  const priority = normalizePriority(req.body.priority)

  if (title) requirement.title = title
  if (description) requirement.description = description
  if (category) requirement.category = category
  if (priority) requirement.priority = priority

  logActivity(project, req.user, "requirement.edited", `${req.user.name} edited ${requirement.reqId}`, {
    requirementId: requirement._id,
  })
  await project.save()

  res.json(toClientRequirement(project, requirement))
}

// POST /:projectId/requirements/:requirementId/clarify   (UC-03)
export const respondClarification = async (req, res) => {
  const project = req.project
  const reply = text(req.body.reply, "Reply text", { max: 2000 })
  const requirement = findRequirement(project, req.params.requirementId)

  if (requirement.status !== REQUIREMENT_STATUS.CLARIFICATION) {
    throw badRequest(
      `Clarification response only permitted when status is 'Clarification Needed'. Current: '${clientStatusLabel(requirement)}'`,
    )
  }

  requirement.status = REQUIREMENT_STATUS.PENDING
  requirement.clarificationReply = reply
  requirement.clarification = null

  logActivity(project, req.user, "clarification.replied", `${req.user.name} replied: "${reply}"`, {
    requirementId: requirement._id,
  })
  refreshProjectProgress(project)
  await project.save()
  await notify(project, req.user, {
    to: ["pm"],
    kind: "requirement",
    requirement,
    message: `${req.user.name} answered your question on ${requirement.reqId}: "${reply.slice(0, 120)}"`,
  })

  res.json(toClientRequirement(project, requirement))
}

// POST /:projectId/requirements/:requirementId/accept   (UC-06)
export const acceptRequirement = async (req, res) => {
  const project = req.project
  const requirement = findRequirement(project, req.params.requirementId)

  if (requirement.taskStatus !== TASK_STATUS.READY_FOR_REVIEW) {
    throw badRequest("Only work that is Ready for Review can be accepted")
  }

  requirement.taskStatus = TASK_STATUS.COMPLETED
  requirement.reworkReason = null

  logActivity(project, req.user, "requirement.accepted", `${req.user.name} accepted ${requirement.reqId}. Status: Completed`, {
    requirementId: requirement._id,
  })
  refreshProjectProgress(project)
  await project.save()
  await notify(project, req.user, {
    to: ["pm", "developer"],
    kind: "task",
    requirement,
    message: `${req.user.name} accepted the work on ${requirement.reqId}. It is now Completed`,
  })

  res.json(toClientRequirement(project, requirement))
}

// POST /:projectId/requirements/:requirementId/rework   body: { reason }   (UC-06)
export const requestRework = async (req, res) => {
  const project = req.project
  const reason = text(req.body.reason, "Reason for rework", { max: 2000 })
  const requirement = findRequirement(project, req.params.requirementId)

  if (requirement.taskStatus !== TASK_STATUS.READY_FOR_REVIEW) {
    throw badRequest("Rework can only be requested on work that is Ready for Review")
  }

  requirement.taskStatus = TASK_STATUS.IN_PROGRESS
  requirement.reworkReason = reason

  logActivity(project, req.user, "requirement.rework", `${req.user.name} requested rework on ${requirement.reqId}: "${reason}"`, {
    requirementId: requirement._id,
  })
  refreshProjectProgress(project)
  await project.save()
  await notify(project, req.user, {
    to: ["pm", "developer"],
    kind: "task",
    requirement,
    message: `${req.user.name} asked for rework on ${requirement.reqId}: "${reason.slice(0, 120)}"`,
  })

  res.json(toClientRequirement(project, requirement))
}

// ==================== CHANGE REQUESTS ====================

// POST /:projectId/change-requests   (UC-11)
// body: { requirementId, title, description, reason, newTitle?, newDescription? }
export const addClientChangeRequest = async (req, res) => {
  const project = req.project
  if (!req.body.requirementId) throw badRequest("Requirement ID, title, description, and reason are required")
  const requirement = findRequirement(project, req.body.requirementId)
  const title = text(req.body.title, "Title", { max: 200 })
  const description = text(req.body.description, "Description of the change", { max: 5000 })
  const reason = text(req.body.reason, "Reason", { max: 2000 })
  const newTitle = text(req.body.newTitle, "New title", { required: false, max: 200 }) || null
  const newDescription = text(req.body.newDescription, "New description", { required: false, max: 5000 }) || null

  if (requirement.status === REQUIREMENT_STATUS.REJECTED) {
    throw badRequest("A change request cannot be raised on a Rejected requirement")
  }
  const alreadyOpen = project.changeRequests.some(
    (c) => String(c.requirementId) === String(requirement._id) && c.status === CHANGE_REQUEST_STATUS.PENDING,
  )
  if (alreadyOpen) throw conflict("This requirement already has a pending change request")

  const crId = await nextCrId(project._id)
  project.changeRequests.push({
    crId,
    requirementId: requirement._id,
    title,
    description,
    reason,
    newTitle,
    newDescription,
    status: CHANGE_REQUEST_STATUS.PENDING,
    requestedBy: req.client._id,
    date: today(),
  })
  const changeRequest = project.changeRequests[project.changeRequests.length - 1]

  logActivity(
    project,
    req.user,
    "change-request.submitted",
    `${req.user.name} raised ${crId} on ${requirement.reqId}: ${title}`,
    { requirementId: requirement._id, changeRequestId: changeRequest._id },
  )
  await project.save()
  await notify(project, req.user, {
    to: ["pm"],
    kind: "change-request",
    requirement,
    message: `${req.user.name} raised ${crId} on ${requirement.reqId}: "${title}"`,
  })

  res.status(201).json(toClientChangeRequest(project, changeRequest))
}

// GET /:projectId/change-requests
export const getClientChangeRequests = async (req, res) => {
  const project = req.project
  res.json(project.changeRequests.map((c) => toClientChangeRequest(project, c)))
}

// ==================== DASHBOARD (UC-08, FR-6.1) ====================

// GET /:projectId/progress
export const getProjectProgress = async (req, res) => {
  const project = req.project
  const { overallProgress, requirements, tasks, changeRequests } = computeProgress(project)

  const completed = tasks.completed
  res.json({
    success: true,
    total: requirements.total,
    pending: requirements.pending + requirements.clarification,
    active: requirements.approved - completed,
    completed,
    rejected: requirements.rejected,
    needsAction: requirements.clarification + tasks.readyForReview, // items waiting for the client
    overallProgress,
    progress: overallProgress,
    pendingChanges: changeRequests.pending,
    totalChangeRequests: changeRequests.total,
    project: {
      _id: project._id,
      name: project.name,
      status: project.status,
      endDate: project.endDate,
      progress: overallProgress,
    },
  })
}

// GET /:projectId/milestones   (FR-6.2: project plan)
export const getClientMilestones = async (req, res) => {
  const project = req.project
  res.json({
    success: true,
    project: { _id: project._id, name: project.name, startDate: project.startDate, endDate: project.endDate },
    milestones: milestoneList(project),
  })
}

// GET /:projectId/activity   (UC-09)
export const getClientActivity = async (req, res) => {
  res.json({ success: true, activity: formatActivity(req.project.activity) })
}

// ==================== COMMENTS (UC-07) ====================

// GET /:projectId/requirements/:requirementId/comments
export const getRequirementComments = async (req, res) => {
  const requirement = findRequirement(req.project, req.params.requirementId)
  res.json({ success: true, comments: listComments(requirement) })
}

// POST /:projectId/requirements/:requirementId/comments   body: { text }
export const addRequirementComment = async (req, res) => {
  const project = req.project
  const requirement = findRequirement(project, req.params.requirementId)
  const comment = addComment(project, requirement, req.user, req.body)
  await project.save()
  await notify(project, req.user, {
    to: ["pm", "developer"],
    kind: "comment",
    requirement,
    message: `${req.user.name} commented on ${requirement.reqId}: "${comment.text.slice(0, 120)}"`,
  })
  res.status(201).json({ success: true, comment })
}