import { useEffect, useState } from "react";
import { socket } from "./socket";
import {
  Show,
  SignInButton,
  SignUpButton,
  UserButton,
} from "@clerk/react";
import "./App.css";

const contacts = [
  { id: 1, name: "Abel", initials: "AB", status: "Online" },
  { id: 2, name: "Hana", initials: "HA", status: "Away" },
  { id: 3, name: "Samuel", initials: "SA", status: "Offline" },
];

function App() {
  const [search, setSearch] = useState("");
  const [selectedContact, setSelectedContact] = useState(null);
const [messages, setMessages] = useState([]);
const [newMessage, setNewMessage] = useState("");
useEffect(() => {
  socket.on("test-reply", (message) => {
    console.log("Reply from server:", message);
  });
socket.on("message-saved", (savedMessage) => {
  console.log("Saved message received:", savedMessage);

  setMessages((previousMessages) => [
    ...previousMessages,
    savedMessage,
  ]);
});

  socket.on("connect", () => {
    console.log("Connected to chat server:", socket.id);

    socket.emit("test-message", "Hello, server!");
    socket.emit("get-test-messages");
  });

  socket.on("connect_error", (error) => {
    console.error("Socket connection failed:", error.message);
  });
socket.on("test-history", (history) => {
  console.log("Message history from MongoDB:", history);
  setMessages(history);
});
  socket.connect();

    return () => {
    socket.off("test-reply");
    socket.off("message-saved");
    socket.off("connect");
    socket.off("connect_error");
    socket.off("test-history");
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
                onChange={(event) => setSearch(event.target.value)}
              />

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
  {messages.length === 0 ? (
    <p>No saved messages found.</p>
  ) : (
    messages.map((message) => (
      <div className="message-item" key={message._id}>
        <p>{message.text}</p>
        <small>
          {new Date(message.createdAt).toLocaleString()}
        </small>
      </div>
    ))
  )}

</div>

<div className="message-composer">
  <input
    className="message-input"
    type="text"
    placeholder="Write a message..."
    aria-label="Write a message"
    value={newMessage}
    onChange={(event) => setNewMessage(event.target.value)}
  />

  <button
    className="send-button"
    type="button"
    disabled={!newMessage.trim()}
    onClick={() => {
  const message = newMessage.trim();

  if (!message) return;

  socket.emit("test-message", message);
  setNewMessage("");
}}
  >
    Send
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
