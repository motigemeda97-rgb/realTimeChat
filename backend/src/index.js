
import express from "express";
import http from "http";
import dotenv from "dotenv";
import { Server } from "socket.io";
import { connectDB } from "./lib/db.js";
import { clerkMiddleware } from "@clerk/express";
import cors from "cors";
import Message from "./models/Message.js";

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

  socket.on("test-message", async (message) => {
    try {
      console.log("Message from frontend:", message);

      const savedMessage = await Message.create({
        senderId: "test-sender",
        receiverId: "test-receiver",
        text: String(message),
      });

      console.log("Message saved to MongoDB:", savedMessage._id);
socket.emit("message-saved", savedMessage);
      socket.emit(
        "test-reply",
        "Message saved successfully to MongoDB!"
      );
    } catch (error) {
      console.error("Error saving message:", error.message);

      socket.emit(
        "test-error",
        "The message could not be saved."
      );
    }
  });

  socket.on("get-test-messages", async () => {
    try {
      const messages = await Message.find({
        senderId: "test-sender",
        receiverId: "test-receiver",
      })
        .sort({ createdAt: 1 })
        .limit(50);

      console.log("Retrieved messages:", messages.length);

      socket.emit("test-history", messages);
    } catch (error) {
      console.error("Error retrieving messages:", error.message);

      socket.emit("test-error", "Could not retrieve message history.");
    }
  });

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
