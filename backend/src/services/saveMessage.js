const MAX_MESSAGE_LENGTH = 5000;
export async function saveMessage({
  Message,
  senderId,
  contactId,
  message,
  clientMessageId,
  isRealUser = false,
}) {
  const isValidContact =
    isRealUser
      ? typeof contactId === "string" &&
        contactId.trim().length > 0 &&
        contactId === contactId.trim() &&
        contactId !== senderId
      : [1, 2, 3].includes(Number(contactId));

  if (
    !isValidContact ||
    typeof senderId !== "string" ||
    !senderId.trim() ||
    typeof message !== "string" ||
    !message.trim() ||
    message.trim().length > MAX_MESSAGE_LENGTH ||
    typeof clientMessageId !== "string" ||
    !clientMessageId.trim()
  ) {
    throw new Error("A valid contact and message are required.");
  }

  const receiverId = isRealUser
    ? contactId
    : `demo-contact-${Number(contactId)}`;

  const text = message.trim();

  let savedMessage = await Message.findOne({
    clientMessageId,
    senderId,
  });

  if (savedMessage) {
    const sameMessage =
      savedMessage.receiverId === receiverId &&
      savedMessage.text === text;

    if (!sameMessage) {
      throw new Error(
        "This message ID was already used for different content."
      );
    }

    return savedMessage;
  }

  try {
    return await Message.create({
      senderId,
      receiverId,
      text,
      clientMessageId,
    });
  } catch (error) {
    if (error.code !== 11000) {
      throw error;
    }

    savedMessage = await Message.findOne({
      clientMessageId,
      senderId,
    });

    if (!savedMessage) {
      throw error;
    }

    const sameMessage =
      savedMessage.receiverId === receiverId &&
      savedMessage.text === text;

    if (!sameMessage) {
      throw new Error(
        "This message ID was already used for different content."
      );
    }

    return savedMessage;
  }
}
