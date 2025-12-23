const mongoose = require('mongoose');

const otpSchema = new mongoose.Schema({
  otp: {
    type: String,
    required: true
  },
  id: {
    type: mongoose.Schema.Types.ObjectId,
    required: true
  },
  email: {
    type: String,
    required: true
  },
  expirationTime: {
    type: Date,
    default: function() {
      return new Date(Date.now() + 3 * 60 * 1000); // 3 minutes from the current time
    },
    required: true
  }
});

otpSchema.index({ expirationTime: 1 }, { expireAfterSeconds: 0 }); // TTL index

const OTPModel = mongoose.model('OTP', otpSchema);

module.exports = OTPModel;
