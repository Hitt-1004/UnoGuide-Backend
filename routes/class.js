const express = require("express");
var passport = require("../strategy/JwtStrategy");
const router = express.Router();
const { deleteClass, addClass } = require("../controllers/class");

/*get requests*/

/*post requests*/
router.post("/addClass", addClass);

/*patch requests*/

/*delete requests*/

//to delete a class
router.delete(
  "/deleteClass/:classId",
  passport.authenticate("admin", { session: false }),
  deleteClass
);

module.exports = router;
