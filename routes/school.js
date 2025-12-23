const passport = require("../strategy/JwtStrategy");
const express = require("express");
const school = require("../controllers/school");
const router = express.Router();
const multer = require("multer");
const { getClasses } = require("../controllers/admin");
const weavy = require("../controllers/weavy");
const chat = require("../controllers/chat");
const notification = require("../controllers/notification");
const upload = multer();

router.get(
  "/",
  passport.
  authenticate("school", { session: false }),
  school.getAll
);
router.post("/Login", school.Login);
router.post("/verify-login", school.verifyLoginOTP);

router.patch(
  "/change-password",
  passport.authenticate("school", { session: false }),
  school.ChangePassword
);
router.post("/forget-password", school.forgotPassword);
router.patch("/reset-password/:token", school.ResetPassword);

router.post("/stress", upload.single("file"), school.stress);
router.post("/motivation", upload.single("file"), school.motivation);
router.post("/empathy", upload.single("file"), school.empathy);
router.post("/selfAwareness", upload.single("file"), school.selfAwareness);
router.post("/hope", upload.single("file"), school.hope);
router.post("/compassion", upload.single("file"), school.compassion);
router.get("/viewEq", school.viewEq);
router.post("/createEQCategory", school.createEqCategory);
router.get(
  "/notificationInfo",
  passport.authenticate("school", { session: false }),
  school.notifInfo
);
router.post(
  "/notification",
  passport.authenticate("school", { session: false }),
  school.notification
);
router.get("/getClasses", getClasses);
//weavy
router.get(
  "/getWeavyToken",
  passport.authenticate("school", { session: false }),
  weavy.getJwt
);
router.get("/getFile", school.getFile);

router.get(
  "/getStreamToken",
  passport.authenticate("school", { session: false }),
  chat.streamToken
);
router.patch(
  "/upsertStreamUser",
  passport.authenticate("school", { session: false }),
  chat.upsertUser
);

//notifications
router.get(
  "/getAllNotifications",
  // passport.authenticate("school", { session: false }),
  notification.getAllNotifications
);

//route for adding teacher to a class
router.post(
  "/addTeacherToClass",
  // passport.authenticate("school", { session: false }),
  school.addTeacherToClass
);

//route for adding subject to a class
router.post(
  "/addSubjectToClass",
  // passport.authenticate("school", { session: false }),
  school.addSubjectToClass
);

//update the class teacher of a class
router.patch(
  "/updateClassTeacher",
  // passport.authenticate("school", { session: false }),
  school.updateClassTeacher
);

//update the subject for a student
router.put(
  "/updateStudentSubject",
  // passport.authenticate("school", { session: false }),
  school.updateSubjectOfStudent
);

//delete a teacher from the class
router.delete(
  "/deleteTeacherOfClass",
  // passport.authenticate("admin", { session: false }),
  school.deleteTeacherOfClass
);

//delete a student
router.delete(
  "/deleteStudent",
  // passport.authenticate("admin", { session: false }),
  school.deleteStudent
);

//delete a teacher
router.delete(
  "/deleteTeacher",
  // passport.authenticate("admin", { session: false }),
  school.deleteTeacher
);

//delete a parent
router.delete(
  "/deleteParent",
  // passport.authenticate("admin", { session: false }),
  school.deleteParent
);

//delete subject for a class
router.delete(
  "/deleteSubjectOfClass",
  // passport.authenticate("admin", { session: false }),
  school.deleteSubjectOfClass
);

module.exports = router;
