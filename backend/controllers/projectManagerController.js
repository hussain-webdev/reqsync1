import crypto from "crypto"
import bcrypt from "bcryptjs"
import projectManagerModel from "../models/projectManagerModel.js"
import projectModel from "../models/projectModel.js"
import developerModel from "../models/developerModel.js"
import Client from "../models/clientModel.js"
import counterModel from "../models/counterModel.js"
import { generateToken } from "../utils/token.js"
import { text, email as emailField, password as passwordField, objectId, oneOf } from "../utils/validate.js"
import { badRequest, forbidden, notFound, conflict, unauthorized } from "../utils/httpError.js"
import { logActivity, formatActivity } from "../utils/activity.js"
import { computeProgress, refreshProjectProgress, milestoneList } from "../utils/progress.js"
import { notify } from "../utils/notify.js"
import { changePasswordHandler } from "../utils/account.js"
import { findRequirement, findChangeRequest, listComments, addComment, historyFor } from "../utils/requirements.js"
import {
  REQUIREMENT_STATUS,
  TASK_STATUS,
  CHANGE_REQUEST_STATUS,
  OPEN_TASK_STATUSES,
  clientStatusLabel,
} from "../constants/status.js"

// Loads a project and checks it belongs to the logged-in manager
const getMyProject = async (projectId, managerId) => {
  objectId(projectId, "projectId")
  const project = await projectModel.findById(projectId)
  if (!project) throw notFound("Project not found")
  if (String(project.projectManager) !== String(managerId)) {
    throw forbidden("This project is not assigned to you")
  }
  return project
}

const inviteCodeMatches = (given) => {
  const expected = process.env.PM_INVITE_CODE
  if (!expected || typeof given !== "string") return false
  const a = Buffer.from(given)
  const b = Buffer.from(expected)
  return a.length === b.length && crypto.timingSafeEqual(a, b)
}

const withLabel = (r) => ({ ...r.toObject(), displayStatus: clientStatusLabel(r) })

// ==================== AUTH & PROFILE ====================

// POST /register   body: { name, email, password, phNumber, inviteCode, designation?, department?, profileImage? }
// Registration needs PM_INVITE_CODE from .env, so not everyone can become a project manager.
export const registerProjectManager = async (req, res) => {
  if (!process.env.PM_INVITE_CODE) {
    throw forbidden("Project manager registration is disabled. Set PM_INVITE_CODE on the server.")
  }
  if (!inviteCodeMatches(req.body.inviteCode)) throw forbidden("Valid invite code required")

  const name = text(req.body.name, "Name", { max: 100 })
  const email = emailField(req.body.email)
  const password = passwordField(req.body.password)
  const phNumber = text(req.body.phNumber, "Phone number", { max: 20 })
  const designation = text(req.body.designation, "Designation", { required: false, max: 100 })
  const department = text(req.body.department, "Department", { required: false, max: 100 })
  const profileImage = text(req.body.profileImage, "Profile image", { required: false, max: 500 })

  if (await projectManagerModel.exists({ email })) throw conflict("Email already registered")

  const manager = await projectManagerModel.create({
    name,
    email,
    password: await bcrypt.hash(password, 10),
    phNumber,
    ...(designation ? { designation } : {}),
    ...(department ? { department } : {}),
    ...(profileImage ? { profileImage } : {}),
  })

  res.status(201).json({
    success: true,
    message: "Registered successfully",
    token: generateToken(manager._id, "projectManager"),
    manager: manager.toJSON(),
  })
}

