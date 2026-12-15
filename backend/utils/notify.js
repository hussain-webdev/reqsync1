import notificationModel from "../models/notificationModel.js"

// Sends in-app notifications about something that happened in a project.
//   to:  any of "pm", "client", "developer" (the developer assigned to the requirement)
//        or { role, id } objects for a specific user
// The person who did the action is never notified about their own action.
// A failure here is logged but never breaks the request that caused it.
export const notify = async (project, actor, { to, kind, message, requirement = null, developerId = null }) => {
  try {
    const recipients = []
    for (const target of to) {
      if (target === "pm" && project.projectManager) {
        recipients.push({ role: "projectManager", id: project.projectManager })
      } else if (target === "client" && project.client) {
        recipients.push({ role: "client", id: project.client })
      } else if (target === "developer") {
        const id = developerId || requirement?.assignedTo
        if (id) recipients.push({ role: "developer", id })
      } else if (target && typeof target === "object" && target.id) {
        recipients.push(target)
      }
    }

    const seen = new Set()
    const docs = []
    for (const r of recipients) {
      const key = `${r.role}:${r.id}`
      if (seen.has(key)) continue
      seen.add(key)
      if (actor && actor.role === r.role && String(actor.id) === String(r.id)) continue
      docs.push({
        recipientRole: r.role,
        recipientId: r.id,
        project: project?._id || null,
        projectName: project?.name || "",
        kind,
        requirementId: requirement?._id || null,
        message: message.slice(0, 500),
        actorName: actor?.name || "",
      })
    }
    if (docs.length) await notificationModel.insertMany(docs)
  } catch (err) {
    console.error("Could not create notification:", err.message)
  }
}