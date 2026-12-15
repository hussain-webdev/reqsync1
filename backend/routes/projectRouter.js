import express from "express"
import { createProject } from "../controllers/projectController.js"
import { addClientRequirement, addClientChangeRequest } from "../controllers/clientController.js"
import projectManagerAuth from "../middleware/projectManagerAuth.js"
import clientAuth, { clientProject } from "../middleware/clientAuth.js"

const projectRouter = express.Router()

// Project managers create projects
projectRouter.post("/create", projectManagerAuth, createProject)

// Kept for older callers. Same as POST /api/client/:projectId/requirements and
// /api/client/:projectId/change-requests: the logged-in client, on their own project only.
projectRouter.post("/:projectId/requirement", clientAuth, clientProject, addClientRequirement)
projectRouter.post("/:projectId/change-request", clientAuth, clientProject, addClientChangeRequest)

export default projectRouter
