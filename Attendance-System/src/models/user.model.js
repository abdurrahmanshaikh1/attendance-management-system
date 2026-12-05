import mongoose from "mongoose";
import bcrypt from "bcrypt";

const userSchema = new mongoose.Schema(
  {
    isSample: {type:Boolean,default:false},
    firstName: {
      type: String,
      required: true,
      trim: true,
    },
    lastName: {
      type: String,
      required: true,
      trim: true,
    },
    email: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      unique: true,
    },
    phoneNumber: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    rollNo: {
      type: String,
      trim: true,
    },
    password: {
      type: String,
      select: false,
    },
    credentialVersion: { type: Number, default: 0 },
    roleRevokedAt: Date,
    signupPasswordRequired: { type: Boolean, select: false },
    provisionedRoleId: { type: mongoose.Schema.Types.ObjectId, ref: "role", select: false },
    membershipClaim: {
      type: new mongoose.Schema({
        authorizationId: { type: mongoose.Schema.Types.ObjectId, ref: "AuthorizedMember", required: true },
        startedAt: Date,
        appliedAt: Date,
      }, { _id: false }),
      select: false,
    },
    faceDescriptor: {
      type: [Number], // 128-d vector
      required: true,
    },
    isVerified: {
      type: Boolean,
      default: false,
    },
    roleId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "role",
      index: true,
    },
    secondaryRoleId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "role",
    },
    resume: [{
      type: mongoose.Schema.Types.ObjectId,
      ref: "resume"
    }],
  },
  {
    timestamps: true,
  },
);

userSchema.pre("save", async function () {
  if (!this.isModified("password")) return;

  this.password = await bcrypt.hash(this.password, 10);

});

userSchema.methods.comparePassword = async function (password) {
  return Boolean(this.password) && bcrypt.compare(password, this.password);
};
const UserModel = mongoose.model("users", userSchema);
export default UserModel;
