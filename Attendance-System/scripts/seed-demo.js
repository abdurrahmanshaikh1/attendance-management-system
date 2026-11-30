import mongoose from "mongoose";
import config from "../src/config/environment.js";
import Role from "../src/models/role.model.js";
import User from "../src/models/user.model.js";

const accounts = [
  { email: "manager@attendance.example.test", firstName: "Ayush", lastName: "Ahirwar", role: "manager" },
  { email: "teacher@attendance.example.test", firstName: "Aditya", lastName: "Ahirwar", role: "teacher" },
  { email: "student@attendance.example.test", firstName: "Abdur", lastName: "Rahman", role: "student" },
];

try {
  const password = process.env.DEMO_ACCOUNT_PASSWORD;
  if (!password || password.length < 8 || Buffer.byteLength(password) > 72) {
    throw new Error("Set DEMO_ACCOUNT_PASSWORD to a password between 8 characters and 72 bytes.");
  }
  if (!config.MONGO_URI) throw new Error("Set MONGO_URI before seeding.");
  await mongoose.connect(config.MONGO_URI, { serverSelectionTimeoutMS: 10000 });
  await Promise.all([Role.init(), User.init()]);

  for (const { role, email, firstName, lastName } of accounts) {
    const roleDocument = await Role.findOneAndUpdate(
      { name: role },
      { $setOnInsert: { name: role, description: `${role[0].toUpperCase()}${role.slice(1)} account` } },
      { upsert: true, returnDocument: "after", runValidators: true },
    );
    let user = await User.findOne({ email }).collation({ locale: "en", strength: 2 }).select("+password");
    if (!user) {
      user = new User({ email, firstName, lastName, phoneNumber: `demo:${role}`, faceDescriptor: [] });
    }
    user.roleId = roleDocument._id;
    user.isVerified = true;
    if (!(await user.comparePassword(password))) user.password = password;
    if (user.isNew || user.isModified()) await user.save();
    console.log(`Ready: ${role} (${email})`);
  }
} catch (error) {
  console.error("Demo account seeding failed:", error.code ?? error.name, error.message?.startsWith("Set ") ? error.message : "");
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
