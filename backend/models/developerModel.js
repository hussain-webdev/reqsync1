import mongoose from "mongoose"

// A developer's tasks, activity and change notices are read from the projects
// they are assigned to, so they are not copied onto this document.

const developerSchema = new mongoose.Schema(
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
    password: { type: String, required: true, select: false },
    phoneNumber: { type: String, required: true, trim: true, maxlength: 20 },
    skills: {
      type: [String],
      required: true,
      validate: {
        validator: (value) => value.length > 0 && value.some((s) => s.trim() !== ""),
        message: "At least one skill is required",
      },
    },
    status: { type: String, enum: ["active", "inactive"], default: "active" },

    // The PM whose team this developer is in (set by add-developer)
    projectManager: { type: mongoose.Schema.Types.ObjectId, ref: "ProjectManager", default: null },

    // Projects this developer has been assigned work on
    projects: [{ type: mongoose.Schema.Types.ObjectId, ref: "Project" }],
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

const developerModel = mongoose.models.Developer || mongoose.model("Developer", developerSchema)

export default developerModel
