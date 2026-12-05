import mongoose from "mongoose";

const ref = (model) => ({ type: mongoose.Schema.Types.ObjectId, ref: model });
const schema = new mongoose.Schema({
  normalizedEmail: { type: String, required: true, trim: true, lowercase: true, maxlength: 254, unique: true },
  role: { type: String, enum: ["student", "teacher"], required: true },
  classId: { ...ref("classes"), required() { return this.role === "student"; } },
  state: { type: String, enum: ["active", "inactive"], default: "active", required: true },
  revokedAt: Date,
  approvedUserId: ref("users"),
  approvedRoleId: ref("role"),
  claimStartedAt: Date,
  claimingUserId: ref("users"),
  claimedUserId: ref("users"),
  claimedAt: Date,
  createdBy: { ...ref("users"), required: true },
  updatedBy: { ...ref("users"), required: true },
}, { timestamps: true, collection: "authorizedmembers" });

schema.index({ role: 1, normalizedEmail: 1 });

export default mongoose.model("AuthorizedMember", schema);
