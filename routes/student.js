const express = require("express");
const router = express.Router();
const passport = require("../strategy/JwtStrategy");
const student = require("../controllers/student");
const { getSubject } = require("../controllers/admin");
const weavy = require("../controllers/weavy");
const chat = require("../controllers/chat");
const notification = require("../controllers/notification");
require("../strategy/JwtStrategy");
const multer = require("multer");
const upload = multer();

// router.get(
//   "/",
//   passport.authenticate("student", { session: false }),
//   (req, res) => {
//     var data = req.user;
//     data.password=undefined;
//     res.send(data);
//   }
// );
const { createNotification } = require("../controllers/notification");

router.get(
  "/notifications",
  passport.authenticate("student", { session: false }),
  createNotification((type_notify = "test"))
  // (req, res) => res.send(req.user)
);
router.get(
  "/",
  passport.authenticate("student", { session: false }),
  student.getAll
);

router.post("/Login", student.Login);
router.post("/verify-login", student.verifyLoginOTP);

router.patch(
  "/change-password",
  passport.authenticate("student", { session: false }),
  student.ChangePassword
);
router.post("/forget-password", student.forgotPassword);
router.patch("/reset-password/:token", student.ResetPassword);

router.get(
  "/getClass",
  passport.authenticate("student", { session: false }),
  student.getClass
);

//api to send the students of a class
router.get(
  "/getStudentsOfClass/:schoolId/:classId",
  student.getStudentsOfClass
);

router.get(
  "/getSubject",
  passport.authenticate("student", { session: false }),
  getSubject
);
router.get(
  "/viewDocuments",
  passport.authenticate("student", { session: false }),
  student.viewDocuments
);
router.get("/viewSubject/:id", student.viewSubject);
router.get("/activityStatus/:admNo/:classId", student.activityStatus);
router.put("/updateActivityStatus/:id/:sub", student.updateActivityStatus);
router.get("/recClassStatus/:id", student.recClassStatus);
router.put("/updateRecClassStatus/:id/:sub", student.updateRecClassStatus);
router.get("/animatedVideoStatus/:id/:subjectId", student.animatedVideoStatus);
router.put(
  "/updateAnimatedVideoStatus/:id/:sub",
  student.updateAnimatedVideoStatus
);
router.get("/assignmentsStatus/:id", student.assignmentsStatus);
router.put(
  "/updateAssignmentsStatus/:id/:sub",
  student.updateAssignmentsStatus
);
router.put("/updateNotesStatus/:id/:sub", student.updateNotesStatus);
router.put("/updateQAStatus/:id/:sub", student.updateQAStatus);
router.put("/updateGameStatus/:id/:sub", student.updateGameStatus);
router.get("/viewNotifications", student.viewNotifications);
router.get(
  "/viewEq",
  passport.authenticate("student", { session: false }),
  student.viewEq
);

//weavy
router.get(
  "/getWeavyToken",
  passport.authenticate("student", { session: false }),
  weavy.getJwt
);

router.get(
  "/getStreamToken",
  passport.authenticate("student", { session: false }),
  chat.streamToken
);
router.patch(
  "/upsertStreamUser",
  passport.authenticate("student", { session: false }),
  chat.upsertUser
);

//notifications
router.get(
  "/getAllNotifications",
  passport.authenticate("student", { session: false }),
  notification.getAllNotifications
);

//api route for sending notification to all the students of a class
router.post("/sendNotificationToClass", student.sendNotificationToClass);

router.post(
  "/addDocuments",
  passport.authenticate("student", { session: false }),
  upload.single("file"),
  student.addDocuments
);
router.get(
  "/viewDocuments",
  passport.authenticate("student", { session: false }),
  student.viewDocuments
);

router.patch(
  "/deleteDocuments",
  passport.authenticate("student", { session: false }),
  student.deleteDocument
);

module.exports = router;
