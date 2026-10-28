import { verifyToken } from "@clerk/backend";
import express from "express";
import http from "http";
import dotenv from "dotenv";
import { Server } from "socket.io";
import { connectDB } from "./lib/db.js";
import { clerkMiddleware } from "@clerk/express";
import cors from "cors";
import Message from "./models/Message.js";
import mongoose from "mongoose";

dotenv.config();

const app = express();

const PORT = process.env.PORT || 3000;
const FRONTEND_URL = process.env.FRONTEND_URL;

app.use(express.json());

app.use(
  cors({
    origin: FRONTEND_URL,
    credentials: true,
  })
);

app.use(clerkMiddleware());

app.get("/health", (req, res) => {
  res.status(200).json({ status: "ok" });
});

const server = http.createServer(app);

const io = new Server(server, {
  cors: {
    origin: FRONTEND_URL,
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

io.on("connection", (socket) => {
  console.log("Socket connected:", socket.id);
  console.log("Authenticated Clerk user:", socket.data.userId);
  socket.on(
    "test-message",
    async (message, contactId, clientMessageId, acknowledge) => {
      try {
        const validContactIds = [1, 2, 3];

        if (
          !validContactIds.includes(Number(contactId)) ||
          typeof message !== "string" ||
          !message.trim() ||
          typeof clientMessageId !== "string" ||
          !clientMessageId.trim()
        ) {
          acknowledge?.({
            success: false,
            error: "A valid contact and message are required.",
          });
          return;
        }

        const conversationId = `demo-contact-${Number(contactId)}`;

let savedMessage = await Message.findOne({
  clientMessageId,
  senderId: socket.data.userId,
});
        if (!savedMessage) {
          try {
            savedMessage = await Message.create({
  senderId: socket.data.userId,
  receiverId: conversationId,
  text: message.trim(),
  clientMessageId,
});
          } catch (error) {
            if (error.code === 11000) {
              savedMessage = await Message.findOne({
  clientMessageId,
  senderId: socket.data.userId,
});

if (!savedMessage) throw error;
            } else {
              throw error;
            }
          }
        }

        socket.emit("message-saved", savedMessage);
        acknowledge?.({ success: true, message: savedMessage });
      } catch (error) {
        console.error("Error saving message:", error.message);
        acknowledge?.({
          success: false,
          error: "The message could not be saved. Please try again.",
        });
      }
    }
  );
socket.on("get-test-messages", async ({ contactId } = {}, acknowledge) => {
  try {
    const id = Number(contactId);

    if (![1, 2, 3].includes(id)) {
      acknowledge?.({
        success: false,
        error: "A valid contact is required.",
      });
      return;
    }

    const receiverIds =
      id === 1
        ? ["demo-contact-1", "test-receiver"]
        : [`demo-contact-${id}`];

    const history = await Message.find({
  senderId: { $in: [socket.data.userId, "test-sender"] },
  receiverId: { $in: receiverIds },
})
      .sort({ createdAt: -1, _id: -1 })
      .limit(50);

    history.reverse();

    socket.emit("test-history", {
      contactId: id,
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
      const id = Number(contactId);

      if (![1, 2, 3].includes(id)) {
        socket.emit("older-messages-error", {
          contactId: id,
          error: "A valid contact is required.",
        });
        return;
      }

      const cursorDate = new Date(oldestCreatedAt);

      if (
        !oldestCreatedAt ||
        Number.isNaN(cursorDate.getTime()) ||
        !mongoose.isValidObjectId(oldestId)
      ) {
        socket.emit("older-messages-error", {
          contactId: id,
          error: "Invalid message pagination cursor.",
        });
        return;
      }

      // Include the old test history only in Abel's conversation.
      const receiverIds =
        id === 1
          ? ["demo-contact-1", "test-receiver"]
          : [`demo-contact-${id}`];

      const olderMessages = await Message.find({
  senderId: { $in: [socket.data.userId, "test-sender"] },
  receiverId: { $in: receiverIds },
        $or: [
          { createdAt: { $lt: cursorDate } },
          {
            createdAt: cursorDate,
            _id: { $lt: new mongoose.Types.ObjectId(oldestId) },
          },
        ],
      })
        .sort({ createdAt: -1, _id: -1 })
        .limit(51);

      const hasMore = olderMessages.length > 50;
      const messages = olderMessages.slice(0, 50).reverse();

      socket.emit("older-messages-loaded", {
        contactId: id,
        messages,
        hasMore,
      });
    } catch (error) {
      console.error("Error loading older messages:", error.message);

      socket.emit("older-messages-error", {
        contactId: Number(contactId),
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
