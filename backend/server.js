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

// Stop early with a clear message if required settings are missing
const missing = ["MONGODB_URI", "JWT_SECRET"].filter((key) => !process.env[key])
if (missing.length) {
  console.error(`Missing ${missing.join(", ")} in .env. See .env.example.`)
  process.exit(1)
}
if (process.env.JWT_SECRET.length < 32) {
  console.warn("Warning: JWT_SECRET is short. Use at least 32 random characters.")
}

// Frontend addresses allowed to call the API (comma-separated in CLIENT_URL)
const allowedOrigins = (process.env.CLIENT_URL || "http://localhost:5173,http://localhost:5174,http://localhost:3000")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean)

// App config
const app = express()
const port = process.env.PORT || 4000

// Needed behind a host like Render/Railway so rate limiting sees the real IP
if (process.env.TRUST_PROXY) app.set("trust proxy", Number(process.env.TRUST_PROXY) || 1)

// Middlewares
app.use(helmet())
app.use(
  cors({
    origin: (origin, callback) => {
      // allow tools like Postman (no Origin header) and the listed frontends
      if (!origin || allowedOrigins.includes(origin)) return callback(null, true)
      callback(null, false)
    },
  }),
)
app.use(express.json({ limit: "100kb" }))

// API endpoints
app.use("/api/client", clientRouter)
app.use("/api/pm", projectManagerRouter)
app.use("/api/developer", developerRouter)
app.use("/api/project", projectRouter)

// Root endpoint
app.get("/", (req, res) => {
  res.send("API Working")
})

// Unknown routes and errors
app.use(notFoundHandler)
app.use(errorHandler)

// Start server once the database is connected
await connectDB()
app.listen(port, () => console.log(`Server started on port: ${port}`))
