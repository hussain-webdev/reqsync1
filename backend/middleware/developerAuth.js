import developerModel from "../models/developerModel.js"
import { makeAuth } from "./auth.js"

const developerAuth = makeAuth({
  role: "developer",
  model: developerModel,
  key: "developer",
  label: "Developer",
})

export default developerAuth
