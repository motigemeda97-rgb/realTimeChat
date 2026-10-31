import { verifyToken } from "@clerk/backend";
import express from "express";
import http from "http";
import dotenv from "dotenv";
import { Server } from "socket.io";
import { connectDB } from "./lib/db.js";
import { clerkMiddleware, getAuth } from "@clerk/express";
import cors from "cors";
import Message from "./models/Message.js";
import mongoose from "mongoose";
import { clerkClient } from "@clerk/express";
import { saveMessage } from "./services/saveMessage.js";


dotenv.config();

const app = express();

const PORT = process.env.PORT || 3000;
const FRONTEND_URLS = [
  "https://motigchat.netlify.app",
  "https://deploy-preview-1--motigchat.netlify.app",
  "http://localhost:5173",
];
app.use(express.json());

app.use(
  cors({
    origin: FRONTEND_URLS,
    credentials: true,
  })
);

app.use(clerkMiddleware());
app.get("/api/auth-check", (req, res) => {
  return res.json({
    hasAuth: Boolean(req.auth),
    hasUserId: Boolean(req.auth?.userId),
  });
});

app.get("/health", (req, res) => {
  res.status(200).json({ status: "ok" });
});
app.get("/api/users", async (req, res) => {
  try {
const { userId: currentUserId } = getAuth(req);
    if (!currentUserId) {
      return res.status(401).json({
        error: "You must sign in to view users.",
      });
    }

    const result = await clerkClient.users.getUserList({
      limit: 100,
      orderBy: "+created_at",
    });

    const users = result.data
      .filter((user) => user.id !== currentUserId)
      .map((user) => {
        const name = [
          user.firstName,
          user.lastName,
        ]
          .filter(Boolean)
          .join(" ")
          .trim();

        return {
          id: user.id,
          name: name || user.username || "Chat user",
          imageUrl: user.imageUrl,
        };
      });

    return res.status(200).json({ users });
  } catch (error) {
    console.error("Could not load users:", error.message);

    return res.status(500).json({
      error: "Could not load users. Please try again.",
    });
  }
});


async function isValidChatRecipient(recipientId, currentUserId) {
  if (
    typeof recipientId !== "string" ||
    !recipientId.trim() ||
    recipientId !== recipientId.trim() ||
    recipientId === currentUserId
  ) {
    return false;
  }

  try {
    const user = await clerkClient.users.getUser(recipientId);
    return Boolean(user?.id === recipientId);
  } catch (error) {
    if (error.status === 404) {
      return false;
    }

    throw error;
  }
}

const server = http.createServer(app);

const io = new Server(server, {
  cors: {
    origin: FRONTEND_URLS,
    credentials: true,
  },
});
io.use(async (socket, next) => {
  try {
    const token = socket.handshake.auth?.token;

    if (typeof token !== "string" || !token.trim()) {
      return next(new Error("Authentication required."));
    }

    const verifiedToken = await verifyToken(token, {
      secretKey: process.env.CLERK_SECRET_KEY,
    });

    if (!verifiedToken.sub) {
      return next(new Error("Invalid user identity."));
    }

    socket.data.userId = verifiedToken.sub;

    next();
  } catch (error) {
    console.error("Socket authentication failed:", error.message);
    next(new Error("Authentication failed. Please sign in again."));
  }
});



const MESSAGE_RATE_LIMIT = 10;
const MESSAGE_RATE_WINDOW_MS = 10_000;

// Stores message timestamps for each authenticated user.
const messageRateLimits = new Map();

function isMessageRateLimited(userId) {
  const now = Date.now();

  const timestamps = messageRateLimits.get(userId) || [];

  // Keep only messages sent within the last 10 seconds.
  const recentTimestamps = timestamps.filter(
    (timestamp) => now - timestamp < MESSAGE_RATE_WINDOW_MS
  );

  // Reject if the user has already sent 10 messages.
  if (recentTimestamps.length >= MESSAGE_RATE_LIMIT) {
    messageRateLimits.set(userId, recentTimestamps);
    return true;
  }

  // Record this message attempt.
  recentTimestamps.push(now);

  messageRateLimits.set(userId, recentTimestamps);

  return false;
}

// Periodically remove expired user entries.
const rateLimitCleanup = setInterval(() => {
  const now = Date.now();

  for (const [userId, timestamps] of messageRateLimits) {
    const recentTimestamps = timestamps.filter(
      (timestamp) => now - timestamp < MESSAGE_RATE_WINDOW_MS
    );

    if (recentTimestamps.length === 0) {
      messageRateLimits.delete(userId);
    } else {
      messageRateLimits.set(userId, recentTimestamps);
    }
  }
}, 60_000);

rateLimitCleanup.unref?.();


