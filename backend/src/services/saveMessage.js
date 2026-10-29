export async function saveMessage({
  Message,
  senderId,
  contactId,
  message,
  clientMessageId,
}) {
  const validContactIds = [1, 2, 3];

  if (
    !validContactIds.includes(Number(contactId)) ||
    typeof message !== "string" ||
    !message.trim() ||
    typeof clientMessageId !== "string" ||
    !clientMessageId.trim()
  ) {
    throw new Error("A valid contact and message are required.");
  }

  const conversationId = `demo-contact-${Number(contactId)}`;
  const text = message.trim();

  let savedMessage = await Message.findOne({
    clientMessageId,
    senderId,
  });

  if (savedMessage) {
    const sameMessage =
      savedMessage.receiverId === conversationId &&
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
      receiverId: conversationId,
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
      savedMessage.receiverId === conversationId &&
      savedMessage.text === text;

    if (!sameMessage) {
      throw new Error(
        "This message ID was already used for different content."
      );
    }

    return savedMessage;
  }
}