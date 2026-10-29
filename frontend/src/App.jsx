
import "./App.css";
import { useState, useEffect, useRef } from "react";
import { socket } from "./socket";
import {
  Show,
  SignInButton,
  SignUpButton,
  UserButton,
  useUser,
  useAuth,
} from "@clerk/react";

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

function getInitials(name) {
  return (name || "Chat User")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join("");
}

function App() {
  const { user, isLoaded } = useUser();
  const {
    getToken,
    isLoaded: authLoaded,
    isSignedIn,
  } = useAuth();

  const [search, setSearch] = useState("");
  const [selectedContact, setSelectedContact] = useState(null);
  const [realUsers, setRealUsers] = useState([]);
  const [isLoadingUsers, setIsLoadingUsers] = useState(false);
  const [usersError, setUsersError] = useState("");

  const [messages, setMessages] = useState([]);
  const [isLoadingOlderMessages, setIsLoadingOlderMessages] =
    useState(false);
  const [hasOlderMessages, setHasOlderMessages] = useState(true);
  const [newMessage, setNewMessage] = useState("");
  const [isLoadingMessages, setIsLoadingMessages] = useState(false);
  const [connectionError, setConnectionError] = useState("");
  const [connectionStatus, setConnectionStatus] =
    useState("disconnected");
  const [sendStatus, setSendStatus] = useState("idle");
  const [pendingMessage, setPendingMessage] = useState(null);

  const selectedContactRef = useRef(selectedContact);
  selectedContactRef.current = selectedContact;

  const contacts = realUsers.map((realUser) => ({
    id: realUser.id,
    name: realUser.name || "Chat User",
    initials: getInitials(realUser.name),
    imageUrl: realUser.imageUrl,
    isRealUser: true,
  }));

  useEffect(() => {
    if (!authLoaded || !isLoaded || !isSignedIn) {
      setRealUsers([]);
      setUsersError("");
      setIsLoadingUsers(false);
      return;
    }

    let cancelled = false;

    async function fetchUsers() {
      setIsLoadingUsers(true);
      setUsersError("");

      try {
        const token = await getToken();

        if (!token) {
          throw new Error(
            "Your session token is unavailable. Please sign in again."
          );
        }

        const response = await fetch(
          `${import.meta.env.VITE_API_URL}/api/users`,
          {
            headers: {
              Authorization: `Bearer ${token}`,
            },
          }
        );

        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.error || "Could not load users.");
        }

        if (!cancelled) {
          setRealUsers(
            Array.isArray(data.users) ? data.users : []
          );
        }
      } catch (error) {
        if (!cancelled) {
          setUsersError(
            error.message || "Could not load users. Please try again."
          );
        }
      } finally {
        if (!cancelled) {
          setIsLoadingUsers(false);
        }
      }
    }

    fetchUsers();

    return () => {
      cancelled = true;
    };
  }, [authLoaded, isLoaded, isSignedIn, getToken]);

  const requestHistory = (contactId) => {
    socket.timeout(8000).emit(
      "get-test-messages",
      { contactId },
      (timeoutError, response) => {
        if (selectedContactRef.current?.id !== contactId) {
          return;
        }

        if (timeoutError || !response?.success) {
          setIsLoadingMessages(false);
          setConnectionError(
            response?.error ||
              "Could not load messages. Please try again."
          );
        }
      }
    );
  };

  const loadOlderMessages = () => {
    if (
      !selectedContact ||
      !socket.connected ||
      isLoadingOlderMessages ||
      !hasOlderMessages ||
      messages.length === 0
    ) {
      return;
    }

    const oldestMessage = messages[0];
    const contactId = selectedContact.id;

    setIsLoadingOlderMessages(true);
    setConnectionError("");

    socket.emit("get-older-messages", {
      contactId,
      oldestCreatedAt: oldestMessage.createdAt,
      oldestId: oldestMessage._id,
    });
  };

  useEffect(() => {
    if (!authLoaded || !isSignedIn) {
      return;
    }

    const handleTestReply = (message) => {
      console.log("Reply from server:", message);
    };

    const handleMessageSaved = (savedMessage) => {
      const currentContact = selectedContactRef.current;

      if (!currentContact) {
        return;
      }

      const belongsToConversation = currentContact.isRealUser
        ? (
            (
              savedMessage.senderId === user?.id &&
              savedMessage.receiverId === currentContact.id
            ) ||
            (
              savedMessage.senderId === currentContact.id &&
              savedMessage.receiverId === user?.id
            )
          )
        : savedMessage.receiverId ===
          `demo-contact-${currentContact.id}`;

      if (!belongsToConversation) {
        return;
      }

      setMessages((previousMessages) => {
        const alreadyExists = previousMessages.some(
          (message) => message._id === savedMessage._id
        );

        if (alreadyExists) {
          return previousMessages;
        }

        return [...previousMessages, savedMessage];
      });
    };

    const handleConnect = () => {
      setConnectionStatus("connected");
      console.log("Connected to chat server:", socket.id);
      setConnectionError("");

      const contact = selectedContactRef.current;

      if (contact) {
        setIsLoadingMessages(true);
        requestHistory(contact.id);
      }
    };

    const handleConnectError = (error) => {
      setConnectionStatus("disconnected");
      console.error("Socket connection failed:", error.message);

      setConnectionError(
        "Unable to connect to the chat server. Please try again."
      );

      setIsLoadingMessages(false);
    };

    const handleDisconnect = (reason) => {
      setConnectionStatus("disconnected");
      console.warn("Disconnected from chat server:", reason);
    };

    const handleReconnectAttempt = () => {
      setConnectionStatus("connecting");
    };

    const handleTestError = (errorMessage) => {
      console.error("Server error:", errorMessage);

      setConnectionError(
        typeof errorMessage === "string"
          ? errorMessage
          : errorMessage?.error || "A server error occurred."
      );

      setIsLoadingMessages(false);
      setIsLoadingOlderMessages(false);
    };

    const handleTestHistory = ({
      contactId,
      messages: history,
    }) => {
      if (selectedContactRef.current?.id !== contactId) {
        return;
      }

      setMessages(history);
      setHasOlderMessages(history.length === 50);
      setIsLoadingMessages(false);
      setIsLoadingOlderMessages(false);
      setConnectionError("");
    };

    const handleOlderMessagesLoaded = ({
      contactId,
      messages: olderMessages,
      hasMore,
    }) => {
      if (selectedContactRef.current?.id !== contactId) {
        return;
      }

      setMessages((currentMessages) => {
        const existingIds = new Set(
          currentMessages.map((message) => message._id)
        );

        const uniqueOlderMessages = olderMessages.filter(
          (message) => !existingIds.has(message._id)
        );

        return [...uniqueOlderMessages, ...currentMessages];
      });

      setHasOlderMessages(hasMore);
      setIsLoadingOlderMessages(false);
    };

    const handleOlderMessagesError = (payload) => {
      const contactId = payload?.contactId;
      const errorMessage =
        payload?.error || "Could not load older messages.";

      if (selectedContactRef.current?.id !== contactId) {
        return;
      }

      console.error("Could not load older messages:", errorMessage);
      setIsLoadingOlderMessages(false);
      setConnectionError(errorMessage);
    };

    socket.on("test-reply", handleTestReply);
    socket.on("message-saved", handleMessageSaved);
    socket.on("connect", handleConnect);
    socket.on("connect_error", handleConnectError);
    socket.on("disconnect", handleDisconnect);
    socket.io.on("reconnect_attempt", handleReconnectAttempt);
    socket.on("test-error", handleTestError);
    socket.on("test-history", handleTestHistory);
    socket.on("older-messages-loaded", handleOlderMessagesLoaded);
    socket.on("older-messages-error", handleOlderMessagesError);

    socket.auth = (callback) => {
      getToken()
        .then((token) => {
          callback({ token: token || "" });
        })
        .catch((error) => {
          console.error("Could not get Clerk token:", error);
          callback({ token: "" });
        });
    };

    setConnectionStatus("connecting");
    socket.connect();

    return () => {
      socket.off("test-reply", handleTestReply);
      socket.off("message-saved", handleMessageSaved);
      socket.off("connect", handleConnect);
      socket.off("connect_error", handleConnectError);
      socket.off("disconnect", handleDisconnect);
      socket.io.off("reconnect_attempt", handleReconnectAttempt);
      socket.off("test-error", handleTestError);
      socket.off("test-history", handleTestHistory);
      socket.off(
        "older-messages-loaded",
        handleOlderMessagesLoaded
      );
      socket.off(
        "older-messages-error",
        handleOlderMessagesError
      );
      socket.disconnect();
    };
  }, [authLoaded, isSignedIn, getToken, user?.id]);

  useEffect(() => {
    if (!selectedContact) {
      setMessages([]);
      setIsLoadingMessages(false);
      setIsLoadingOlderMessages(false);
      setHasOlderMessages(true);
      return;
    }

    const contactId = selectedContact.id;

    setMessages([]);
    setIsLoadingMessages(true);
    setIsLoadingOlderMessages(false);
    setHasOlderMessages(true);
    setConnectionError("");
    setSendStatus("idle");
    setPendingMessage(null);

    if (socket.connected) {
      requestHistory(contactId);
    }
  }, [selectedContact]);

  const filteredContacts = contacts.filter((contact) =>
    contact.name.toLowerCase().includes(search.toLowerCase())
  );

  const handleSendMessage = () => {
    const message = newMessage.trim();
    const contactId = selectedContact?.id;

    if (
      !message ||
      !contactId ||
      sendStatus === "sending"
    ) {
      return;
    }

    if (!socket.connected) {
      setSendStatus("failed");
      setConnectionError(
        "You're disconnected. Reconnect before sending your message."
      );
      return;
    }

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
      contactId,
      clientMessageId,
      (timeoutError, response) => {
        if (selectedContactRef.current?.id !== contactId) {
          return;
        }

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
  };

  return (
    <>
      <Show when="signed-out">
        <main className="auth-page">
          <section className="auth-card">
            <div className="brand-mark">C</div>
            <p className="eyebrow">YOUR SPACE TO CONNECT</p>
            <h1>Conversations that bring us closer.</h1>

            <p className="auth-description">
              Sign in to enter your messaging workspace, or create an
              account to get started.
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
                <p>
                  {isLoaded
                    ? user?.fullName ||
                      user?.primaryEmailAddress?.emailAddress ||
                      "Your conversations"
                    : "Loading account..."}
                </p>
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
                {isLoadingUsers ? (
                  <p className="contact-status">Loading users...</p>
                ) : usersError ? (
                  <p className="contact-status" role="alert">
                    {usersError}
                  </p>
                ) : filteredContacts.length === 0 ? (
                  <p className="contact-status">
                    {search
                      ? "No users match your search."
                      : "No other registered users yet."}
                  </p>
                ) : (
                  filteredContacts.map((contact) => (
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
                          Registered user
                        </span>
                      </span>
                    </button>
                  ))
                )}
              </div>
            </div>

            <footer className="sidebar-footer">
              <span
                className={`connection-indicator ${connectionStatus}`}
                aria-hidden="true"
              />

              <span role="status" aria-live="polite">
                {connectionStatus === "connected"
                  ? "Connected"
                  : connectionStatus === "connecting"
                    ? "Connecting..."
                    : "Disconnected"}
              </span>
            </footer>
          </aside>

          <section className="conversation-panel">
            {selectedContact ? (
              <div className="conversation-placeholder">
                <span className="avatar large">
                  {selectedContact.initials}
                </span>

                <h2>{selectedContact.name}</h2>
                <p>
                  Your conversation with {selectedContact.name}
                </p>

                <div className="message-history">
                  {connectionError && (
                    <p role="alert">{connectionError}</p>
                  )}

                  {isLoadingMessages ? (
                    <p>Loading messages...</p>
                  ) : messages.length === 0 ? (
                    <div className="empty-chat">
                      <h3>No messages yet 👋</h3>
                      <p>
                        Start the conversation by sending your first
                        message.
                      </p>
                    </div>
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
                        <div
                          className="message-item"
                          key={message._id}
                        >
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
                    onKeyDown={(event) => {
                      if (event.key === "Enter") {
                        handleSendMessage();
                      }
                    }}
                  />

                  <button
                    className="send-button"
                    type="button"
                    disabled={
                      !newMessage.trim() ||
                      sendStatus === "sending"
                    }
                    onClick={handleSendMessage}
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
                  Choose a person from the sidebar to explore your
                  messaging workspace.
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
