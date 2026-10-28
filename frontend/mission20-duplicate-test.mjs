
import { io } from "socket.io-client";
import { randomUUID } from "node:crypto";

const socket = io("http://localhost:3000");

socket.on("connect", async () => {
  console.log("Connected to backend.");

  const message = "Mission 20 duplicate test";
  const clientMessageId = randomUUID();

  function sendMessage() {
    return new Promise((resolve, reject) => {
      socket.timeout(5000).emit(
        "test-message",
        message,
        clientMessageId,
        (timeoutError, response) => {
          if (timeoutError || !response) {
            reject(new Error("Backend did not respond."));
            return;
          }

          if (!response.success) {
            reject(new Error(response.error || "Message failed."));
            return;
          }

          resolve(response.message);
        }
      );
    });
  }

  try {
    console.log("Sending the same ID twice...");

    const first = await sendMessage();
    const second = await sendMessage();

    console.log("First database ID:", String(first._id));
    console.log("Second database ID:", String(second._id));

    console.log(
      "DUPLICATE TEST:",
      String(first._id) === String(second._id)
        ? "PASS — same database record returned twice."
        : "FAIL — different database records returned."
    );
  } catch (error) {
    console.error("TEST ERROR:", error.message);
  } finally {
    socket.disconnect();
  }
});

socket.on("connect_error", (error) => {
  console.error("Connection failed:", error.message);
});
