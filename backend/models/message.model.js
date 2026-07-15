import mongoose from 'mongoose';

const messageschema= new mongoose.Schema({
  senderId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true,
  },
  receiverId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true,
  },
  text: {
    type: String,
  },
  images: {
    type: [String],
  },
  video: {
    type: String,
  }

}, { timestamps: true });

const Message = mongoose.model("Message", messageschema);
export default Message;