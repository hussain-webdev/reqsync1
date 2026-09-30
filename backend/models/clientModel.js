import mongoose from "mongoose"

const clientSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    email: { type: String, required: true, unique: true },
    password: { type: String, required: true },
    phNumber: { type: String, required: true },
  },
  { minimize: false },
)

const clientModel = mongoose.models.client || mongoose.model("client", clientSchema)

export default clientModel