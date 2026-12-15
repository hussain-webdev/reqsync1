// Activity / audit log (FR-5.1). Every significant event is appended to project.activity
// with a timestamp and the acting user. Nothing in the API edits or deletes entries.

export const today = () => new Date().toISOString().slice(0, 10)

// The logged-in user, as set by the auth middleware
export const actorOf = (req) => req.user

export const logActivity = (project, actor, action, message, refs = {}) => {
  project.activity.push({
    at: new Date(),
    actorRole: actor?.role || "system",
    actorId: actor?.id || null,
    actorName: actor?.name || "",
    action,
    message,
    requirementId: refs.requirementId || null,
    changeRequestId: refs.changeRequestId || null,
  })
}

// Newest first, as plain objects for API responses
export const formatActivity = (entries, limit = 100) =>
  [...entries]
    .sort((a, b) => new Date(b.at) - new Date(a.at))
    .slice(0, limit)
    .map((e) => ({
      _id: e._id,
      at: e.at,
      actorRole: e.actorRole,
      actorName: e.actorName,
      action: e.action,
      message: e.message,
      requirementId: e.requirementId,
      changeRequestId: e.changeRequestId,
    }))
