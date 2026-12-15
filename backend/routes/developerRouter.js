import express from "express"
import {
  registerDeveloper,
  loginDeveloper,
  getMyTasks,
  getTaskDetails,
  updateTaskStatus,
  getDeveloperProgress,
  getRecentActivity,
  getRequirementChanges,
  getUpdateChanges,
  getTaskComments,
  addTaskComment,
  getDeveloperProfile,
  updateDeveloperProfile,
  changeDeveloperPassword,
  getDeveloperMilestones,
} from "../controllers/developerController.js"
import developerAuth from "../middleware/developerAuth.js"
import {
  getNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from "../controllers/notificationController.js"
import { loginLimiter, registerLimiter, passwordLimiter } from "../middleware/rateLimits.js"

const developerRouter = express.Router()

// PUBLIC ROUTES
developerRouter.post("/register", registerLimiter, registerDeveloper)
developerRouter.post("/login", loginLimiter, loginDeveloper)

// PROTECTED ROUTES
developerRouter.use(developerAuth)

// Profile
developerRouter.get("/profile", getDeveloperProfile)
developerRouter.put("/profile", updateDeveloperProfile)
developerRouter.put("/change-password", passwordLimiter, changeDeveloperPassword)

developerRouter.get("/my-tasks", getMyTasks)
developerRouter.get("/project/:projectId/task/:reqId", getTaskDetails)
developerRouter.put("/project/:projectId/task/:reqId/status", updateTaskStatus)
developerRouter.get("/project/:projectId/task/:reqId/comments", getTaskComments)
developerRouter.post("/project/:projectId/task/:reqId/comments", addTaskComment)

developerRouter.get("/progress", getDeveloperProgress)
developerRouter.get("/recent-activity", getRecentActivity)
developerRouter.get("/requirement-changes", getRequirementChanges)
developerRouter.get("/update-changes", getUpdateChanges)
developerRouter.get("/milestones", getDeveloperMilestones)

// Notifications
developerRouter.get("/notifications", getNotifications)
developerRouter.put("/notifications/read-all", markAllNotificationsRead)
developerRouter.put("/notifications/:notificationId/read", markNotificationRead)

export default developerRouter