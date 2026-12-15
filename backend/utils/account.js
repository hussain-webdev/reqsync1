import bcrypt from "bcryptjs"
import { password as passwordField } from "./validate.js"
import { badRequest } from "./httpError.js"

// PUT /change-password   body: { currentPassword, newPassword }
// Shared by all three roles. The user must prove they know the current password.
export const changePasswordHandler = (model, key) => async (req, res) => {
  const { currentPassword } = req.body
  if (typeof currentPassword !== "string" || !currentPassword) {
    throw badRequest("Current password is required")
  }
  const newPassword = passwordField(req.body.newPassword)

  const user = await model.findById(req[key]._id).select("+password")
  if (!(await bcrypt.compare(currentPassword, user.password))) {
    throw badRequest("Current password is incorrect")
  }
  if (await bcrypt.compare(newPassword, user.password)) {
    throw badRequest("New password must be different from the current password")
  }

  await model.updateOne({ _id: user._id }, { password: await bcrypt.hash(newPassword, 10) })
  res.json({ success: true, message: "Password changed successfully" })
}