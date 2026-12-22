import {
  createHash,
  randomBytes,
  randomUUID,
  scrypt as scryptCallback,
  timingSafeEqual,
} from "node:crypto";
import { promisify } from "node:util";
import express from "express";
import dotenv from "dotenv";
import graph from "./graph.js";
import { connectDatabase, getDatabase, getMongoClient } from "./database.js";

dotenv.config();
const app = express();
const PORT = process.env.PORT || 5000;
const scrypt = promisify(scryptCallback);
const SESSION_DAYS = 30;

app.use(express.json({ limit: "1mb" }));

const allowedOrigins = new Set(
  (process.env.FRONTEND_URL || "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean),
);

app.use((req, res, next) => {
  const origin = req.get("origin");
  if (origin && allowedOrigins.has(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    res.setHeader(
      "Access-Control-Allow-Headers",
      "Content-Type, Authorization",
    );
  }
  if (req.method === "OPTIONS") {
    return res.sendStatus(origin && !allowedOrigins.has(origin) ? 403 : 204);
  }
  next();
});

function hashToken(token) {
  return createHash("sha256").update(token).digest("hex");
}

async function hashPassword(password, salt) {
  const key = await scrypt(password, salt, 64, { maxmem: 64 * 1024 * 1024 });
  return key.toString("hex");
}

async function issueSession(userId) {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(
    Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000,
  );
  await getDatabase()
    .collection("sessions")
    .insertOne({ _id: hashToken(token), userId, expiresAt });
  return token;
}

async function requireAuth(req, res, next) {
  const authorization = req.get("authorization") || "";
  const match = authorization.match(/^Bearer\s+(.+)$/i);
  if (!match) {
    return res.status(401).json({ error: "Please sign in to continue." });
  }

  try {
    const tokenHash = hashToken(match[1]);
    const session = await getDatabase()
      .collection("sessions")
      .findOne({ _id: tokenHash, expiresAt: { $gt: new Date() } });
    if (!session) {
      return res
        .status(401)
        .json({ error: "Your session has expired. Sign in again." });
    }

    const user = await getDatabase()
      .collection("users")
      .findOne({ _id: session.userId }, { projection: { email: 1 } });
    if (!user) {
      return res
        .status(401)
        .json({ error: "Your session has expired. Sign in again." });
    }

    req.user = { id: user._id, email: user.email };
    req.tokenHash = tokenHash;
    return next();
  } catch (error) {
    console.error("Error verifying session:", error);
    return res.status(500).json({ error: "Could not verify your session." });
  }
}

app.post("/auth/register", async (req, res) => {
  const email =
    typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
  const password = req.body?.password;

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
    return res.status(400).json({ error: "Enter a valid email address." });
  }
  if (typeof password !== "string" || password.length < 8 || password.length > 128) {
    return res
      .status(400)
      .json({ error: "Password must be between 8 and 128 characters." });
  }

  const id = randomUUID();
  const salt = randomBytes(16).toString("hex");
  try {
    const passwordHash = await hashPassword(password, salt);
    await getDatabase().collection("users").insertOne({
      _id: id,
      email,
      passwordHash,
      passwordSalt: salt,
      createdAt: new Date(),
    });
    const token = await issueSession(id);
    return res.status(201).json({ token, user: { id, email } });
  } catch (error) {
    if (error.code === 11000) {
      return res
        .status(409)
        .json({ error: "An account with this email already exists." });
    }
    console.error("Error registering account:", error);
    await getDatabase().collection("users").deleteOne({ _id: id });
    return res.status(500).json({ error: "Could not create your account." });
  }
});

app.post("/auth/login", async (req, res) => {
  const email =
    typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
  const password = req.body?.password;
  const user = await getDatabase()
    .collection("users")
    .findOne({ email });

  if (!user || typeof password !== "string") {
    return res.status(401).json({ error: "Email or password is incorrect." });
  }

  try {
    const passwordHash = await hashPassword(password, user.passwordSalt);
    const storedHash = Buffer.from(user.passwordHash, "hex");
    const submittedHash = Buffer.from(passwordHash, "hex");
    if (
      storedHash.length !== submittedHash.length ||
      !timingSafeEqual(storedHash, submittedHash)
    ) {
      return res.status(401).json({ error: "Email or password is incorrect." });
    }

    const token = await issueSession(user._id);
    return res.json({ token, user: { id: user._id, email: user.email } });
  } catch (error) {
    console.error("Error signing in:", error);
    return res.status(500).json({ error: "Could not sign in right now." });
  }
});

app.get("/auth/me", requireAuth, (req, res) => {
  res.json({ user: req.user });
});

app.post("/auth/logout", requireAuth, async (req, res) => {
  await getDatabase()
    .collection("sessions")
    .deleteOne({ _id: req.tokenHash });
  res.json({ success: true });
});

app.get("/conversations", requireAuth, async (req, res) => {
  const conversations = await getDatabase()
    .collection("conversations")
    .find({ userId: req.user.id })
    .sort({ updatedAt: -1 })
    .toArray();
  res.json({
    conversations: conversations.map((conversation) => ({
      id: conversation._id,
      title: conversation.title,
      createdAt: conversation.createdAt,
      updatedAt: conversation.updatedAt,
    })),
  });
});

app.get("/conversations/:id", requireAuth, async (req, res) => {
  const conversation = await getDatabase()
    .collection("conversations")
    .findOne({ _id: req.params.id, userId: req.user.id });
  if (!conversation) {
    return res.status(404).json({ error: "Conversation not found." });
  }

  const messages = await getDatabase()
    .collection("messages")
    .find({ conversationId: conversation._id })
    .sort({ sequence: 1 })
    .toArray();
  res.json({
    conversation: {
      id: conversation._id,
      title: conversation.title,
      createdAt: conversation.createdAt,
      updatedAt: conversation.updatedAt,
    },
    messages: messages.map((message) => ({
      id: message._id,
      role: message.role,
      content: message.content,
      createdAt: message.createdAt,
    })),
  });
});

app.post("/chat", requireAuth, async (req, res) => {
  const query = typeof req.body?.query === "string" ? req.body.query.trim() : "";
  const requestedConversationId = req.body?.conversationId;
  if (!query || query.length > 10000) {
    return res
      .status(400)
      .json({ error: "Enter a message up to 10,000 characters." });
  }
  if (
    requestedConversationId &&
    (typeof requestedConversationId !== "string" ||
      requestedConversationId.length > 100)
  ) {
    return res.status(400).json({ error: "Invalid conversation." });
  }

  let conversation = null;
  if (requestedConversationId) {
    conversation = await getDatabase()
      .collection("conversations")
      .findOne({ _id: requestedConversationId, userId: req.user.id });
    if (!conversation) {
      return res.status(404).json({ error: "Conversation not found." });
    }
  }

  try {
    const history = conversation
      ? await getDatabase()
          .collection("messages")
          .find({ conversationId: conversation._id })
          .sort({ sequence: 1 })
          .toArray()
      : [];
    const aiMsg = await graph.invoke({
      messages: [
        ...history.map(({ role, content }) => ({ role, content })),
        { role: "user", content: query },
      ],
    });
    const finalContent = aiMsg.messages[aiMsg.messages.length - 1]?.content;
    if (finalContent == null) {
      throw new Error("Assistant returned no response.");
    }

    const responseText = Array.isArray(finalContent)
      ? finalContent
          .map((part) =>
            typeof part === "string" ? part : part?.text ?? "",
          )
          .filter(Boolean)
          .join("\n")
      : typeof finalContent === "string"
        ? finalContent
        : JSON.stringify(finalContent);
    const now = new Date();
    const conversationId = conversation?._id || randomUUID();
    const conversationTitle = conversation?.title || query.slice(0, 80);
    const mongoSession = getMongoClient().startSession();
    try {
      await mongoSession.withTransaction(async () => {
        if (!conversation) {
          await getDatabase().collection("conversations").insertOne(
            {
              _id: conversationId,
              userId: req.user.id,
              title: conversationTitle,
              createdAt: now,
              updatedAt: now,
            },
            { session: mongoSession },
          );
        } else {
          await getDatabase()
            .collection("conversations")
            .updateOne(
              { _id: conversationId, userId: req.user.id },
              { $set: { updatedAt: now } },
              { session: mongoSession },
            );
        }

        const firstSequence = history.length;
        await getDatabase()
          .collection("messages")
          .insertMany(
            [
              {
                _id: randomUUID(),
                conversationId,
                sequence: firstSequence,
                role: "user",
                content: query,
                createdAt: now,
              },
              {
                _id: randomUUID(),
                conversationId,
                sequence: firstSequence + 1,
                role: "assistant",
                content: responseText,
                createdAt: now,
              },
            ],
            { session: mongoSession },
          );
      });
    } finally {
      await mongoSession.endSession();
    }

    res.json({
      conversation: {
        id: conversationId,
        title: conversationTitle,
        updatedAt: now,
      },
      response: responseText,
    });
  } catch (error) {
    console.error("Error in /chat:", error);
    return res
      .status(500)
      .json({ error: "The assistant couldn't complete that request." });
  }
});

async function startServer() {
  await connectDatabase();
  app.listen(PORT, "0.0.0.0", () => {
    console.log("server started at", PORT);
  });
}

startServer().catch((error) => {
  console.error("Could not start backend:", error.message);
  process.exitCode = 1;
});
