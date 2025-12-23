const express = require("express");
const {
  addEvent,
  getEvents,
  updateEvent,
  deleteEvent,
} = require("../controllers/events");
const router = express.Router();

router.post("/Event", addEvent);
router.get("/Events", getEvents);
router.put("/Event", updateEvent);
router.delete("/Event", deleteEvent);

module.exports = router;
