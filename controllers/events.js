const { Event, validateEvent } = require("../models/events");
const { School } = require("../models/School");
// add event
const addEvent = async (req, res, next) => {
  try {
    console.log(req.body);
    const eventData = req.body;
    const { error } = validateEvent(eventData);
    if (error) {
      return res.status(400).send({ message: error.details });
    }
    const event = await Event.findOne({
      eventStart: eventData.startDate,
      eventEnd: eventData.endDate,
      eventTitle: eventData.title,
    });
    if (event)
      return res
        .status(409)
        .send({ message: "Event with given details already exists!" });
    const newEvent = await Event(eventData).save();
    return res
      .status(201)
      .send({ message: "Event Created Successfully", event: newEvent });
  } catch (error) {
    console.error(error);
    res.status(500).send({ message: "Internal Server Error" });
  }
};
// get events
const getEvents = async (req, res, next) => {
  try {
    const schoolId = req.query.schoolId;
    const events = await Event.find({ schoolId: schoolId });
    res.status(200).send(events);
  } catch (error) {
    console.error(error);
    res.status(500).send({ message: "Internal Server Error" });
  }
};
//update events
const updateEvent = async (req, res, next) => {
  try {
    console.log(req.query)
    const eventId = req.query.eventId;
    const event = {
      eventStart: req.query.eventStart,
      eventEnd: req.query.eventEnd,
      eventTitle: req.query.eventTitle,
      eventDescription: req.query.eventDescription,
      schoolId: req.query.schoolId,
      eventLabel: req.query.eventLabel,
      viewers: req.body.viewers
    };
    const updatedEvent = await Event.findOneAndReplace({ _id: eventId }, event);
    res.status(202).send(event);
  } catch (error) {
    console.error(error);
    res.status(500).send({ message: "Internal Server Error" });
  }
};

//delete events
const deleteEvent = async (req, res, next) => {
  try {
    const eventId = req.query.eventId;
    const event = await Event.findOneAndDelete({ _id: eventId });
    res.status(204).send({ message: "Event Deleted successfully" });
  } catch (error) {
    console.error(error);
    res.status(500).send({ message: "Internal Server Error" });
  }
};

module.exports = {
  addEvent,
  getEvents,
  updateEvent,
  deleteEvent,
};