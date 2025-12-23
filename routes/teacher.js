/** @format */

const express = require("express");
const router = new express.Router();
const passport = require("../strategy/JwtStrategy");
const teacher = require("../controllers/teacher");
const { Class } = require("../models/class");
const multer = require("multer");
const { createNotification } = require("../controllers/notification");

const { getSubject } = require("../controllers/teacher");
const student = require("../controllers/student");
const { getClasses } = require("../controllers/admin");
const weavy = require("../controllers/weavy");
const chat = require("../controllers/chat");
const auth = require("../middleware/upload");
const notification = require("../controllers/notification");
const upload = multer();
router.get(
  "/",
  passport.authenticate("teacher", { session: false }),
  teacher.getAll
);

//Login
router.post("/Login", teacher.Login);
router.post("/verify-login", teacher.verifyLoginOTP);

router.patch(
  "/change-password",
  passport.authenticate("teacher", { session: false }),
  teacher.ChangePassword
);
router.post("/forget-password", teacher.forgotPassword);
router.patch("/reset-password/:token", teacher.ResetPassword);

router.get("/viewSubject/:id", teacher.viewSubject);
router.get("/activityStatus/:id", teacher.activityStatus);
router.post("/updateActivityStatus/:id/:topic", teacher.updateActivityStatus);
router.get(
  "/getSubjects",
  passport.authenticate("teacher", { session: false }),
  teacher.getSubjects
);
router.get("/getSchool", teacher.getSchool);
//router.get("/viewNotifications", teacher.viewNotifications);

router.post(
  "/createNotifications/:schoolId",
  // passport.authenticate("school", { session: false }),
  createNotification((type_notify = "custom"))
  // (req, res) => res.send(req.user)
);

//api for fetching all the teachers of a school
router.get(
  "/getTeachersOfSchool/:schoolId",
  // passport.authenticate("admin", { session: false }),
  teacher.getTeachersOfSchool
);

router.get("/getSubject", teacher.getSubject);
router.patch(
  "/addSubject",
  passport.authenticate("teacher", { session: false }),
  teacher.addSubject
);
//AV
router.post(
  "/uploadAv",
  passport.authenticate("teacher", { session: false }),
  upload.fields([
    {
      name: "video",
      maxCount: 1,
    },
    {
      name: "image",
      maxCount: 1,
    },
  ]),
  teacher.uploadAv
);

router.get(
  "/getSubject",
  passport.authenticate("teacher", { session: false }),
  getSubject
);
router.get("/getAv", passport.authenticate("teacher", { session: false }));
router.delete(
  "/deleteAv",
  // passport.authenticate("teacher", { session: false }),
  teacher.deleteAv
);
router.delete(
  "/deleteGame",
  // passport.authenticate("teacher", { session: false }),
  teacher.deleteGame
);
router.delete(
  "/delete-activity",
  // passport.authenticate("teacher", { session: false }),
  teacher.deleteActivity
);

router.delete(
  "/delete-assignment",
  // passport.authenticate("teacher", { session: false }),
  teacher.deleteAssignment
);

router.delete(
  "/delete-qa",
  // passport.authenticate("teacher", { session: false }),
  teacher.deleteQA
);

router.delete(
  "/delete-notes",
  // passport.authenticate("teacher", { session: false }),
  teacher.deleteNotes
);

router.post(
  "/addDocuments",
  passport.authenticate("teacher", { session: false }),
  upload.single("file"),
  teacher.addDocuments
);
router.get(
  "/viewDocuments",
  passport.authenticate("teacher", { session: false }),
  teacher.viewDocuments
);
router.post(
  "/uploadRecClass",
  passport.authenticate("teacher", { session: false }),
  upload.fields([
    {
      name: "video",
      maxCount: 1,
    },
    {
      name: "image",
      maxCount: 1,
    },
  ]),
  teacher.uploadRecClass
);
router.delete(
  "/deleteRecClass",
  // passport.authenticate("teacher", { session: false }),
  teacher.deleteRecClass
);

router.patch(
  "/deleteDocuments",
  passport.authenticate("teacher", { session: false }),
  teacher.deleteDocument
);
//CRUD Teacher
router.get(
  "/viewEq",
  passport.authenticate("teacher", { session: false }),
  student.viewEq
);
router.get("/show", teacher.index);
router.get("/new", teacher.renderNewForm);
router.get("/:id/edit", teacher.renderEditForm);
router.post("/", teacher.newTeacher);
router.put("/:id", teacher.updateTeacher);
router.get(
  "/notificationInfo/:schoolId",
  // passport.authenticate("school", { session: false }),
  teacher.notifInfo
);
router.post(
  "/notification/:schoolId",
  // passport.authenticate("teacher", { session: false }),
  teacher.notification
);
router.get("/getClasses", getClasses);
router.post(
  "/upload-records",
  auth.single("excel"),
  passport.authenticate("teacher", { session: false }),
  teacher.uploadRecords
);
router.post("/records", teacher.getAllRecords);
router.delete("/record", teacher.deleteParticularTestRecord);
router.get("/record/:addNo/:schoolId", teacher.getStudentRecord);

//weavy
router.get(
  "/getWeavyToken",
  passport.authenticate("teacher", { session: false }),
  weavy.getJwt
);

router.get(
  "/getStreamToken",
  passport.authenticate("teacher", { session: false }),
  chat.streamToken
);
router.patch(
  "/upsertStreamUser",
  passport.authenticate("teacher", { session: false }),
  chat.upsertUser
);

//notifications
router.get(
  "/getAllNotifications",
  passport.authenticate("teacher", { session: false }),
  notification.getAllNotifications
);

//add subject to teacher
router.post(
  "/addTeacherSubject",
  // passport.authenticate("school", { session: false }),
  teacher.addTeacherSubject
);

//delete subject of teacher
router.delete(
  "/deleteSubject",
  passport.authenticate("school", { session: false }),
  teacher.deleteSubject
);

router.delete("/:id", teacher.deleteTeacher);

module.exports = router;
