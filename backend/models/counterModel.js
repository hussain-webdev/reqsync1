import mongoose from "mongoose"

// Atomic sequence numbers, e.g. { _id: "<projectId>:req", seq: 3 } -> REQ-103
const counterSchema = new mongoose.Schema(
  {
    _id: { type: String, required: true },
    seq: { type: Number, default: 0 },
  },
  { versionKey: false },
)

const counterModel = mongoose.models.Counter || mongoose.model("Counter", counterSchema)

export default counterModel
