const express = require("express");
var passport = require("../strategy/JwtStrategy");
const router = express.Router();
const multer = require("multer");
const upload = multer();
const {
  Signup,
  Login,
  ChangePassword,
  addSchool,
  addStudent,
  addClass,
  addSubject,
  editSubject,
  getSubjects,
  addStudents,
  addTeacher,
  addStudentDocuments,
  addSubSubject,
  addClassSubjects,
  getSchools,
  contentAV,
  contentNotes,
  contentQA,
  contentActivity,
  UploadGames,
  getClass,
  getClasses,
  contentAssignment,
  contentRecClass,
  getFile,
  uploadRecClassURL,
  uploadAvURL,
  getSchoolLogo,
  forgotPassword,
  ResetPassword,
  addActivities,
  addGames,
  addRecClasses,
  addAnimatedVideos,
  addTeachers,
  contactDetails,
  schoolList,
  schoolDetails,
  verifyLoginOTP,
} = require("../controllers/admin");
const parent = require("../controllers/parent");

//Authentication Routes
router.get(
  "/",
  passport.authenticate("admin", { session: false }),
  (req, res) => {
    res.send(req.user);
  }
);

router.post("/Signup", Signup);
router.post("/Login", Login);
router.post("/verify-login", verifyLoginOTP);
router.patch(
  "/change-password",
  passport.authenticate("admin", { session: false }),
  ChangePassword
);
router.post("/forget-password", forgotPassword);
router.patch("/reset-password/:token", ResetPassword);

//Image Upload Testing route

//Class Routes
router.post("/class", addClass);
router.patch("/addClassSubjects", addClassSubjects);

//Subject Routes
router.get("/getSubjects", getSubjects);
router.post(
  "/subject",
  passport.authenticate("admin", { session: false }),
  upload.single("file"),
  addSubject
);
router.patch(
  "/subject",
  passport.authenticate("admin", { session: false }),
  editSubject
);
router.patch("/addSubSubject", addSubSubject);
router.post("content", (req, res, next) => {
  console.log("d");
});

//student routes
router.post("/student", upload.single("file"), addStudent);
router.post("/students", upload.single("file"), addStudents);
router.post("/studentDocuments", upload.single("file"), addStudentDocuments); //modify filter option in controller

//Teacher Routes
router.post("/teacher", upload.single("file"), addTeacher);
router.post("/addTeachers", upload.single("file"), addTeachers);

//School Routes
router.get("/getSchools", getSchools);
router.get("/getSchoollist", schoolList);
router.get("/school-details", schoolDetails);

router.post(
  "/School",
  passport.authenticate("admin", { session: false }),
  upload.single("file"),
  addSchool
);
router.get("/getClass", getClass);
router.get("/getClasses", getClasses);

router.get("/getFile", getFile);

router.get("/schoolLogo", getSchoolLogo);
//content Routes
router.post(
  "/content/AV",
  //passport.authenticate("admin", { session: false }),
  upload.any(),
  contentAV
);
router.post(
  "/content/recClass",
  //passport.authenticate("admin", { session: false }),
  upload.any(),
  contentRecClass
);
router.post(
  "/content/notes",
  // passport.authenticate("admin", { session: false }),
  upload.single("file"),
  contentNotes
);
router.post(
  "/content/QA",
  // passport.authenticate("admin", { session: false }),
  upload.single("file"),
  contentQA
);

router.post(
  "/content/Activity",
  // passport.authenticate("admin", { session: false }),
  upload.single("file"),
  contentActivity
);

//route for adding activities in bulk using excel sheet
router.post("/content/activities", upload.single("file"), addActivities);

router.post("/content/game", UploadGames);

//route for adding games in bulk using excel sheet
router.post("/content/games", upload.single("file"), addGames);

router.post(
  "/content/Assignment",
  // passport.authenticate("admin", { session: false }),
  upload.single("file"),
  contentAssignment
);
router.post(
  "/content/AvURL",
  // passport.authenticate("admin", { session: false }),
  upload.single("file"),
  uploadAvURL
);
router.post(
  "/content/RecClassURL",
  // passport.authenticate("admin", { session: false }),
  upload.single("file"),
  uploadRecClassURL
);

//route to add recorded classes in bulk using excel with video link
router.post("/content/addRecClasses", upload.single("file"), addRecClasses);

//Parent Routes
router.post("/Parent", upload.single("file"), parent.addParent);

//route to add animated videos in bulk using excel sheet
router.post(
  "/content/addAnimatedVideos",
  upload.single("file"),
  addAnimatedVideos
);

router.post("/contact/details", contactDetails);

module.exports = router;
