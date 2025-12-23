const express = require("express");
const router = express.Router();
const passport = require("../strategy/JwtStrategy");
const parent = require("../controllers/parent");
const { getSubject } = require("../controllers/teacher");
const student = require("../controllers/student");
const weavy = require("../controllers/weavy");
const chat = require("../controllers/chat");
const notification = require("../controllers/notification");

const multer = require("multer");
const upload = multer();

require("../strategy/JwtStrategy");

router.get(
  "/getSubject",
  passport.authenticate("parent", { session: false }),
  getSubject
);
router.get(
  "/",
  passport.authenticate("parent", { session: false }),
  parent.getAll
);

router.get(
  "/getParentsOfClass/:schoolId/:classId",
  // passport.authenticate("admin", { session: false }),
  parent.getParentsOfClass
);
router.get(
  "/viewEq",
  passport.authenticate("parent", { session: false }),
  student.viewEq
);
router.post("/addParent", parent.addParent);
router.post("/Login", parent.Login);
router.post("/verify-login", parent.verifyLoginOTP);

router.patch(
  "/change-password",
  passport.authenticate("parent", { session: false }),
  parent.ChangePassword
);
router.post("/forget-password", parent.forgotPassword);
router.patch("/reset-password/:token", parent.ResetPassword);
//weavy
router.get(
  "/getWeavyToken",
  passport.authenticate("parent", { session: false }),
  weavy.getJwt
);

router.get(
  "/getStreamToken",
  passport.authenticate("parent", { session: false }),
  chat.streamToken
);
router.patch(
  "/upsertStreamUser",
  passport.authenticate("parent", { session: false }),
  chat.upsertUser
);

//notifications
router.get(
  "/getAllNotifications",
  passport.authenticate("parent", { session: false }),
  notification.getAllNotifications
);

//adding parents using excel sheet
router.post("/addParents", upload.single("file"), parent.addParents);

module.exports = router;
