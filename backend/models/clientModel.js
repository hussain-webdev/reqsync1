import mongoose from "mongoose"

const clientSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      maxlength: 254,
    },
    // never returned by queries unless .select("+password") is used (login only)
    password: { type: String, required: true, select: false },
    company: { type: String, trim: true, default: "", maxlength: 200 },
    status: { type: String, enum: ["active", "inactive"], default: "active" },

    // Set by the project manager (POST /api/pm/link-client), not by the client
    project: { type: mongoose.Schema.Types.ObjectId, ref: "Project", default: null },
  },
  {
    timestamps: true,
    toJSON: {
      transform: (doc, ret) => {
        delete ret.password
        delete ret.__v
        return ret
      },
    },
  },
)

const Client = mongoose.models.Client || mongoose.model("Client", clientSchema)

export default Client
