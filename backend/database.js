import "dotenv/config";
import { MongoClient } from "mongodb";

let client;
let database;

export async function connectDatabase() {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error("MONGODB_URI is missing. Add it to backend/.env.");
  }

  client = new MongoClient(uri, { serverSelectionTimeoutMS: 10000 });
  await client.connect();
  database = client.db(process.env.MONGODB_DB || "research_agent");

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
}

export function getDatabase() {
  if (!database) {
    throw new Error("MongoDB has not connected yet.");
  }
  return database;
}

export function getMongoClient() {
  if (!client) {
    throw new Error("MongoDB has not connected yet.");
  }
  return client;
}
