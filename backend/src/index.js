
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

io.on("connection", (socket) => {
  console.log("Socket connected:", socket.id);

 socket.on(
  "test-message",
  async (message, clientMessageId, acknowledge) => {
    try {
      console.log("Message from frontend:", message);
      console.log("Client message ID:", clientMessageId);

      if (
        typeof clientMessageId !== "string" ||
        !clientMessageId.trim()
      ) {
        if (typeof acknowledge === "function") {
          acknowledge({
            success: false,
            error: "A valid message ID is required.",
          });
        }

        return;
      }

      let savedMessage = await Message.findOne({
        clientMessageId,
      });

      if (!savedMessage) {
        try {
          savedMessage = await Message.create({
            senderId: "test-sender",
            receiverId: "test-receiver",
            text: String(message),
            clientMessageId,
          });
        } catch (error) {
          // Another retry may have saved this ID at the same time.
          if (error.code === 11000) {
            savedMessage = await Message.findOne({
              clientMessageId,
            });

            if (!savedMessage) {
              throw error;
            }
          } else {
            throw error;
          }
        }
      }

      console.log("Message confirmed in MongoDB:", savedMessage._id);

      socket.emit("message-saved", savedMessage);

      socket.emit(
        "test-reply",
        "Message saved successfully to MongoDB!"
      );

      if (typeof acknowledge === "function") {
        acknowledge({
          success: true,
          message: savedMessage,
        });
      }
    } catch (error) {
      console.error("Error saving message:", error.message);

      socket.emit("test-error", "The message could not be saved.");

      if (typeof acknowledge === "function") {
        acknowledge({
          success: false,
          error: "The message could not be saved. Please try again.",
        });
      }
    }
  }
);

  // Missions 13–16: Load the latest 50 messages.
socket.on("get-test-messages", async (acknowledge) => {
  try {
    const messages = await Message.find({
      senderId: "test-sender",
      receiverId: "test-receiver",
    })
      .sort({ createdAt: -1, _id: -1 })
      .limit(50);

    const history = messages.reverse();

    console.log("Retrieved messages:", history.length);

    socket.emit("test-history", history);

    if (typeof acknowledge === "function") {
      acknowledge({ success: true });
    }
  } catch (error) {
    console.error("Error retrieving messages:", error.message);

    socket.emit("test-error", "Could not retrieve message history.");

    if (typeof acknowledge === "function") {
      acknowledge({
        success: false,
        error: "Could not retrieve message history.",
      });
    }
  }
});
  // Mission 18: Load older messages with smart pagination.
  socket.on(
    "get-older-messages",
    async ({ oldestCreatedAt, oldestId } = {}) => {
      try {
        if (
          typeof oldestCreatedAt !== "string" ||
          typeof oldestId !== "string" ||
          !mongoose.isValidObjectId(oldestId)
        ) {
          socket.emit(
            "older-messages-error",
            "Invalid pagination cursor."
          );
          return;
        }

        const oldestDate = new Date(oldestCreatedAt);

        if (Number.isNaN(oldestDate.getTime())) {
          socket.emit(
            "older-messages-error",
            "Invalid message timestamp."
          );
          return;
        }

        const oldestObjectId = new mongoose.Types.ObjectId(oldestId);

        const olderMessages = await Message.find({
          senderId: "test-sender",
          receiverId: "test-receiver",
          $or: [
            { createdAt: { $lt: oldestDate } },
            {
              createdAt: oldestDate,
              _id: { $lt: oldestObjectId },
            },
          ],
        })
          .sort({ createdAt: -1, _id: -1 })
          .limit(51);

        // The extra message tells us whether another batch exists.
        const hasMore = olderMessages.length > 50;

        // Return no more than 50, in chronological order.
        const messagesToSend = olderMessages
          .slice(0, 50)
          .reverse();

        console.log(
          "Older messages returned:",
          messagesToSend.length,
          "| More available:",
          hasMore
        );

        socket.emit("older-messages-loaded", {
          messages: messagesToSend,
          hasMore,
        });
      } catch (error) {
        console.error(
          "Error retrieving older messages:",
          error.message
        );

        socket.emit(
          "older-messages-error",
          "Could not load older messages. Please try again."
        );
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