// POST /login
export const loginProjectManager = async (req, res) => {
  const { email, password } = req.body
  if (typeof email !== "string" || typeof password !== "string" || !email || !password) {
    throw badRequest("Email and password required")
  }

  const manager = await projectManagerModel.findOne({ email: email.trim().toLowerCase() }).select("+password")
  if (!manager || !(await bcrypt.compare(password, manager.password))) {
    throw unauthorized("Invalid email or password")
  }
  if (manager.status !== "active") throw forbidden("Account is inactive")

  await projectManagerModel.updateOne({ _id: manager._id }, { lastLogin: new Date() }, { timestamps: false })
  const updated = await projectManagerModel.findById(manager._id)

  res.json({
    success: true,
    message: "Login successful",
    token: generateToken(updated._id, "projectManager"),
    manager: updated.toJSON(),
  })
}

// GET /get-profile
export const getProfile = async (req, res) => {
  res.json({ success: true, manager: req.manager.toJSON() })
}

// PUT /update-profile
export const updateProfile = async (req, res) => {
  const limits = { name: 100, phNumber: 20, designation: 100, department: 100, profileImage: 500 }
  const updates = {}
  for (const [field, max] of Object.entries(limits)) {
    if (req.body[field] !== undefined) {
      updates[field] = text(req.body[field], field, { required: field === "name" || field === "phNumber", max }) ?? ""
    }
  }

  await projectManagerModel.updateOne({ _id: req.manager._id }, updates, { runValidators: true })
  const manager = await projectManagerModel.findById(req.manager._id)
  res.json({ success: true, message: "Profile updated", manager: manager.toJSON() })
}

// PUT /change-password   body: { currentPassword, newPassword }
export const changePassword = changePasswordHandler(projectManagerModel, "manager")

// ==================== PROJECTS ====================

// GET /managed-projects
export const getMyProjects = async (req, res) => {
  const projects = await projectModel
    .find({ projectManager: req.manager._id })
    .select("-requirements -changeRequests -activity -milestones")
    .populate("client", "name email company")
  res.json({ success: true, projects })
}

// DELETE /remove-project/:projectId   (un-assigns the project from this manager)
export const removeProject = async (req, res) => {
  const projectId = objectId(req.params.projectId, "projectId")
  const result = await projectModel.updateOne(
    { _id: projectId, projectManager: req.manager._id },
    { projectManager: null },
  )
  if (result.matchedCount === 0) throw notFound("Project not found or not assigned to you")

  const projects = await projectModel.find({ projectManager: req.manager._id }).select("_id")
  res.json({ success: true, message: "Project removed", projects: projects.map((p) => p._id) })
}

// DELETE /delete-project/:projectId
// Permanently deletes one of this manager's projects with its requirements, change requests
// and history. The client is unlinked and developers lose it from their project list.
export const deleteProject = async (req, res) => {
  const project = await getMyProject(req.params.projectId, req.manager._id)

  await Promise.all([
    Client.updateMany({ project: project._id }, { project: null }),
    developerModel.updateMany({ projects: project._id }, { $pull: { projects: project._id } }),
    counterModel.deleteMany({ _id: { $in: [`${project._id}:req`, `${project._id}:cr`] } }),
  ])
  await projectModel.deleteOne({ _id: project._id })

  res.json({ success: true, message: `Project "${project.name}" deleted` })
}

// POST /link-client   body: { projectId, email }  (or clientId instead of email)
// Gives a registered client access to one of this manager's projects.
export const linkClient = async (req, res) => {
  const project = await getMyProject(req.body.projectId, req.manager._id)

  let client
  if (req.body.clientId) {
    client = await Client.findById(objectId(req.body.clientId, "clientId"))
  } else {
    client = await Client.findOne({ email: emailField(req.body.email, "Client email") })
  }
  if (!client) throw notFound("Client not found. Ask them to register first.")

  if (client.project && String(client.project) !== String(project._id)) {
    throw conflict("This client is already linked to another project")
  }
  if (project.client && String(project.client) !== String(client._id)) {
    throw conflict("This project already has a client")
  }

  client.project = project._id
  project.client = client._id
  logActivity(project, req.user, "project.client-linked", `${req.user.name} linked client ${client.name} to the project`)
  await Promise.all([client.save(), project.save()])
  await notify(project, req.user, {
    to: ["client"],
    kind: "team",
    message: `${req.user.name} added you to the project "${project.name}"`,
  })

  res.json({
    success: true,
    message: "Client linked to project",
    client: { _id: client._id, name: client.name, email: client.email, project: client.project },
  })
}

