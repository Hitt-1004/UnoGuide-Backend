const mongoose = require("mongoose");
const Joi = require("joi");

const studentSubProgressSchema = mongoose.Schema({
  student: String,
  subject: { type: mongoose.Types.ObjectId, ref: "Subject" },
  activityStatus: Array,
  recClassStatus: Array,
  animatedVideoStatus: Array,
  assignmentsStatus: Array,
  notesStatus: Array,
  gameStatus: Array,
  qaStatus: Array,
});
const validateSubProgress = (data) => {
  const schema = Joi.object({});
  return schema.validate(data);
};
const SubProgress = mongoose.model("SubProgress", studentSubProgressSchema);
module.exports = {
  SubProgress,
  studentSubProgressSchema,
  validateSubProgress,
};