import validator from "validator"
import bcrypt from "bcrypt"
import clientModel from "../models/clientModel.js"

const registerClient = async (req, res) => {
  try {
    const { name, email, password, phNumber } = req.body

    const exists = await clientModel.findOne({ email })
    if (exists) {
      return res.json({ success: false, message: "Client already exists" })
    }

    if (!validator.isEmail(email)) {
      return res.json({ success: false, message: "Please enter a valid email" })
    }

    if (password.length < 8) {
      return res.json({
        success: false,
        message: "Password must be at least 8 characters long",
      })
    }

    const salt = await bcrypt.genSalt(10)
    const hashedPassword = await bcrypt.hash(password, salt)

    const client = await new clientModel({
      name,
      email,
      password: hashedPassword,
      phNumber,
    }).save()

    res.json({
      success: true,
      message: "Client registered successfully",
      client: {
        id: client._id,
        name: client.name,
        email: client.email,
        phNumber: client.phNumber,
      },
    })
  } catch (error) {
    console.log(error)
    res.json({ success: false, message: error.message })
  }
}

export { registerClient }