// GET /activity/:projectId   (UC-09)
export const getProjectActivity = async (req, res) => {
  const project = await getMyProject(req.params.projectId, req.manager._id)
  res.json({ success: true, activity: formatActivity(project.activity, 200) })
}

// ==================== TEAM / DEVELOPERS ====================

// GET /my-team
export const getMyDevelopers = async (req, res) => {
  const manager = await projectManagerModel
    .findById(req.manager._id)
    .populate("developers", "name email skills status phoneNumber")
  res.json({ success: true, developers: manager.developers })
}

// POST /add-developer   body: { email }  (or { developerId })
export const addDeveloper = async (req, res) => {
  const developer = req.body.developerId
    ? await developerModel.findById(objectId(req.body.developerId, "developerId"))
    : await developerModel.findOne({ email: emailField(req.body.email, "Developer email") })
  if (!developer) throw notFound("Developer not found. Ask them to register first.")

  // a developer belongs to one PM's team only
  const inOtherTeam = await projectManagerModel.exists({
    _id: { $ne: req.manager._id },
    developers: developer._id,
  })
  if (inOtherTeam) throw conflict("Developer already belongs to another manager's team")

  await projectManagerModel.updateOne({ _id: req.manager._id }, { $addToSet: { developers: developer._id } })
  const manager = await projectManagerModel.findById(req.manager._id)
  await developerModel.updateOne({ _id: developer._id }, { projectManager: req.manager._id })

  await notify(null, req.user, {
    to: [{ role: "developer", id: developer._id }],
    kind: "team",
    message: `${req.user.name} added you to their team`,
  })

  res.json({ success: true, message: "Developer added", developers: manager.developers })
}

// True if the developer still has unfinished work in this manager's projects
const hasOpenTasks = async (managerId, developerId) => {
  const projects = await projectModel
    .find({ projectManager: managerId, "requirements.assignedTo": developerId })
    .select("requirements.assignedTo requirements.taskStatus")
  return projects.some((p) =>
    p.requirements.some(
      (r) => String(r.assignedTo) === String(developerId) && OPEN_TASK_STATUSES.includes(r.taskStatus),
    ),
  )
}

// DELETE /remove-developer/:developerId
export const removeDeveloper = async (req, res) => {
  const developerId = objectId(req.params.developerId, "developerId")

  // do not drop a developer who still has open tasks in this PM's projects
  if (await hasOpenTasks(req.manager._id, developerId)) {
    throw conflict("Developer still has open tasks. Reassign them first")
  }

  await projectManagerModel.updateOne({ _id: req.manager._id }, { $pull: { developers: developerId } })
  const manager = await projectManagerModel.findById(req.manager._id)
  await developerModel.updateOne(
    { _id: developerId, projectManager: req.manager._id },
    { projectManager: null },
  )

  await notify(null, req.user, {
    to: [{ role: "developer", id: developerId }],
    kind: "team",
    message: `${req.user.name} removed you from their team`,
  })

  res.json({ success: true, message: "Developer removed", developers: manager.developers })
}

// PUT /developer-status/:developerId   body: { status: "active" | "inactive" }   (FR-4.1)
// An inactive developer cannot log in and cannot be given new work.
export const setDeveloperStatus = async (req, res) => {
  const developerId = objectId(req.params.developerId, "developerId")
  const status = oneOf(req.body.status, ["active", "inactive"], "status")

  if (!req.manager.developers.some((d) => String(d) === developerId)) {
    throw forbidden("This developer is not in your team")
  }
  if (status === "inactive" && (await hasOpenTasks(req.manager._id, developerId))) {
    throw conflict("Developer still has open tasks. Reassign them first")
  }

  await developerModel.updateOne({ _id: developerId }, { status })
  const developer = await developerModel.findById(developerId).select("name email skills status")
  if (!developer) throw notFound("Developer not found")

  if (status === "active") {
    await notify(null, req.user, {
      to: [{ role: "developer", id: developer._id }],
      kind: "team",
      message: `${req.user.name} re-activated your account`,
    })
  }

  res.json({ success: true, message: `${developer.name} is now ${status}`, developer })
}

