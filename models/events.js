const mongoose = require("mongoose");
const Joi = require("joi");

const eventSchema = mongoose.Schema({
  eventStart: Date,
  eventEnd: Date,
  eventTitle: String,
  eventDescription: String,
  schoolId: { type: mongoose.Types.ObjectId, ref: "School" },
  eventLabel: String,
  viewers: Array,
});
const validateEvent = (data) => {
  const schema = Joi.object({
    eventStart: Joi.string().label("event_start_date"),
    eventEnd: Joi.string().label("event_end_date"),
    eventTitle: Joi.string().label("event_title"),
    eventDescription: Joi.string().label("event_desc"),
    schoolId: Joi.string().label("school_id"),
    eventLabel: Joi.string().label("array_Of_labels"),
    viewers: Joi.array().label("array_Of_viewers"),
  });
  return schema.validate(data);
};
const Event = mongoose.model("Event", eventSchema);

module.exports = {
  Event,
  validateEvent,
};
