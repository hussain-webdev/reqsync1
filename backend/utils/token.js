import jwt from "jsonwebtoken"

const secret = () => {
  const value = process.env.JWT_SECRET
  if (!value) throw new Error("JWT_SECRET is not set")
  return value
}

export const generateToken = (id, role) =>
  jwt.sign({ id: String(id), role }, secret(), {
    expiresIn: process.env.JWT_EXPIRES_IN || "7d",
    algorithm: "HS256",
  })

export const verifyToken = (token) => jwt.verify(token, secret(), { algorithms: ["HS256"] })
