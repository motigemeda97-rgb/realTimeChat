import { useEffect, useState } from "react";
import { socket } from "./socket";
import {
  Show,
  SignInButton,
  SignUpButton,
  UserButton,
} from "@clerk/react";
import "./App.css";
function formatMessageTime(dateString) {
  const messageDate = new Date(dateString);
  const now = new Date();

  if (Number.isNaN(messageDate.getTime())) {
    return "Unknown time";
  }

  const elapsedSeconds = Math.floor(
    (now.getTime() - messageDate.getTime()) / 1000
  );

  if (elapsedSeconds < 0) {
    return messageDate.toLocaleString();
  }

  if (elapsedSeconds < 60) {
    return "Just now";
  }

  const sameDay =
    messageDate.getFullYear() === now.getFullYear() &&
    messageDate.getMonth() === now.getMonth() &&
    messageDate.getDate() === now.getDate();

  if (sameDay) {
    return messageDate.toLocaleTimeString([], {
      hour: "numeric",
      minute: "2-digit",
    });
  }

  return messageDate.toLocaleDateString([], {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

const contacts = [
  { id: 1, name: "Abel", initials: "AB", status: "Online" },
  { id: 2, name: "Hana", initials: "HA", status: "Away" },
  { id: 3, name: "Samuel", initials: "SA", status: "Offline" },
];

function App() {
  const [search, setSearch] = useState("");
  const [selectedContact, setSelectedContact] = useState(null);
const [messages, setMessages] = useState([]);
const [isLoadingOlderMessages, setIsLoadingOlderMessages] = useState(false);
const [hasOlderMessages, setHasOlderMessages] = useState(true);
const [newMessage, setNewMessage] = useState("");
const [isLoadingMessages, setIsLoadingMessages] = useState(true);
const [connectionError, setConnectionError] = useState("");
const [sendStatus, setSendStatus] = useState("idle");
const [pendingMessage, setPendingMessage] = useState(null);

const loadOlderMessages = () => {
  if (
    isLoadingOlderMessages ||
    !hasOlderMessages ||
    messages.length === 0
  ) {
    return;
  }

  const oldestMessage = messages[0];

  setIsLoadingOlderMessages(true);
  setConnectionError("");

  socket.emit("get-older-messages", {
    oldestCreatedAt: oldestMessage.createdAt,
    oldestId: oldestMessage._id,
  });
};


useEffect(() => {
  socket.on("test-reply", (message) => {
    console.log("Reply from server:", message);
  });
socket.on("message-saved", (savedMessage) => {
  console.log("Saved message received:", savedMessage);

  setMessages((previousMessages) => {
    const alreadyExists = previousMessages.some(
      (message) => message._id === savedMessage._id
    );

    if (alreadyExists) {
      return previousMessages;
    }

    return [...previousMessages, savedMessage];
  });
});

  socket.on("connect", () => {
  console.log("Connected to chat server:", socket.id);
  setConnectionError("");
  setIsLoadingMessages(true);

  socket.timeout(8000).emit(
    "get-test-messages",
    (timeoutError, response) => {
      if (timeoutError || !response) {
        setConnectionError(
          "Loading messages timed out. Please reconnect and try again."
        );
        setIsLoadingMessages(false);
        return;
      }

      if (!response.success) {
        setConnectionError(
          response.error || "Could not retrieve message history."
        );
        setIsLoadingMessages(false);
      }
    }
  );
});
  socket.on("connect_error", (error) => {
  console.error("Socket connection failed:", error.message);
  setConnectionError("Unable to connect to the chat server. Please try again.");
  setIsLoadingMessages(false);
});
socket.on("test-error", (errorMessage) => {
  console.error("Server error:", errorMessage);

  setConnectionError(errorMessage);
  setIsLoadingMessages(false);
  setIsLoadingOlderMessages(false);
});

socket.on("test-history", (history) => {
  console.log("Message history from MongoDB:", history);

  setMessages((previousMessages) => {
    const messagesById = new Map();

    for (const message of history) {
      messagesById.set(message._id, message);
    }

    for (const message of previousMessages) {
      if (!messagesById.has(message._id)) {
        messagesById.set(message._id, message);
      }
    }

    return Array.from(messagesById.values()).sort(
      (a, b) => new Date(a.createdAt) - new Date(b.createdAt)
    );
  });

  setIsLoadingMessages(false);
});


socket.on("older-messages-loaded", ({ messages: olderMessages, hasMore }) => {
  console.log("Older messages received:", olderMessages.length);

  setMessages((previousMessages) => {
    const messagesById = new Map();

    for (const message of olderMessages) {
      messagesById.set(message._id, message);
    }

    for (const message of previousMessages) {
      if (!messagesById.has(message._id)) {
        messagesById.set(message._id, message);
      }
    }

    return Array.from(messagesById.values()).sort(
      (a, b) => new Date(a.createdAt) - new Date(b.createdAt)
    );
  });

  setHasOlderMessages(hasMore);
  setIsLoadingOlderMessages(false);
});

socket.on("older-messages-error", (errorMessage) => {
  console.error("Could not load older messages:", errorMessage);
  setIsLoadingOlderMessages(false);
  setConnectionError(errorMessage);
});


  socket.connect();

    return () => {
  socket.off("test-reply");
  socket.off("message-saved");
  socket.off("connect");
  socket.off("connect_error");
  socket.off("test-error");
  socket.off("test-history");
  socket.off("older-messages-loaded");
  socket.off("older-messages-error");
  socket.disconnect();
};
}, []);

  const filteredContacts = contacts.filter((contact) =>
    contact.name.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <>
      <Show when="signed-out">
        <main className="auth-page">
          <section className="auth-card">
            <div className="brand-mark">C</div>
            <p className="eyebrow">YOUR SPACE TO CONNECT</p>
            <h1>Conversations that bring us closer.</h1>
            <p className="auth-description">
              Sign in to enter your messaging workspace, or create an account
              to get started.
            </p>

            <div className="auth-actions">
              <SignInButton mode="modal">
                <button className="primary-button">Sign in</button>
              </SignInButton>

              <SignUpButton mode="modal">
                <button className="secondary-button">
                  Create account
                </button>
              </SignUpButton>
            </div>
          </section>
        </main>
      </Show>

      <Show when="signed-in">
        <main className="chat-app">
          <aside className="sidebar">
            <header className="sidebar-header">
              <div className="brand-mark">C</div>
              <div>
                <h2>Connect</h2>
                <p>Your conversations</p>
              </div>
              <div className="account-button">
                <UserButton />
              </div>
            </header>

            <div className="sidebar-content">
              <div className="section-heading">
                <h3>Messages</h3>
                <span className="contact-count">
                  {contacts.length}
                </span>
              </div>

              <input
                className="search-input"
                type="search"
                placeholder="Search people..."
                aria-label="Search contacts"
                value={search}
onChange={(event) => {
  setNewMessage(event.target.value);
  if (sendStatus !== "sending") {
    setSendStatus("idle");
    setPendingMessage(null);
  }
}}              />

              <div className="contact-list">
                {filteredContacts.map((contact) => (
                  <button
                    className={`contact-item ${
                      selectedContact?.id === contact.id
                        ? "selected"
                        : ""
                    }`}
                    key={contact.id}
                    onClick={() => setSelectedContact(contact)}
                  >
                    <span className="avatar">
                      {contact.initials}
                    </span>

                    <span className="contact-details">
                      <span className="contact-name">
                        {contact.name}
                      </span>
                      <span className="contact-status">
                        {contact.status}
                      </span>
                    </span>

                    <span
                      className={`status-dot ${contact.status.toLowerCase()}`}
                    />
                  </button>
                ))}

                {filteredContacts.length === 0 && (
                  <p className="empty-search">
                    No matching contacts.
                  </p>
                )}
              </div>
            </div>

            <footer className="sidebar-footer">
              <span className="connection-indicator" />
              <span>Workspace preview</span>
            </footer>
          </aside>

          <section className="conversation-panel">
            {selectedContact ? (
              <div className="conversation-placeholder">
                <span className="avatar large">
                  {selectedContact.initials}
                </span>
                <h2>{selectedContact.name}</h2>
                <p>Saved test messages from MongoDB:</p>


<div className="message-history">
  {connectionError && (
    <p role="alert">{connectionError}</p>
  )}

  {isLoadingMessages ? (
    <p>Loading messages...</p>
  ) : messages.length === 0 ? (
    <p>No saved messages found.</p>
  ) : (
    <>
      {hasOlderMessages && (
        <button
          type="button"
          onClick={loadOlderMessages}
          disabled={isLoadingOlderMessages}
        >
          {isLoadingOlderMessages
            ? "Loading older messages..."
            : "Load Older Messages"}
        </button>
      )}

      {messages.map((message) => (
        <div className="message-item" key={message._id}>
          <p>{message.text}</p>
          <small>
            {formatMessageTime(message.createdAt)}
          </small>
        </div>
      ))}
    </>
  )}
</div>


<div className="message-composer">
<input
  className="message-input"
  type="text"
  placeholder="Write a message..."
  aria-label="Write a message"
  value={newMessage}
  onChange={(event) => {
    setNewMessage(event.target.value);

    if (sendStatus !== "sending") {
      setSendStatus("idle");
    }
  }}
  /> <button
  className="send-button"
  type="button"
  disabled={!newMessage.trim() || sendStatus === "sending"}
  onClick={() => {
    const message = newMessage.trim();

    if (!message || sendStatus === "sending") return;

    let clientMessageId;

    if (pendingMessage && pendingMessage.text === message) {
      clientMessageId = pendingMessage.id;
    } else {
      clientMessageId = crypto.randomUUID();

      setPendingMessage({
        text: message,
        id: clientMessageId,
      });
    }

    setSendStatus("sending");
    setConnectionError("");

    socket.timeout(5000).emit(
      "test-message",
      message,
      clientMessageId,
      (timeoutError, response) => {
        if (timeoutError || !response) {
          setSendStatus("failed");
          setConnectionError(
            "The server did not respond. Please try again."
          );
          return;
        }

        if (response.success) {
          setNewMessage("");
          setPendingMessage(null);
          setConnectionError("");
          setSendStatus("sent");
        } else {
          setSendStatus("failed");
          setConnectionError(
            response.error ||
              "Message could not be sent. Please try again."
          );
        }
      }
    );
  }}
>
  {sendStatus === "sending"
    ? "Sending..."
    : sendStatus === "sent"
      ? "Sent ✓"
      : sendStatus === "failed"
        ? "Retry"
        : "Send"}
</button>

</div>

<button
  className="secondary-button"
  onClick={() => setSelectedContact(null)}
>
  Back to welcome screen
</button>

              </div>
            ) : (
              <div className="welcome-panel">
                <div className="welcome-icon">✦</div>
                <p className="eyebrow">WELCOME TO CONNECT</p>
                <h1>Your conversations, all in one place.</h1>
                <p>
                  Choose a person from the sidebar to explore your messaging
                  workspace.
                </p>
                <span className="preview-label">
                  INTERFACE PREVIEW
                </span>
              </div>
            )}
          </section>
        </main>
      </Show>
    </>
  );
}

export default App;
