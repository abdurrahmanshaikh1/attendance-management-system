import Role from "../models/role.model.js";

const requiredRoles = {
  manager: "Manager account",
  teacher: "Teacher account",
  student: "Student account",
  admin: "Reserved Admin account",
};

export async function ensureRoleDefinitions() {
  // Build the unique name index before writes, without changing existing definitions or IDs.
  await Role.createIndexes();
  const names = Object.keys(requiredRoles);
  const existing = await Role.find({ name: { $in: names } })
    .collation({ locale: "en", strength: 2 }).select("name").lean();
  if (existing.some(({ name }) => !names.includes(name))) {
    throw new Error("Noncanonical role definitions require database review before startup.");
  }
  for (const [name, description] of Object.entries(requiredRoles)) {
    const now = new Date();
    try {
      await Role.updateOne({ name }, { $setOnInsert: { name, description, createdAt: now, updatedAt: now } },
        { upsert: true, runValidators: true, timestamps: false });
    } catch (error) {
      if (error.code !== 11000 || !await Role.exists({ name })) throw error;
    }
  }
}
