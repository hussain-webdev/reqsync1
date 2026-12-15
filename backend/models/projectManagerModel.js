import mongoose from "mongoose"

const projectManagerSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^\S+@\S+\.\S+$/, "Invalid email format"],
    },
    // not returned by queries unless .select("+password") is used (login only)
    password: { type: String, required: true, select: false },
    phNumber: { type: String, required: true, trim: true, maxlength: 20 },
    designation: { type: String, default: "Project Manager", trim: true, maxlength: 100 },
    department: { type: String, default: "", trim: true, maxlength: 100 },
    // store a URL or file path, not a base64 image
    profileImage: { type: String, default: "", trim: true, maxlength: 500 },
    lastLogin: { type: Date },
    status: { type: String, enum: ["active", "inactive"], default: "active" },

    // The PM's team. Projects are not stored here: Project.projectManager is the single source.
    developers: [{ type: mongoose.Schema.Types.ObjectId, ref: "Developer" }],
  },
  {
    timestamps: true,
    toJSON: {
      virtuals: true,
      transform: (doc, ret) => {
        delete ret.password
        delete ret.__v
        delete ret.id
        return ret
      },
    },
  },
)

// kept as a virtual so the frontend still gets joinDate
projectManagerSchema.virtual("joinDate").get(function () {
  return this.createdAt
})

const projectManagerModel =
  mongoose.models.ProjectManager || mongoose.model("ProjectManager", projectManagerSchema)

export default projectManagerModel
