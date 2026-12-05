import { MongoClient } from "mongodb";
import { pathToFileURL } from "node:url";
import User from "../src/models/user.model.js";
import Role from "../src/models/role.model.js";
import AuthorizedMember from "../src/models/authorizedMember.model.js";

const receiptId = "first-manager";
const emailCollation = { locale: "en", strength: 2 };

class BootstrapError extends Error {}

function requireCondition(condition, message) {
  if (!condition) throw new BootstrapError(message);
}

export async function bootstrapManager(client, { mode, database, email }) {
  requireCondition(["--check", "--apply", "--rollback"].includes(mode),
    "Use --check, --apply, or --rollback.");
  requireCondition(database && client.db().databaseName === database,
    "Expected database does not match the configured connection.");
  const normalizedEmail = email?.trim().toLowerCase();
  requireCondition(normalizedEmail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail),
    "Specify the registered account email.");

  const db = client.db();
  const users = db.collection(User.collection.name);
  const roles = db.collection(Role.collection.name);
  const members = db.collection(AuthorizedMember.collection.name);
  const receipts = db.collection("bootstrapoperations");

  async function inspect(session) {
    requireCondition(!await receipts.findOne({ _id: receiptId }, { session }),
      "First Manager bootstrap has already been used.");
    const matchingRoles = await roles.find({ name: "manager" }, { session, collation: emailCollation })
      .limit(2).toArray();
    requireCondition(matchingRoles.length < 2 && (!matchingRoles.length || matchingRoles[0].name === "manager"),
      "Manager role records are ambiguous.");
    const role = matchingRoles[0];
    requireCondition(!role || !await users.findOne({ $or: [{ roleId: role._id }, { secondaryRoleId: role._id, roleId: { $ne: null } }] }, { session, projection: { _id: 1 } }),
      "A Manager account already exists.");

    const accounts = await users.find({ email: normalizedEmail }, {
      session, collation: emailCollation, projection: { email: 1, isVerified: 1, isSample: 1, roleId: 1, secondaryRoleId: 1 },
    }).limit(2).toArray();
    requireCondition(accounts.length === 1, accounts.length
      ? "More than one account matches the email." : "Register the account and verify its email first.");
    const [account] = accounts;
    requireCondition(account.isVerified === true && account.isSample !== true,
      "The account must be verified through the application and must be a real account.");
    requireCondition(account.roleId == null && account.secondaryRoleId == null, "The account already has a role.");
    requireCondition(!await members.findOne({ normalizedEmail, state: "active" }, {
      session, projection: { _id: 1 },
    }), "Resolve the existing active membership authorization before bootstrap.");
    return { account, role };
  }

  if (mode === "--check") {
    await inspect();
    return "Eligible. No changes made.";
  }

  return client.withSession(session => session.withTransaction(async () => {
    if (mode === "--rollback") {
      const receipt = await receipts.findOne({ _id: receiptId }, { session });
      requireCondition(receipt?.status === "applied", "No applied bootstrap is available to roll back.");
      const restoredRole = receipt.hadRoleField ? { $set: { roleId: null } } : { $unset: { roleId: "" } };
      const result = await users.updateOne({
        _id: receipt.userId, email: normalizedEmail, roleId: receipt.roleId, secondaryRoleId: null,
      }, restoredRole, { session, collation: emailCollation });
      requireCondition(result.modifiedCount === 1,
        "The selected account no longer matches the bootstrap grant.");
      await receipts.updateOne({ _id: receiptId }, {
        $set: { status: "rolled-back", rolledBackAt: new Date() },
      }, { session });
      return "Bootstrap role grant rolled back.";
    }

    const { account, role } = await inspect(session);
    const now = new Date();
    const roleId = role?._id ?? (await roles.insertOne({
      name: "manager", description: "Manager account", createdAt: now, updatedAt: now,
    }, { session })).insertedId;
    await receipts.insertOne({
      _id: receiptId, userId: account._id, roleId,
      hadRoleField: Object.hasOwn(account, "roleId"), status: "applied", appliedAt: now,
    }, { session });
    const result = await users.updateOne({
      _id: account._id, email: account.email, isVerified: true, isSample: { $ne: true }, roleId: null, secondaryRoleId: null,
    }, { $set: { roleId } }, { session });
    requireCondition(result.modifiedCount === 1, "Account changed before the role could be assigned.");
    return "First Manager role assigned.";
  }, { readConcern: { level: "snapshot" }, writeConcern: { w: "majority" } }));
}

async function main() {
  const [mode, database, email, ...extra] = process.argv.slice(2);
  requireCondition(extra.length === 0 && mode && database && email,
    "Usage: node scripts/bootstrap-manager.js --check|--apply|--rollback DATABASE EMAIL");
  requireCondition(process.env.MONGO_URI,
    "Run with the confirmed backend MONGO_URI supplied in the process environment.");
  const client = new MongoClient(process.env.MONGO_URI, { serverSelectionTimeoutMS: 10000 });
  try {
    await client.connect();
    console.log(await bootstrapManager(client, { mode, database, email }));
  } finally {
    await client.close();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(error => {
    console.error(error instanceof BootstrapError ? error.message :
      "Manager bootstrap failed. Check database permissions, connectivity, and transaction support.");
    process.exitCode = 1;
  });
}
