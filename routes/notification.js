const express = require("express");
const router = express.Router();

//passport for user authentication
const passport = require("../strategy/JwtStrategy");

//controllers
const notification = require("../controllers/notification");

router.post("/sendToAll/:schoolId", notification.sendToAll);

//delete notification route to delete notification permanently
router.delete(
  "/deleteNotification/:notificationId",
  passport.authenticate("school", { session: false }),
  notification.deleteNotification
);

//delete notification route to delete notification for a user
router.delete(
  "/deleteMyNotification/:notificationId",
  notification.deleteMyNotification
);

module.exports = router;
