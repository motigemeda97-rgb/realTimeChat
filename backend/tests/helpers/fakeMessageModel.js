export function createFakeMessageModel() {
  const messages = [];

  return {
    messages,

    async findOne(query) {
      return (
        messages.find(
          (message) =>
            message.senderId === query.senderId &&
            message.clientMessageId === query.clientMessageId
        ) ?? null
      );
    },

    async create(data) {
      const duplicate = messages.some(
        (message) =>
          message.senderId === data.senderId &&
          message.clientMessageId === data.clientMessageId
      );

      if (duplicate) {
        const error = new Error("Duplicate message ID");
        error.code = 11000;
        throw error;
      }

      const savedMessage = {
        ...data,
        _id: `fake-message-${messages.length + 1}`,
        createdAt: new Date(),
      };

      messages.push(savedMessage);

      return savedMessage;
    },
  };
}