// ==================== REQUIREMENTS ====================

// GET /requirement-list/:projectId?status=pending
export const getRequirements = async (req, res) => {
  const project = await getMyProject(req.params.projectId, req.manager._id)
  let requirements = project.requirements
  if (typeof req.query.status === "string" && req.query.status) {
    requirements = requirements.filter((r) => r.status === req.query.status)
  }
  // each requirement also carries its own history (from the activity log), like the client view
  res.json({ success: true, requirements: requirements.map((r) => ({ ...withLabel(r), history: historyFor(project, r) })) })
}

// PUT /requirement-review/:projectId/:reqId   (UC-02)
// body: { action: "approve" | "reject" | "clarification", remarks }
export const reviewRequirement = async (req, res) => {
  const action = oneOf(req.body.action, ["approve", "reject", "clarification"], "action")
  const remarks = text(req.body.remarks, "Remarks", { required: action !== "approve", max: 2000 }) || ""

  const project = await getMyProject(req.params.projectId, req.manager._id)
  const requirement = findRequirement(project, req.params.reqId)

  if (requirement.status !== REQUIREMENT_STATUS.PENDING) {
    throw badRequest(
      requirement.status === REQUIREMENT_STATUS.CLARIFICATION
        ? "Waiting for the client to answer the clarification"
        : `Requirement already ${requirement.status}`,
    )
  }

  const statusMap = {
    approve: REQUIREMENT_STATUS.APPROVED,
    reject: REQUIREMENT_STATUS.REJECTED,
    clarification: REQUIREMENT_STATUS.CLARIFICATION,
  }
  requirement.status = statusMap[action]
  requirement.pmRemarks = remarks
  requirement.clarification = action === "clarification" ? remarks : null

  const messages = {
    approve: `${req.user.name} approved ${requirement.reqId || requirement.title}`,
    reject: `${req.user.name} rejected ${requirement.reqId || requirement.title}`,
    clarification: `${req.user.name} asked for clarification on ${requirement.reqId || requirement.title}`,
  }
  logActivity(
    project,
    req.user,
    `requirement.${requirement.status}`,
    remarks ? `${messages[action]}: "${remarks}"` : messages[action],
    { requirementId: requirement._id },
  )
  refreshProjectProgress(project)
  await project.save()

  const clientMessages = {
    approve: `${requirement.reqId} "${requirement.title}" was approved`,
    reject: `${requirement.reqId} "${requirement.title}" was rejected${remarks ? `: ${remarks}` : ""}`,
    clarification: `The manager needs more details on ${requirement.reqId}: ${remarks}`,
  }
  await notify(project, req.user, { to: ["client"], kind: "requirement", requirement, message: clientMessages[action] })

  res.json({ success: true, message: `Requirement ${requirement.status}`, requirement: withLabel(requirement) })
}

