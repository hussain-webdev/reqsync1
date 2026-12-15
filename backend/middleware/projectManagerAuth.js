import projectManagerModel from "../models/projectManagerModel.js"
import { makeAuth } from "./auth.js"

const projectManagerAuth = makeAuth({
  role: "projectManager",
  model: projectManagerModel,
  key: "manager",
  label: "Manager",
})

export default projectManagerAuth
