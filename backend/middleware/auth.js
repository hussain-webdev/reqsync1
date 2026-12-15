import mongoose from "mongoose"
import { verifyToken } from "../utils/token.js"
import { HttpError, unauthorized, forbidden } from "../utils/httpError.js"

// Builds the auth middleware for one role. On success it sets:
//   req[key]  - the user document (without password), e.g. req.client
//   req.user  - { role, id, name }, used for activity logging and comments
export const makeAuth = ({ role, model, key, label }) =>
  async function auth(req, res, next) {
    const header = req.headers.authorization
    if (!header || !header.startsWith("Bearer ")) {
      throw unauthorized("Not authorized, token missing")
    }

    let decoded
    try {
      decoded = verifyToken(header.slice(7))
    } catch {
      throw unauthorized("Invalid or expired token")
    }

    if (decoded.role !== role) throw forbidden("Access denied")
    if (!mongoose.isValidObjectId(decoded.id)) throw unauthorized("Invalid or expired token")

    const user = await model.findById(decoded.id).select("-password")
    if (!user) throw unauthorized(`${label} not found`)
    if (user.status && user.status !== "active") throw forbidden("Account is inactive")

    req[key] = user
    req.user = { role, id: user._id, name: user.name }
    next()
  }

export { HttpError }
