import mongoose from "mongoose"
import validator from "validator"
import { badRequest } from "./httpError.js"

export const PASSWORD_MIN_LENGTH = 8

// Returns the trimmed string, or throws a 400 error.
// Rejects anything that is not a string, so objects like { "$ne": null } never reach a query.
export const text = (value, field, { required = true, max = 2000 } = {}) => {
  if (value === undefined || value === null || value === "") {
    if (required) throw badRequest(`${field} is required`)
    return undefined
  }
  if (typeof value !== "string") throw badRequest(`${field} must be text`)
  const trimmed = value.trim()
  if (required && !trimmed) throw badRequest(`${field} is required`)
  if (trimmed.length > max) throw badRequest(`${field} must be at most ${max} characters`)
  return trimmed
}

export const email = (value, field = "Email") => {
  const v = text(value, field, { max: 254 }).toLowerCase()
  if (!validator.isEmail(v)) throw badRequest("Invalid email format")
  return v
}

export const password = (value) => {
  if (typeof value !== "string" || !value) throw badRequest("Password is required")
  if (value.length < PASSWORD_MIN_LENGTH) {
    throw badRequest(`Password must be at least ${PASSWORD_MIN_LENGTH} characters`)
  }
  if (value.length > 128) throw badRequest("Password is too long")
  return value
}

export const objectId = (value, field = "ID") => {
  if (typeof value !== "string" || !mongoose.isValidObjectId(value)) {
    throw badRequest(`Invalid ${field}`)
  }
  return value
}

export const oneOf = (value, allowed, field) => {
  if (!allowed.includes(value)) throw badRequest(`${field} must be one of: ${allowed.join(", ")}`)
  return value
}

export const stringList = (value, field) => {
  if (!Array.isArray(value)) throw badRequest(`${field} must be a list`)
  const items = value
    .filter((v) => typeof v === "string")
    .map((v) => v.trim())
    .filter(Boolean)
  if (items.length === 0) throw badRequest(`Please provide at least one ${field.replace(/s$/, "")}`)
  return items
}
