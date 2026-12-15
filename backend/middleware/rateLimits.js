import rateLimit from "express-rate-limit"

const message = { success: false, message: "Too many attempts. Please try again in a few minutes." }

// UC-10: repeated failed login attempts are temporarily blocked
export const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  skipSuccessfulRequests: true, // only failed logins count
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message,
})

export const registerLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 20,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message,
})

// Change password: wrong current passwords count, so it cannot be used to guess a password
export const passwordLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  skipSuccessfulRequests: true,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message,
})