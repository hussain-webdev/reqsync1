import mongoose from "mongoose"

const { ObjectId } = mongoose.Schema.Types

// In-app notifications. One document per recipient, created by utils/notify.js
// when something happens that the user should know about.
const notificationSchema = new mongoose.Schema(
  {
    recipientRole: { type: String, enum: ["client", "projectManager", "developer"], required: true },
    recipientId: { type: ObjectId, required: true },
    project: { type: ObjectId, ref: "Project", default: null },
    projectName: { type: String, default: "" },
    // What the notification is about, so the frontend can open the right tab:
    // requirement | change-request | task | comment | milestone | team
    kind: { type: String, required: true },
    requirementId: { type: ObjectId, default: null },
    message: { type: String, required: true, maxlength: 500 },
    actorName: { type: String, default: "" },
    read: { type: Boolean, default: false },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
)

notificationSchema.index({ recipientId: 1, recipientRole: 1, createdAt: -1 })

const notificationModel =
  mongoose.models.Notification || mongoose.model("Notification", notificationSchema)

export default notificationModel