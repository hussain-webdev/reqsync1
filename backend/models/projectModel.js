import mongoose from "mongoose"
import {
  REQUIREMENT_STATUS,
  TASK_STATUS,
  CHANGE_REQUEST_STATUS,
  PRIORITIES,
} from "../constants/status.js"

const { ObjectId } = mongoose.Schema.Types
const ROLES = ["client", "projectManager", "developer"]

// ==================== COMMENT (FR-1.9, UC-07) ====================

const commentSchema = new mongoose.Schema(
  {
    authorRole: { type: String, enum: ROLES, required: true },
    authorId: { type: ObjectId, required: true },
    authorName: { type: String, default: "" },
    text: { type: String, required: true, trim: true, maxlength: 2000 },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
)

// ==================== REQUIREMENT ====================

const requirementSchema = new mongoose.Schema(
  {
    reqId: { type: String }, // human-readable id, e.g. REQ-101
    title: { type: String, required: true, trim: true, maxlength: 200 },
    description: { type: String, required: true, trim: true, maxlength: 5000 },
    category: { type: String, trim: true, default: "General", maxlength: 100 },
    priority: { type: String, enum: PRIORITIES, default: "Medium" },

    // Project Manager's review decision
    status: {
      type: String,
      enum: Object.values(REQUIREMENT_STATUS),
      default: REQUIREMENT_STATUS.PENDING,
    },
    pmRemarks: { type: String, default: "" },
    clarification: { type: String, default: null }, // open question for the client
    clarificationReply: { type: String, default: null }, // client's latest answer

    // Development work
    assignedTo: { type: ObjectId, ref: "Developer", default: null },
    taskStatus: {
      type: String,
      enum: Object.values(TASK_STATUS),
      default: TASK_STATUS.NOT_ASSIGNED,
    },
    reworkReason: { type: String, default: null },

    submittedBy: { type: ObjectId, ref: "Client", default: null },
    submittedOn: { type: String }, // YYYY-MM-DD, kept for the client frontend

    comments: { type: [commentSchema], default: [] },
  },
  { timestamps: true },
)

// ==================== CHANGE REQUEST (FR-2, UC-11, UC-12) ====================

const changeRequestSchema = new mongoose.Schema(
  {
    crId: { type: String }, // human-readable id, e.g. CR-201
    requirementId: { type: ObjectId, required: true },
    title: { type: String, required: true, trim: true, maxlength: 200 },
    description: { type: String, required: true, trim: true, maxlength: 5000 },
    reason: { type: String, required: true, trim: true, maxlength: 2000 },
    // Optional new wording; applied to the requirement when the change is approved
    newTitle: { type: String, default: null },
    newDescription: { type: String, default: null },

    status: {
      type: String,
      enum: Object.values(CHANGE_REQUEST_STATUS),
      default: CHANGE_REQUEST_STATUS.PENDING,
    },
    pmRemarks: { type: String, default: "" },
    requestedBy: { type: ObjectId, ref: "Client", default: null },
    date: { type: String }, // YYYY-MM-DD, kept for the client frontend
    decidedBy: { type: ObjectId, ref: "ProjectManager", default: null },
    decidedAt: { type: Date, default: null },
  },
  { timestamps: true },
)

// ==================== MILESTONE / PROJECT PLAN (FR-6.2) ====================

const milestoneSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 200 },
    description: { type: String, trim: true, default: "", maxlength: 2000 },
    dueDate: { type: String, required: true }, // YYYY-MM-DD
    status: { type: String, enum: ["planned", "in-progress", "completed"], default: "planned" },
    // Requirements delivered by this milestone; its progress is worked out from them
    requirements: [{ type: ObjectId }],
    completedAt: { type: Date, default: null },
  },
  { timestamps: true },
)

// ==================== ACTIVITY / AUDIT LOG (FR-5, UC-09) ====================
// Append-only: no API route edits or deletes these entries (NFR-9).

const activitySchema = new mongoose.Schema({
  at: { type: Date, default: Date.now },
  actorRole: { type: String, enum: [...ROLES, "system"], required: true },
  actorId: { type: ObjectId, default: null },
  actorName: { type: String, default: "" },
  action: { type: String, required: true }, // e.g. "requirement.approved"
  requirementId: { type: ObjectId, default: null },
  changeRequestId: { type: ObjectId, default: null },
  message: { type: String, required: true },
})

// ==================== PROJECT ====================

const projectSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 200 },
    description: { type: String, required: true, trim: true, maxlength: 5000 },
    status: {
      type: String,
      enum: ["Pending", "In Progress", "Completed"],
      default: "Pending",
    },
    startDate: { type: Date, required: true },
    endDate: { type: Date, required: true },

    projectManager: { type: ObjectId, ref: "ProjectManager", default: null },
    client: { type: ObjectId, ref: "Client", default: null },
    developers: [{ type: ObjectId, ref: "Developer" }], // filled when work is assigned

    progress: { type: Number, default: 0, min: 0, max: 100 },

    requirements: { type: [requirementSchema], default: [] },
    changeRequests: { type: [changeRequestSchema], default: [] },
    milestones: { type: [milestoneSchema], default: [] },
    activity: { type: [activitySchema], default: [] },
  },
  { minimize: false, timestamps: true },
)

projectSchema.index({ projectManager: 1 })
projectSchema.index({ "requirements.assignedTo": 1 })

const projectModel = mongoose.models.Project || mongoose.model("Project", projectSchema)

export default projectModel