// PUT /requirement-assign/:projectId/:reqId   body: { developerId }   (UC-04)
export const assignRequirement = async (req, res) => {
  const developerId = objectId(req.body.developerId, "developerId")
  const project = await getMyProject(req.params.projectId, req.manager._id)
  const requirement = findRequirement(project, req.params.reqId)

  if (requirement.status !== REQUIREMENT_STATUS.APPROVED) {
    throw badRequest("Only approved requirements can be assigned")
  }
  if ([TASK_STATUS.READY_FOR_REVIEW, TASK_STATUS.COMPLETED].includes(requirement.taskStatus)) {
    throw badRequest("This requirement is already with the client for review or completed")
  }

  // developer must be in the PM's own team and active
  const inTeam = req.manager.developers.some((d) => String(d) === developerId)
  if (!inTeam) throw badRequest("Developer is not in your team")

  const developer = await developerModel.findById(developerId)
  if (!developer) throw notFound("Developer not found")
  if (developer.status !== "active") throw badRequest("Developer account is inactive")

  const sameDeveloper = String(requirement.assignedTo) === developerId
  if (!sameDeveloper) {
    requirement.assignedTo = developer._id
    requirement.taskStatus = TASK_STATUS.ASSIGNED
  }

  if (!project.developers.some((d) => String(d) === developerId)) project.developers.push(developer._id)
  await developerModel.updateOne({ _id: developer._id }, { $addToSet: { projects: project._id } })

  logActivity(
    project,
    req.user,
    "requirement.assigned",
    `${req.user.name} assigned ${requirement.reqId || requirement.title} to ${developer.name}`,
    { requirementId: requirement._id },
  )
  refreshProjectProgress(project)
  await project.save()

  if (!sameDeveloper) {
    await notify(project, req.user, {
      to: ["developer"],
      kind: "task",
      requirement,
      message: `New task: ${requirement.reqId} "${requirement.title}" (${requirement.priority} priority)`,
    })
    await notify(project, req.user, {
      to: ["client"],
      kind: "requirement",
      requirement,
      message: `${requirement.reqId} was assigned to ${developer.name}`,
    })
  }

  res.json({ success: true, message: "Requirement assigned to developer", requirement: withLabel(requirement) })
}

// GET /requirement-comments/:projectId/:reqId   (UC-07)
export const getRequirementComments = async (req, res) => {
  const project = await getMyProject(req.params.projectId, req.manager._id)
  const requirement = findRequirement(project, req.params.reqId)
  res.json({ success: true, comments: listComments(requirement) })
}

// POST /requirement-comments/:projectId/:reqId   body: { text }
export const addRequirementComment = async (req, res) => {
  const project = await getMyProject(req.params.projectId, req.manager._id)
  const requirement = findRequirement(project, req.params.reqId)
  const comment = addComment(project, requirement, req.user, req.body)
  await project.save()
  await notify(project, req.user, {
    to: ["client", "developer"],
    kind: "comment",
    requirement,
    message: `${req.user.name} commented on ${requirement.reqId}: "${comment.text.slice(0, 120)}"`,
  })
  res.status(201).json({ success: true, comment })
}

// ==================== CHANGE REQUESTS ====================

// GET /change-request-list/:projectId?status=pending
export const getChangeRequests = async (req, res) => {
  const project = await getMyProject(req.params.projectId, req.manager._id)
  let changeRequests = project.changeRequests
  if (typeof req.query.status === "string" && req.query.status) {
    changeRequests = changeRequests.filter((c) => c.status === req.query.status)
  }
  res.json({ success: true, changeRequests })
}