async function getUnreadCounts(userId) {
  const unreadMessages = await Message.aggregate([
    {
      $match: {
        receiverId: userId,
        isRead: { $ne: true },
      },
    },
    {
      $group: {
        _id: "$senderId",
        count: { $sum: 1 },
      },
    },
  ]);

  const counts = Object.fromEntries(
    unreadMessages.map(({ _id, count }) => [_id, count])
  );

  io.to(`user:${userId}`).emit("unread-counts-updated", counts);

  return counts;
}


io.on("connection", (socket) => {
  console.log("Socket connected:", socket.id);
  console.log("Authenticated Clerk user:", socket.data.userId);
    socket.join(`user:${socket.data.userId}`);
socket.on("set-active-conversation", async ({ contactId } = {}) => {
  try {
    if (contactId === null || contactId === undefined) {
      socket.data.activeConversationId = null;
      return;
    }

    const validRecipient = await isValidChatRecipient(
      contactId,
      socket.data.userId
    );

    if (!validRecipient) {
      socket.data.activeConversationId = null;
      return;
    }

    socket.data.activeConversationId = contactId;
  } catch (error) {
    console.error("Error setting active conversation:", error.message);
    socket.data.activeConversationId = null;
  }
});
socket.on("get-unread-counts", async (acknowledge) => {
  try {
    const counts = await getUnreadCounts(socket.data.userId);

    acknowledge?.({
      success: true,
      counts,
    });
  } catch (error) {
    console.error("Error loading unread counts:", error.message);

    acknowledge?.({
      success: false,
      error: "Could not load unread notifications.",
    });
  }
});
socket.on("get-conversation-activity", async (acknowledge) => {
  try {
    const activity = await Message.aggregate([
      {
        $match: {
          $or: [
            { senderId: socket.data.userId },
            { receiverId: socket.data.userId },
          ],
        },
      },
      {
        $project: {
          contactId: {
            $cond: [
              { $eq: ["$senderId", socket.data.userId] },
              "$receiverId",
              "$senderId",
            ],
          },
          createdAt: 1,
        },
      },
      {
        $group: {
          _id: "$contactId",
          lastMessageAt: { $max: "$createdAt" },
        },
      },
    ]);

    const activityMap = Object.fromEntries(
      activity.map(({ _id, lastMessageAt }) => [
        _id,
        lastMessageAt,
      ])
    );

    acknowledge?.({
      success: true,
      activity: activityMap,
    });
  } catch (error) {
    console.error("Error loading conversation activity:", error.message);

    acknowledge?.({
      success: false,
      error: "Could not load conversation activity.",
    });
  }
});
socket.on("mark-messages-read", async ({ contactId } = {}, acknowledge) => {
  try {
    const validRecipient = await isValidChatRecipient(
      contactId,
      socket.data.userId
    );

    if (!validRecipient) {
      acknowledge?.({
        success: false,
        error: "This chat user is invalid or unavailable.",
      });
      return;
    }

    const result = await Message.updateMany(
      {
        senderId: contactId,
        receiverId: socket.data.userId,
        isRead: { $ne: true },
      },
      {
        $set: { isRead: true },
      }
    );

    const counts = await getUnreadCounts(socket.data.userId);

    acknowledge?.({
      success: true,
      markedAsRead: result.modifiedCount,
      counts,
    });
  } catch (error) {
    console.error("Error marking messages as read:", error.message);

    acknowledge?.({
      success: false,
      error: "Could not mark messages as read.",
    });
  }
});


socket.on(
  "test-message",
  async (message, contactId, clientMessageId, acknowledge) => {
        if (isMessageRateLimited(socket.data.userId)) {
      acknowledge?.({
        success: false,
        error: "Too many messages. Please wait a few seconds and try again.",
      });

      return;
    }
    try {

      const isRealUser = typeof contactId === "string";

      if (isRealUser) {
        const validRecipient = await isValidChatRecipient(
          contactId,
          socket.data.userId
        );

        if (!validRecipient) {
          acknowledge?.({
            success: false,
            error: "This chat user is invalid or unavailable.",
          });
          return;
        }
      }

      const savedMessage = await saveMessage({
        Message,
        senderId: socket.data.userId,
        contactId,
        message,
        clientMessageId,
        isRealUser,
      });

socket.emit("message-saved", savedMessage);

if (isRealUser) {
  const recipientSockets = await io
    .in(`user:${contactId}`)
    .fetchSockets();

  const recipientIsViewing = recipientSockets.some(
    (recipientSocket) =>
      recipientSocket.data.activeConversationId === socket.data.userId
  );

  if (recipientIsViewing) {
    await Message.updateOne(
      {
        _id: savedMessage._id,
        receiverId: contactId,
      },
      {
        $set: { isRead: true },
      }
    );

    savedMessage.isRead = true;
  }

  io.to(`user:${contactId}`).emit("message-saved", savedMessage);

  await getUnreadCounts(contactId);
}
      acknowledge?.({
        success: true,
        message: savedMessage,
      });
    } catch (error) {
      console.error("Error saving message:", error.message);

      const expectedErrors = [
        "A valid contact and message are required.",
        "This message ID was already used for different content.",
      ];

      const safeMessage = expectedErrors.includes(error.message)
        ? error.message
        : "The message could not be saved. Please try again.";

      acknowledge?.({
        success: false,
        error: safeMessage,
      });
    }
  }
);



socket.on("get-test-messages", async ({ contactId } = {}, acknowledge) => {
  try {
    const isRealUser = typeof contactId === "string";
    let historyQuery;
    let responseContactId = contactId;

    if (isRealUser) {
      const validRecipient = await isValidChatRecipient(
        contactId,
        socket.data.userId
      );

      if (!validRecipient) {
        acknowledge?.({
          success: false,
          error: "This chat user is invalid or unavailable.",
        });
        return;
      }

      historyQuery = {
        $or: [
          {
            senderId: socket.data.userId,
            receiverId: contactId,
          },
          {
            senderId: contactId,
            receiverId: socket.data.userId,
          },
        ],
      };
    } else {
      const id = Number(contactId);

      if (![1, 2, 3].includes(id)) {
        acknowledge?.({
          success: false,
          error: "A valid contact is required.",
        });
        return;
      }

      responseContactId = id;

      const receiverIds =
        id === 1
          ? ["demo-contact-1", "test-receiver"]
          : [`demo-contact-${id}`];

      historyQuery = {
        senderId: { $in: [socket.data.userId, "test-sender"] },
        receiverId: { $in: receiverIds },
      };
    }

    const history = await Message.find(historyQuery)
      .sort({ createdAt: -1, _id: -1 })
      .limit(50);

    history.reverse();

    socket.emit("test-history", {
      contactId: responseContactId,
      messages: history,
    });

    acknowledge?.({ success: true, count: history.length });
  } catch (error) {
    console.error("Error loading message history:", error.message);

    acknowledge?.({
      success: false,
      error: "Could not load messages. Please try again.",
    });
  }
});


socket.on(
  "get-older-messages",
  async ({ contactId, oldestCreatedAt, oldestId } = {}) => {
    try {
      const isRealUser = typeof contactId === "string";
      let historyQuery;
      let responseContactId = contactId;

      if (isRealUser) {
        const validRecipient = await isValidChatRecipient(
          contactId,
          socket.data.userId
        );

        if (!validRecipient) {
          socket.emit("older-messages-error", {
            contactId,
            error: "This chat user is invalid or unavailable.",
          });
          return;
        }

        historyQuery = {
          $or: [
            {
              senderId: socket.data.userId,
              receiverId: contactId,
            },
            {
              senderId: contactId,
              receiverId: socket.data.userId,
            },
          ],
        };
      } else {
        const id = Number(contactId);

        if (![1, 2, 3].includes(id)) {
          socket.emit("older-messages-error", {
            contactId: id,
            error: "A valid contact is required.",
          });
          return;
        }

        responseContactId = id;

        const receiverIds =
          id === 1
            ? ["demo-contact-1", "test-receiver"]
            : [`demo-contact-${id}`];

        historyQuery = {
          senderId: { $in: [socket.data.userId, "test-sender"] },
          receiverId: { $in: receiverIds },
        };
      }

      const cursorDate = new Date(oldestCreatedAt);

      if (
        !oldestCreatedAt ||
        Number.isNaN(cursorDate.getTime()) ||
        !mongoose.isValidObjectId(oldestId)
      ) {
        socket.emit("older-messages-error", {
          contactId: responseContactId,
          error: "Invalid message pagination cursor.",
        });
        return;
      }

      historyQuery.$and = [
        {
          $or: [
            { createdAt: { $lt: cursorDate } },
            {
              createdAt: cursorDate,
              _id: { $lt: new mongoose.Types.ObjectId(oldestId) },
            },
          ],
        },
      ];

      const olderMessages = await Message.find(historyQuery)
        .sort({ createdAt: -1, _id: -1 })
        .limit(51);

      const hasMore = olderMessages.length > 50;
      const messages = olderMessages.slice(0, 50).reverse();

      socket.emit("older-messages-loaded", {
        contactId: responseContactId,
        messages,
        hasMore,
      });
    } catch (error) {
      console.error("Error loading older messages:", error.message);

      socket.emit("older-messages-error", {
        contactId:
          typeof contactId === "string"
            ? contactId
            : Number(contactId),
        error: "Could not load older messages. Please try again.",
      });
    }
  }
);

  // Log when a client disconnects.
  socket.on("disconnect", () => {
    console.log("Socket disconnected:", socket.id);
  });
});

async function startServer() {
  try {
    await connectDB();

    server.listen(PORT, () => {
      console.log("Server is running on port", PORT);
    });
  } catch (error) {
    console.error("Failed to start server:", error.message);
    process.exit(1);
  }
}

startServer();
