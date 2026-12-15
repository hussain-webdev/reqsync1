import mongoose from "mongoose"

// 404 for any route that does not exist
export const notFoundHandler = (req, res) => {
  res.status(404).json({ success: false, message: "Route not found" })
}

// One place that turns errors into responses. Technical details are logged on the
// server and never sent to the user (NFR-6).
// eslint-disable-next-line no-unused-vars
export const errorHandler = (err, req, res, next) => {
  if (err.expose && err.status) {
    return res.status(err.status).json({ success: false, message: err.message })
  }
  if (err instanceof mongoose.Error.ValidationError) {
    const message = Object.values(err.errors).map((e) => e.message).join(", ")
    return res.status(400).json({ success: false, message })
  }
  if (err instanceof mongoose.Error.VersionError) {
    return res.status(409).json({
      success: false,
      message: "This project was changed by someone else at the same time. Please try again.",
    })
  }
  if (err instanceof mongoose.Error.CastError) {
    return res.status(400).json({ success: false, message: "Invalid ID" })
  }
  if (err?.code === 11000) {
    return res.status(409).json({ success: false, message: "This record already exists" })
  }
  if (err?.type === "entity.parse.failed") {
    return res.status(400).json({ success: false, message: "Invalid JSON in request body" })
  }
  if (err?.type === "entity.too.large") {
    return res.status(413).json({ success: false, message: "Request body is too large" })
  }

  console.error(`[${new Date().toISOString()}] ${req.method} ${req.originalUrl}`, err)
  res.status(500).json({ success: false, message: "Something went wrong. Please try again." })
}
