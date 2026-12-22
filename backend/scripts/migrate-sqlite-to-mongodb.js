import dotenv from "dotenv";
import { MongoClient } from "mongodb";
import Database from "better-sqlite3";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const backendDirectory = dirname(dirname(fileURLToPath(import.meta.url)));
dotenv.config({ path: join(backendDirectory, ".env") });

const uri = process.env.MONGODB_URI;
if (!uri) {
  throw new Error("Set MONGODB_URI in backend/.env before migrating.");
}

const sqlite = new Database(
  join(backendDirectory, "data", "research-agent.sqlite"),
  { readonly: true },
);
const client = new MongoClient(uri, { serverSelectionTimeoutMS: 10000 });

function asDate(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw new Error("SQLite contains an invalid date; migration stopped.");
  }
  return date;
}

async function upsertDocuments(collection, documents) {
  if (!documents.length) return;
  await collection.bulkWrite(
    documents.map((document) => ({
      updateOne: {
        filter: { _id: document._id },
        update: { $setOnInsert: document },
        upsert: true,
      },
    })),
    { ordered: false },
  );
}

try {
  await client.connect();
  const database = client.db(process.env.MONGODB_DB || "research_agent");
  await Promise.all([
    database.collection("users").createIndex({ email: 1 }, { unique: true }),
    database.collection("sessions").createIndex(
      { expiresAt: 1 },
      { expireAfterSeconds: 0 },
    ),
    database
      .collection("conversations")
      .createIndex({ userId: 1, updatedAt: -1 }),
    database
      .collection("messages")
      .createIndex({ conversationId: 1, sequence: 1 }),
  ]);

  const users = sqlite
    .prepare("SELECT id, email, password_hash, password_salt, created_at FROM users")
    .all()
    .map((user) => ({
      _id: user.id,
      email: user.email,
      passwordHash: user.password_hash,
      passwordSalt: user.password_salt,
      createdAt: asDate(user.created_at),
    }));
  const sessions = sqlite
    .prepare("SELECT token_hash, user_id, expires_at FROM sessions")
    .all()
    .map((session) => ({
      _id: session.token_hash,
      userId: session.user_id,
      expiresAt: asDate(session.expires_at),
    }));
  const conversations = sqlite
    .prepare(
      "SELECT id, user_id, title, created_at, updated_at FROM conversations",
    )
    .all()
    .map((conversation) => ({
      _id: conversation.id,
      userId: conversation.user_id,
      title: conversation.title,
      createdAt: asDate(conversation.created_at),
      updatedAt: asDate(conversation.updated_at),
    }));

  const sequenceByConversation = new Map();
  const messages = sqlite
    .prepare(
      "SELECT id, conversation_id, role, content, created_at FROM messages ORDER BY conversation_id, rowid",
    )
    .all()
    .map((message) => {
      const sequence = sequenceByConversation.get(message.conversation_id) || 0;
      sequenceByConversation.set(message.conversation_id, sequence + 1);
      return {
        _id: message.id,
        conversationId: message.conversation_id,
        sequence,
        role: message.role,
        content: message.content,
        createdAt: asDate(message.created_at),
      };
    });

  await upsertDocuments(database.collection("users"), users);
  await upsertDocuments(database.collection("sessions"), sessions);
  await upsertDocuments(database.collection("conversations"), conversations);
  await upsertDocuments(database.collection("messages"), messages);

  console.log(
    `Migration complete: ${users.length} users, ${conversations.length} conversations, ${messages.length} messages.`,
  );
} finally {
  sqlite.close();
  await client.close();
}
