import express from "express"
import { registerClient } from "../controllers/clientController.js"

const clientRouter = express.Router()

clientRouter.post("/register", registerClient)

export default clientRouter