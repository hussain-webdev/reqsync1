import Client from "../models/clientModel.js"
import projectModel from "../models/projectModel.js"
import { makeAuth } from "./auth.js"
import { objectId } from "../utils/validate.js"
import { forbidden, notFound } from "../utils/httpError.js"

const clientAuth = makeAuth({ role: "client", model: Client, key: "client", label: "Client" })

// Use after clientAuth on every /:projectId route: the project must be the client's own
// (UC-08: "Only the Client's authorized project data is shown"). Sets req.project.
export const clientProject = async (req, res, next) => {
  const projectId = objectId(req.params.projectId, "project ID")
  if (!req.client.project || String(req.client.project) !== projectId) {
    throw forbidden("You do not have access to this project")
  }
  const project = await projectModel.findById(projectId)
  if (!project) throw notFound("Project not found")
  req.project = project
  next()
}

export default clientAuth
