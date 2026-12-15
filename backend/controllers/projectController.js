import projectModel from "../models/projectModel.js"
import { text, oneOf } from "../utils/validate.js"
import { badRequest } from "../utils/httpError.js"
import { logActivity } from "../utils/activity.js"

const parseDate = (value, field) => {
  if (typeof value !== "string" && typeof value !== "number") throw badRequest(`${field} is required`)
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) throw badRequest(`${field} is not a valid date`)
  return date
}

// POST /api/project/create   (project manager only)
// The logged-in manager becomes the project's manager; a projectManager in the body is ignored.
export const createProject = async (req, res) => {
  const name = text(req.body.name, "Name", { max: 200 })
  const description = text(req.body.description, "Description", { max: 5000 })
  const startDate = parseDate(req.body.startDate, "startDate")
  const endDate = parseDate(req.body.endDate, "endDate")
  if (endDate < startDate) throw badRequest("endDate must be on or after startDate")
  const status = req.body.status
    ? oneOf(req.body.status, ["Pending", "In Progress", "Completed"], "status")
    : "Pending"

  const project = new projectModel({
    name,
    description,
    status,
    startDate,
    endDate,
    projectManager: req.manager._id,
  })
  logActivity(project, req.user, "project.created", `${req.user.name} created the project`)
  await project.save()

  res.status(201).json({ success: true, message: "Project created successfully", project })
}