// PUT /change-request-review/:projectId/:crId   (UC-12)
// body: { action: "approve" | "reject", remarks }   remarks are required for every decision
export const reviewChangeRequest = async (req, res) => {
  const action = oneOf(req.body.action, ["approve", "reject"], "action")
  const remarks = text(req.body.remarks, "Remarks", { max: 2000 })

  const project = await getMyProject(req.params.projectId, req.manager._id)
  const changeRequest = findChangeRequest(project, req.params.crId)
  if (changeRequest.status !== CHANGE_REQUEST_STATUS.PENDING) {
    throw badRequest(`Change request already ${changeRequest.status}`)
  }

  changeRequest.status = action === "approve" ? CHANGE_REQUEST_STATUS.APPROVED : CHANGE_REQUEST_STATUS.REJECTED
  changeRequest.pmRemarks = remarks
  changeRequest.decidedBy = req.manager._id
  changeRequest.decidedAt = new Date()

  const requirement = project.requirements.find((r) => String(r._id) === String(changeRequest.requirementId))
  const label = changeRequest.crId || changeRequest.title

  if (changeRequest.status === CHANGE_REQUEST_STATUS.APPROVED && requirement) {
    // Apply the change to the linked requirement
    if (changeRequest.newTitle) requirement.title = changeRequest.newTitle
    if (changeRequest.newDescription) {
      // older change requests could carry a full replacement description
      requirement.description = changeRequest.newDescription
    } else if (changeRequest.description) {
      // add the approved change to the requirement, so the developer sees it in the task
      const note = `Approved change ${label}: ${changeRequest.description}`
      requirement.description = `${requirement.description}\n\n${note}`.slice(0, 5000)
    }
    // Work that was finished or waiting for review must be redone with the change
    if ([TASK_STATUS.READY_FOR_REVIEW, TASK_STATUS.COMPLETED].includes(requirement.taskStatus)) {
      requirement.taskStatus = TASK_STATUS.IN_PROGRESS
    }
    logActivity(
      project,
      req.user,
      "change-request.approved",
      `${req.user.name} approved ${label} "${changeRequest.title}" for ${requirement.reqId || requirement.title}: "${remarks}"`,
      { requirementId: requirement._id, changeRequestId: changeRequest._id },
    )
  } else {
    logActivity(
      project,
      req.user,
      "change-request.rejected",
      `${req.user.name} rejected ${label}: "${remarks}"`,
      { requirementId: changeRequest.requirementId, changeRequestId: changeRequest._id },
    )
  }

  refreshProjectProgress(project)
  await project.save()

  const approved = changeRequest.status === CHANGE_REQUEST_STATUS.APPROVED
  await notify(project, req.user, {
    to: ["client"],
    kind: "change-request",
    requirement,
    message: `${label} "${changeRequest.title}" was ${changeRequest.status}: ${remarks}`,
  })
  if (approved && requirement?.assignedTo) {
    await notify(project, req.user, {
      to: ["developer"],
      kind: "task",
      requirement,
      message: `${requirement.reqId} changed (${label} approved). Please check the updated requirement`,
    })
  }

  res.json({ success: true, message: `Change request ${changeRequest.status}`, changeRequest })
}

// ==================== PROJECT PLAN / MILESTONES (FR-6.2) ====================

const MILESTONE_STATUSES = ["planned", "in-progress", "completed"]

const dateOnly = (value, field) => {
  const v = text(value, field, { max: 30 })
  if (!/^\d{4}-\d{2}-\d{2}/.test(v) || Number.isNaN(new Date(v.slice(0, 10)).getTime())) {
    throw badRequest(`${field} must be a date (YYYY-MM-DD)`)
  }
  return v.slice(0, 10)
}

// Requirement ids (or REQ- numbers) that must belong to this project; approved ones only
const linkedRequirementIds = (project, value) => {
  if (!Array.isArray(value)) throw badRequest("requirements must be a list")
  const ids = [...new Set(value.map(String))]
  return ids.map((id) => {
    const r = findRequirement(project, id)
    if (r.status === REQUIREMENT_STATUS.REJECTED) throw badRequest(`${r.reqId} is rejected and cannot be planned`)
    return r._id
  })
}

const findMilestone = (project, milestoneId) => {
  objectId(milestoneId, "milestoneId")
  const m = project.milestones.id(milestoneId)
  if (!m) throw notFound("Milestone not found")
  return m
}

const planResponse = (project, extra = {}) => ({
  success: true,
  ...extra,
  project: { _id: project._id, name: project.name, startDate: project.startDate, endDate: project.endDate },
  milestones: milestoneList(project),
})

// GET /milestones/:projectId
export const getMilestones = async (req, res) => {
  const project = await getMyProject(req.params.projectId, req.manager._id)
  res.json(planResponse(project))
}

