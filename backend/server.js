import "dotenv/config"
import express from "express"
import cors from "cors"
import helmet from "helmet"
import connectDB from "./config/mongodb.js"
import clientRouter from "./routes/clientRouter.js"
import projectManagerRouter from "./routes/projectManagerRouter.js"
import developerRouter from "./routes/developerRouter.js"
import projectRouter from "./routes/projectRouter.js"
import { notFoundHandler, errorHandler } from "./middleware/errorHandler.js"

// Warn clearly if required settings are missing (requests will then fail with a clear error)
const missing = ["MONGODB_URI", "JWT_SECRET"].filter((key) => !process.env[key])
if (missing.length) {
  console.error(`Missing ${missing.join(", ")}. Add them to .env (local) or to the Vercel project's Environment Variables.`)
}
if (process.env.JWT_SECRET && process.env.JWT_SECRET.length < 32) {
  console.warn("Warning: JWT_SECRET is short. Use at least 32 random characters.")
}

// Frontend addresses allowed to call the API (comma-separated in CLIENT_URL).
// A trailing slash is ignored, so "https://my-app.vercel.app/" also works.
const allowedOrigins = (process.env.CLIENT_URL || "http://localhost:5173,http://localhost:5174,http://localhost:3000")
  .split(",")
  .map((s) => s.trim().replace(/\/+$/, ""))
  .filter(Boolean)

// App config
const app = express()
const port = process.env.PORT || 4000

// Needed behind a host like Vercel/Render/Railway so rate limiting sees the real IP
if (process.env.TRUST_PROXY || process.env.VERCEL) app.set("trust proxy", Number(process.env.TRUST_PROXY) || 1)

// Middlewares
app.use(helmet())
app.use(
  cors({
    origin: (origin, callback) => {
      // allow tools like Postman (no Origin header) and the listed frontends
      if (!origin || allowedOrigins.includes(origin)) return callback(null, true)
      console.warn(`CORS: blocked request from ${origin}. Add it to CLIENT_URL to allow it.`)
      callback(null, false)
    },
  }),
)
app.use(express.json({ limit: "100kb" }))

// Root endpoint (also a quick health check that needs no database)
app.get("/", (req, res) => {
  res.send("API Working")
})

// Make sure the database is connected before any API request is handled.
// The connection is opened once and then reused.
app.use(async (req, res, next) => {
  if (missing.length) {
    return res.status(500).json({ success: false, message: `Server is missing settings: ${missing.join(", ")}` })
  }
  try {
    await connectDB()
    next()
  } catch {
    res.status(503).json({ success: false, message: "Database is not reachable right now. Please try again." })
  }
})

// API endpoints
app.use("/api/client", clientRouter)
app.use("/api/pm", projectManagerRouter)
app.use("/api/developer", developerRouter)
app.use("/api/project", projectRouter)

// Unknown routes and errors
app.use(notFoundHandler)
app.use(errorHandler)

// Local: start a normal server. Vercel: no listen(); Vercel calls the exported app for each request.
if (!process.env.VERCEL) {
  connectDB().catch(() => {}) // connect early so the first request is fast
  app.listen(port, () => console.log(`Server started on port: ${port}`))
}

export default app