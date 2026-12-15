import express from "express"
import {
  registerClient,
  loginClient,
  getClientProfile,
  getClientRequirements,
  addClientRequirement,
  updateClientRequirement,
  respondClarification,
  acceptRequirement,
  requestRework,
  addClientChangeRequest,
  getClientChangeRequests,
  getProjectProgress,
  getClientActivity,
  getRequirementComments,
  addRequirementComment,
  updateClientProfile,
  changeClientPassword,
  getClientMilestones,
} from "../controllers/clientController.js"
import clientAuth, { clientProject } from "../middleware/clientAuth.js"
import {
  getNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from "../controllers/notificationController.js"
import { loginLimiter, registerLimiter, passwordLimiter } from "../middleware/rateLimits.js"

const router = express.Router()

// ==================== PUBLIC ====================
router.post("/register", registerLimiter, registerClient)
router.post("/login", loginLimiter, loginClient)

// ==================== PROTECTED ====================
// Profile (own profile only)
router.get("/profile", clientAuth, getClientProfile)
router.put("/profile", clientAuth, updateClientProfile)
router.put("/change-password", clientAuth, passwordLimiter, changeClientPassword)

// Notifications (declared before the /:projectId routes)
router.get("/notifications", clientAuth, getNotifications)
router.put("/notifications/read-all", clientAuth, markAllNotificationsRead)
router.put("/notifications/:notificationId/read", clientAuth, markNotificationRead)
router.get("/:clientId/profile", clientAuth, getClientProfile)

// Every route below needs a logged-in client AND the project must be theirs
const own = [clientAuth, clientProject]

// Dashboard
router.get("/:projectId/progress", own, getProjectProgress)
router.get("/:projectId/activity", own, getClientActivity)
router.get("/:projectId/milestones", own, getClientMilestones)

// Requirements
router.get("/:projectId/requirements", own, getClientRequirements)
router.post("/:projectId/requirements", own, addClientRequirement)
router.put("/:projectId/requirements/:requirementId", own, updateClientRequirement)
router.post("/:projectId/requirements/:requirementId/clarify", own, respondClarification)
router.post("/:projectId/requirements/:requirementId/accept", own, acceptRequirement)
router.post("/:projectId/requirements/:requirementId/rework", own, requestRework)

// Comments
router.get("/:projectId/requirements/:requirementId/comments", own, getRequirementComments)
router.post("/:projectId/requirements/:requirementId/comments", own, addRequirementComment)

// Change requests
router.get("/:projectId/change-requests", own, getClientChangeRequests)
router.post("/:projectId/change-requests", own, addClientChangeRequest)

export default router