// Single source of truth for every status value in ReqSync.
//
// A requirement is stored with two fields:
//   status      - the Project Manager's review decision
//   taskStatus  - how far the development work has gone
// Together they give the seven statuses from the SRS (FR-1.5), see clientStatusLabel().

export const REQUIREMENT_STATUS = Object.freeze({
  PENDING: "pending",
  CLARIFICATION: "clarification",
  APPROVED: "approved",
  REJECTED: "rejected",
})

export const TASK_STATUS = Object.freeze({
  NOT_ASSIGNED: "not-assigned",
  ASSIGNED: "assigned",
  IN_PROGRESS: "in-progress",
  READY_FOR_REVIEW: "ready-for-review",
  COMPLETED: "completed",
})

export const CHANGE_REQUEST_STATUS = Object.freeze({
  PENDING: "pending",
  APPROVED: "approved",
  REJECTED: "rejected",
})

export const PRIORITIES = Object.freeze(["Low", "Medium", "High"])

// Task statuses a developer may move a requirement to, from each current task status.
export const DEVELOPER_TRANSITIONS = Object.freeze({
  [TASK_STATUS.ASSIGNED]: [TASK_STATUS.IN_PROGRESS, TASK_STATUS.READY_FOR_REVIEW],
  [TASK_STATUS.IN_PROGRESS]: [TASK_STATUS.READY_FOR_REVIEW],
})

// Task statuses that still count as open work for a developer.
export const OPEN_TASK_STATUSES = Object.freeze([
  TASK_STATUS.ASSIGNED,
  TASK_STATUS.IN_PROGRESS,
  TASK_STATUS.READY_FOR_REVIEW,
])

// The seven statuses from the SRS, as the client dashboard shows them.
export const CLIENT_STATUS_LABELS = Object.freeze([
  "Pending",
  "Clarification Needed",
  "Approved",
  "In Progress",
  "Ready for Review",
  "Completed",
  "Rejected",
])

export const clientStatusLabel = (requirement) => {
  switch (requirement.status) {
    case REQUIREMENT_STATUS.REJECTED:
      return "Rejected"
    case REQUIREMENT_STATUS.CLARIFICATION:
      return "Clarification Needed"
    case REQUIREMENT_STATUS.PENDING:
      return "Pending"
    default:
      break
  }
  switch (requirement.taskStatus) {
    case TASK_STATUS.IN_PROGRESS:
      return "In Progress"
    case TASK_STATUS.READY_FOR_REVIEW:
      return "Ready for Review"
    case TASK_STATUS.COMPLETED:
      return "Completed"
    default:
      return "Approved"
  }
}

export const changeRequestLabel = (status) =>
  ({ pending: "Pending", approved: "Approved", rejected: "Rejected" })[status] || status
