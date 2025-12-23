const mongoose = require("mongoose");

const notificationSchema = new mongoose.Schema(
  {
    sender: String,
    receiver_id: [{ type: mongoose.Types.ObjectId, refPath: "receiverType" }],
    sender_id: { type: mongoose.Types.ObjectId, refPath: "senderType" },
    title: String,
    text: String,
    active: Boolean,
    type: [],
    meetingId: String,
    meetingName: String,
    receiverType: {
      type: String,
      enum: ["Student", "Parent", "Teacher"],
    },
    senderType: {
      type: String,
      enum: ["Teacher", "School"],
    },
  },
  { timestamps: true }
);

const Notification = mongoose.model("Notification", notificationSchema);

module.exports = Notification;
