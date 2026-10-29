
import test from "node:test";
import assert from "node:assert/strict";

import { createFakeMessageModel } from "./helpers/fakeMessageModel.js";
import { saveMessage } from "../src/services/saveMessage.js";

const request = {
  senderId: "user-test-001",
  contactId: 1,
  message: "Hello Moti",
  clientMessageId: "message-test-001",
};

test("first request creates one message", async () => {
  const Message = createFakeMessageModel();

  const saved = await saveMessage({ Message, ...request });

  assert.equal(saved.text, "Hello Moti");
  assert.equal(Message.messages.length, 1);
});

test("retrying the same request reuses the existing message", async () => {
  const Message = createFakeMessageModel();

  const first = await saveMessage({ Message, ...request });
  const second = await saveMessage({ Message, ...request });

  assert.equal(second._id, first._id);
  assert.equal(Message.messages.length, 1);
});

test("reusing an ID with different text is rejected", async () => {
  const Message = createFakeMessageModel();

  await saveMessage({ Message, ...request });

  await assert.rejects(
    saveMessage({
      Message,
      ...request,
      message: "Different text",
    }),
    /already used for different content/
  );

  assert.equal(Message.messages.length, 1);
});

test("reusing an ID with a different contact is rejected", async () => {
  const Message = createFakeMessageModel();

  await saveMessage({ Message, ...request });

  await assert.rejects(
    saveMessage({
      Message,
      ...request,
      contactId: 2,
    }),
    /already used for different content/
  );

  assert.equal(Message.messages.length, 1);
});