// POST /milestones/:projectId   body: { title, dueDate, description?, status?, requirements?: [] }
export const addMilestone = async (req, res) => {
  const project = await getMyProject(req.params.projectId, req.manager._id)
  const title = text(req.body.title, "Title", { max: 200 })
  const dueDate = dateOnly(req.body.dueDate, "Due date")
  const description = text(req.body.description, "Description", { required: false, max: 2000 }) || ""
  const status = req.body.status ? oneOf(req.body.status, MILESTONE_STATUSES, "status") : "planned"
  const requirements = req.body.requirements ? linkedRequirementIds(project, req.body.requirements) : []

  project.milestones.push({
    title,
    dueDate,
    description,
    status,
    requirements,
    completedAt: status === "completed" ? new Date() : null,
  })
  logActivity(project, req.user, "milestone.added", `${req.user.name} added milestone "${title}" due ${dueDate}`)
  await project.save()
  await notify(project, req.user, {
    to: ["client"],
    kind: "milestone",
    message: `New milestone in the project plan: "${title}" due ${dueDate}`,
  })

  res.status(201).json(planResponse(project, { message: "Milestone added" }))
}

// PUT /milestones/:projectId/:milestoneId   body: any of { title, dueDate, description, status, requirements }
export const updateMilestone = async (req, res) => {
  const project = await getMyProject(req.params.projectId, req.manager._id)
  const milestone = findMilestone(project, req.params.milestoneId)
  const wasCompleted = milestone.status === "completed"

  if (req.body.title !== undefined) milestone.title = text(req.body.title, "Title", { max: 200 })
  if (req.body.dueDate !== undefined) milestone.dueDate = dateOnly(req.body.dueDate, "Due date")
  if (req.body.description !== undefined) {
    milestone.description = text(req.body.description, "Description", { required: false, max: 2000 }) || ""
  }
  if (req.body.requirements !== undefined) milestone.requirements = linkedRequirementIds(project, req.body.requirements)
  if (req.body.status !== undefined) {
    milestone.status = oneOf(req.body.status, MILESTONE_STATUSES, "status")
    milestone.completedAt = milestone.status === "completed" ? milestone.completedAt || new Date() : null
  }

  const nowCompleted = milestone.status === "completed" && !wasCompleted
  logActivity(
    project,
    req.user,
    nowCompleted ? "milestone.completed" : "milestone.updated",
    nowCompleted
      ? `${req.user.name} marked milestone "${milestone.title}" as completed`
      : `${req.user.name} updated milestone "${milestone.title}"`,
  )
  await project.save()
  if (nowCompleted) {
    await notify(project, req.user, {
      to: ["client"],
      kind: "milestone",
      message: `Milestone reached: "${milestone.title}"`,
    })
  }

  res.json(planResponse(project, { message: "Milestone updated" }))
}

// DELETE /milestones/:projectId/:milestoneId   (the linked requirements are not touched)
export const deleteMilestone = async (req, res) => {
  const project = await getMyProject(req.params.projectId, req.manager._id)
  const milestone = findMilestone(project, req.params.milestoneId)
  const title = milestone.title
  milestone.deleteOne()
  logActivity(project, req.user, "milestone.removed", `${req.user.name} removed milestone "${title}"`)
  await project.save()
  res.json(planResponse(project, { message: "Milestone removed" }))
}

// ==================== PROGRESS ====================

// GET /project-progress/:projectId
export const getProjectProgress = async (req, res) => {
  const project = await getMyProject(req.params.projectId, req.manager._id)
  const { overallProgress, requirements, tasks, changeRequests } = computeProgress(project)

  res.json({
    success: true,
    project: {
      _id: project._id,
      name: project.name,
      status: project.status,
      endDate: project.endDate,
      progress: overallProgress,
    },
    requirements,
    tasks,
    changeRequests,
  })
}