import { MongoClient } from "mongodb";
import { pathToFileURL } from "node:url";
import User from "../src/models/user.model.js";
import Role from "../src/models/role.model.js";

const collation = { locale: "en", strength: 2 };
const counterpart = new Map([["manager", "admin"], ["admin", "manager"]]);

class RoleAssignmentError extends Error {}

function requireCondition(condition, message) {
  if (!condition) throw new RoleAssignmentError(message);
}

export async function manageSecondaryRole(client, { mode, database, email }) {
  requireCondition(["--check", "--grant", "--revoke"].includes(mode), "Use --check, --grant, or --revoke.");
  requireCondition(database && client.db().databaseName === database,
    "Expected database does not match the configured connection.");
  const normalizedEmail = email?.trim().toLowerCase();
  requireCondition(normalizedEmail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail),
    "Specify the registered account email.");

  const db = client.db();
  const users = db.collection(User.collection.name);
  const roles = db.collection(Role.collection.name);

  async function inspect(session) {
    const accounts = await users.find({ email: normalizedEmail }, {
      session, collation, projection: { email: 1, isVerified: 1, isSample: 1, roleId: 1, secondaryRoleId: 1 },
    }).limit(2).toArray();
    requireCondition(accounts.length === 1, accounts.length
      ? "More than one account matches the email." : "Register and verify the account first.");
    const [account] = accounts;
    requireCondition(mode === "--revoke" || (account.isVerified === true && account.isSample !== true),
      "The account must be verified through the application and must be a real account.");
    const primary = await roles.findOne({ _id: account.roleId ?? null }, { session });
    const name = counterpart.get(primary?.name);
    requireCondition(name, "An existing Manager or Admin primary role is required.");
    const matchingRoles = await roles.find({ name }, { session, collation }).limit(2).toArray();
    requireCondition(matchingRoles.length < 2 && (!matchingRoles.length || matchingRoles[0].name === name),
      "The secondary role definition is ambiguous.");
    const [secondary] = matchingRoles;
    const granted = !!secondary && String(account.secondaryRoleId) === String(secondary._id);
    if (mode === "--revoke") {
      requireCondition(granted, "There is no matching secondary role to revoke.");
    } else {
      requireCondition(granted || account.secondaryRoleId == null,
        "The existing secondary role conflicts with this operation.");
    }
    return { account, primary, secondary, name, granted };
  }

  if (mode === "--check") {
    const { primary, name, granted } = await inspect();
    return granted
      ? "Account already has both roles. Primary: " + primary.name + ". No changes made."
      : "Eligible to add " + name + " to the existing " + primary.name + " role. No changes made.";
  }

  return client.withSession(session => session.withTransaction(async () => {
    const { account, primary, secondary, name, granted } = await inspect(session);
    const unchanged = { _id: account._id, email: account.email, roleId: primary._id };
    if (mode === "--revoke") {
      const result = await users.updateOne({ ...unchanged, secondaryRoleId: secondary._id },
        { $unset: { secondaryRoleId: "" } }, { session });
      requireCondition(result.modifiedCount === 1, "Account changed before the secondary role could be removed.");
      return "Secondary role removed. Primary role preserved.";
    }
    if (granted) return "Account already has both roles. No changes made.";
    const now = new Date();
    const roleId = secondary?._id ?? (await roles.insertOne({
      name, description: name === "admin" ? "Reserved Admin account" : "Manager account",
      createdAt: now, updatedAt: now,
    }, { session })).insertedId;
    const result = await users.updateOne({ ...unchanged, secondaryRoleId: null, isVerified: true, isSample: { $ne: true } },
      { $set: { secondaryRoleId: roleId } }, { session });
    requireCondition(result.modifiedCount === 1, "Account changed before the secondary role could be assigned.");
    return "Secondary role assigned. Primary role preserved.";
  }, { readConcern: { level: "snapshot" }, writeConcern: { w: "majority" } }));
}

async function main() {
  const [mode, database, email, ...extra] = process.argv.slice(2);
  requireCondition(extra.length === 0 && mode && database && email,
    "Usage: node scripts/manage-secondary-role.js --check|--grant|--revoke DATABASE EMAIL");
  requireCondition(process.env.MONGO_URI,
    "Run with the confirmed backend MONGO_URI supplied in the process environment.");
  const client = new MongoClient(process.env.MONGO_URI, { serverSelectionTimeoutMS: 10000 });
  try {
    await client.connect();
    console.log(await manageSecondaryRole(client, { mode, database, email }));
  } finally {
    await client.close();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(error => {
    console.error(error instanceof RoleAssignmentError ? error.message :
      "Role assignment failed. Check database permissions, connectivity, and transaction support.");
    process.exitCode = 1;
  });
}
