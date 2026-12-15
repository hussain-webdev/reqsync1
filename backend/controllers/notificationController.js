import notificationModel from "../models/notificationModel.js"
import { objectId } from "../utils/validate.js"
import { notFound } from "../utils/httpError.js"

// The same three handlers are mounted under /api/client, /api/pm and /api/developer.
// req.user (set by the auth middleware) decides whose notifications are used.
const mine = (req) => ({ recipientId: req.user.id, recipientRole: req.user.role })

// GET /notifications   -> latest 30 + unread count
export const getNotifications = async (req, res) => {
  const [notifications, unreadCount] = await Promise.all([
    notificationModel.find(mine(req)).sort({ createdAt: -1 }).limit(30),
    notificationModel.countDocuments({ ...mine(req), read: false }),
  ])
  res.json({ success: true, unreadCount, notifications })
}

// PUT /notifications/read-all
export const markAllNotificationsRead = async (req, res) => {
  await notificationModel.updateMany({ ...mine(req), read: false }, { read: true })
  res.json({ success: true, message: "All notifications marked as read" })
}

// PUT /notifications/:notificationId/read
export const markNotificationRead = async (req, res) => {
  const id = objectId(req.params.notificationId, "notificationId")
  const result = await notificationModel.updateOne({ _id: id, ...mine(req) }, { read: true })
  if (result.matchedCount === 0) throw notFound("Notification not found")
  res.json({ success: true })
}