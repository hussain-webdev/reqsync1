import express from "express"
import {
  registerProjectManager,
  loginProjectManager,
  getProfile,
  updateProfile,
  getMyProjects,
  removeProject,
  deleteProject,
  linkClient,
  getProjectActivity,
  getMyDevelopers,
  addDeveloper,
  removeDeveloper,
  setDeveloperStatus,
  getRequirements,
  reviewRequirement,
  assignRequirement,
  getRequirementComments,
  addRequirementComment,
  getChangeRequests,
  reviewChangeRequest,
  getProjectProgress,
  changePassword,
  getMilestones,
  addMilestone,
  updateMilestone,
  deleteMilestone,
} from "../controllers/projectManagerController.js"
import {
  getNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from "../controllers/notificationController.js"
import projectManagerAuth from "../middleware/projectManagerAuth.js"
import { loginLimiter, registerLimiter, passwordLimiter } from "../middleware/rateLimits.js"

const projectManagerRouter = express.Router()

// ==================== PUBLIC ====================
projectManagerRouter.post("/register", registerLimiter, registerProjectManager)
projectManagerRouter.post("/login", loginLimiter, loginProjectManager)

// ==================== PROTECTED ====================
projectManagerRouter.use(projectManagerAuth)

// Profile
projectManagerRouter.get("/get-profile", getProfile)
projectManagerRouter.put("/update-profile", updateProfile)
projectManagerRouter.put("/change-password", passwordLimiter, changePassword)

// Managed projects
projectManagerRouter.get("/managed-projects", getMyProjects)
projectManagerRouter.delete("/remove-project/:projectId", removeProject)
projectManagerRouter.delete("/delete-project/:projectId", deleteProject)
projectManagerRouter.post("/link-client", linkClient)
projectManagerRouter.get("/activity/:projectId", getProjectActivity)

// Team / developers
projectManagerRouter.get("/my-team", getMyDevelopers)
projectManagerRouter.post("/add-developer", addDeveloper)
projectManagerRouter.delete("/remove-developer/:developerId", removeDeveloper)
projectManagerRouter.put("/developer-status/:developerId", setDeveloperStatus)

// Requirements
projectManagerRouter.get("/requirement-list/:projectId", getRequirements)
projectManagerRouter.put("/requirement-review/:projectId/:reqId", reviewRequirement)
projectManagerRouter.put("/requirement-assign/:projectId/:reqId", assignRequirement)
projectManagerRouter.get("/requirement-comments/:projectId/:reqId", getRequirementComments)
projectManagerRouter.post("/requirement-comments/:projectId/:reqId", addRequirementComment)

// Change requests
projectManagerRouter.get("/change-request-list/:projectId", getChangeRequests)
projectManagerRouter.put("/change-request-review/:projectId/:crId", reviewChangeRequest)

// Project plan / milestones (FR-6.2)
projectManagerRouter.get("/milestones/:projectId", getMilestones)
projectManagerRouter.post("/milestones/:projectId", addMilestone)
projectManagerRouter.put("/milestones/:projectId/:milestoneId", updateMilestone)
projectManagerRouter.delete("/milestones/:projectId/:milestoneId", deleteMilestone)

// Progress
projectManagerRouter.get("/project-progress/:projectId", getProjectProgress)

// Notifications
projectManagerRouter.get("/notifications", getNotifications)
projectManagerRouter.put("/notifications/read-all", markAllNotificationsRead)
projectManagerRouter.put("/notifications/:notificationId/read", markNotificationRead)

export default projectManagerRouter