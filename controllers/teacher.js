const express = require("express");
const jwt = require("jsonwebtoken");
const argon2 = require("argon2");

const {
  Teacher,
  validateTeacher,
  validateLogin,
} = require("../models/teacher");
const argon = require("argon2");
const { Subject } = require("../models/subject");
const { Class } = require("../models/class");
const { Schema, default: mongoose } = require("mongoose");
const { default: axios } = require("axios");

const { cloudinary } = require("../utils/cloudinary");
const { School } = require("../models/School");
const { Student } = require("../models/student");
const { Parent } = require("../models/parent");
const Notification = require("../models/notification");
const { uploadS3, getFileStream, deleteS3 } = require("./aws");
const StreamChat = require("stream-chat").StreamChat;
const { connect } = require("getstream");
const StudentRecord = require("../models/studentRecord");
const xlsx = require("node-xlsx");
const {
  generateResetPasswordToken,
  verifyResetPasswordToken,
} = require("../utils/forgetPassHandler");
const { sendResetPasswordByEmail } = require("../utils/mail");
const { RDS } = require("aws-sdk");
const studentRecord = require("../models/studentRecord");
const { SubProgress } = require("../models/subject_student");
const HttpError = require("../models/httpError");
const { generateAuthToken } = require("../config/generateToken");
const { generateOTP } = require("../utils/OTPservice");
const { sendLoginOTPByEmail } = require("../utils/sendOTP");
const OTPModel = require("../models/loginOTP");

const teacher = {};

//Show all teachers
teacher.index = async (req, res) => {
  const teachers = await Teacher.find({});
  res.json({ teachers });
};

//Form to add new teacher
teacher.renderNewForm = (req, res) => {
  res.redirect("");
};

//Render form to update a teacher
teacher.renderEditForm = async (req, res) => {
  const { id } = req.params;
  const teacher = await Teacher.findById(id);
  if (!teacher) {
    return res.redirect("/teachers/show");
  }
  res.redirect("");
};

//login a teacher
teacher.Login = async (req, res, next) => {
  try {
    const { error } = validateLogin(req.body);
    if (error) {
      res.status(400).send({ message: error.details[0].message });
      return;
    }
    const teacher = await Teacher.findOne({ email: req.body.email }); //Heavy Calculation or API Hit

    if (!teacher) {
      return res.status(401).send({ message: "Teacher not found!" });
    }

    const success = await argon.verify(teacher.password, req.body.password);

    if (success) {
      // check if 2FA is on or off
      if (teacher.is2FA === false) {
        //2FA is off
        const token = generateAuthToken(teacher._id);
        return res.status(200).send({
          token: "Bearer " + token,
          message: "Logged In Successfully",
        });
      }

      // 2FA is on
      const OTP = generateOTP();
      const result = await sendLoginOTPByEmail(teacher.email, OTP);
      if (result !== 1) {
        return res
          .status(401)
          .send({ message: "Error while sending login OTP" });
      }

      try {
        await OTPModel({
          id: teacher._id,
          otp: OTP,
          email: teacher.email,
        }).save();
      } catch (err) {
        console.error(err);
        return res
          .status(500)
          .send({ message: `${err.message || "Internal server Error"}` });
      }

      return res
        .status(200)
        .send({ message: "Login OTP has been sent to your email" });
      // teacher.password = undefined;t
      // teacher = await teacher.populate("subjects");
      // teacher = await teacher.populate("classes");
      // const classTeacher = await Class.findOne({ _id: teacher.classTeacher });
      // console.log(classTeacher);
      // console.log(classTeacher);
      // teacher.classTeacher = classTeacher;
      // teacher.subjects = await Promise.all(
      //   teacher.subjects.map(async (sub) => {
      //     const subj = await sub.populate("subSubjects");
      //     return subj;
      //   })
      // );
    } else {
      return res.status(401).send({ message: "Invalid credentials" });
    }
  } catch (e) {
    console.log(e);
    res.status(500).send({ message: "Internal server error" });
  }
};

teacher.verifyLoginOTP = async (req, res, next) => {
  try {
    const { otp, email } = req.body;
    if (!otp) {
      return res.status(400).json({ error: "OTP not found" });
    }
    const savedOTP = await OTPModel.findOne({ email });
    if (!savedOTP) {
      return res.status(404).json({ error: "OTP not found or expires" });
    }
    if (savedOTP.otp !== otp) {
      return res.status(401).send({ message: "OTP did not match" });
    }
    await savedOTP.delete();
    const teacher = await Teacher.findOne({
      email: req.body.email,
    });
    const token = generateAuthToken(teacher._id);
    res.status(200).send({
      token: "Bearer " + token,
      message: "Logged In Successfully",
    });
  } catch (err) {
    console.log(err);
    return next(
      new HttpError(`${err.message || "Internal server Error"}`, 500)
    );
  }
};

// change password
teacher.ChangePassword = async (req, res) => {
  try {
    const { password } = req.body;
    if (!password) {
      return res.status(400).send("All the fields are required");
    }

    const hashedPassword = await argon.hash(password);

    const teacher = await Teacher.findOneAndUpdate(
      { email: req.user.email },
      { $set: { password: hashedPassword } },
      { returnNewDocument: true }
    );

    return res.status(200).send({
      teacher,
      message: "Password Changed Successfully",
    });
  } catch (err) {
    console.log(err);
    res.status(500).send({ message: "Internal Server Error" });
  }
};

// forget password
teacher.forgotPassword = async (req, res) => {
  try {
    const { email } = req.body;
    if (!email) {
      return res.status(400).json({ message: "Invalid Credentials!" });
    }

    const user = await Teacher.findOne({ email: email });
    if (!user) {
      return res.status(401).send({ message: "Invalid Email" });
    }
    let token;
    try {
      token = await generateResetPasswordToken(user._id);
    } catch (err) {
      return res.status(500).json({ message: "Internal Server Error!" });
    }
    const link = `${process.env.FRONTEND_URL}teacher/reset-password/${token}`;

    // send mail
    const result = await sendResetPasswordByEmail(email, link);

    if (result !== 1) {
      return res.status(401).send({ message: "Error while sending email" });
    }
    return res
      .status(200)
      .send({ message: "Reset password link has been sent" });
  } catch (err) {
    console.log(err);
    res.status(500).send({ message: "Internal Server Error" });
  }
};

// reset password
teacher.ResetPassword = async (req, res) => {
  try {
    const { token } = req.params;
    if (!token) {
      return res.status(401).send({ message: " Token Not Found!" });
    }
    const verified = jwt.verify(
      token,
      process.env.FORGET_PASSWORD_TOKEN_SECRET
    );
    if (verified) {
      const user_id = verified.payload;
      const isValidUser = await verifyResetPasswordToken(user_id);

      if (isValidUser === false) {
        return res.status(498).send({ message: "This link has been expired!" });
      }

      // new password
      const { newPassword } = req.body;
      if (!newPassword) {
        return res.status(401).send({ message: " Password Not Found!" });
      }
      const hashPassword = await argon2.hash(newPassword);
      try {
        const user = await Teacher.findByIdAndUpdate(
          user_id,
          { password: hashPassword },
          { new: true }
        );
        if (!user) {
          return res.status(401).send({ message: "Password not set" });
        }
      } catch (err) {
        return res.status(500).json({ message: "Internal Server Error!" });
      }

      return res.status(200).send({ message: "Password has been Reset!" });
    }
  } catch (err) {
    console.log(err);
    return res.status(500).json({ message: "Invalid Token!", err: err });
  }
};

teacher.getAll = async (req, res, next) => {
  // console.log("get all triggering");
  try {
    req.user.password = undefined;
    let data1 = await req.user.populate("subjects");

    data1 = await req.user.populate({
      path: "notifications",
      model: "Notification",
    });

    let data2 = await data1.populate("classes");
    data2 = await data2.populate({ path: "school", select: "schoolName" });

    if (data2.classTeacher) {
      const classTeacher = await Class.findOne({
        _id: data2.classTeacher,
      });
      data2.classTeacher = classTeacher;
    }
    let schoolId;
    if (data2.school._id) {
      schoolId = data2.school._id;
    }
    const school = await School.findById(schoolId).select("image -_id");

    data2.classes = await Promise.all(
      data2.classes.map(async (stu) => {
        const student1 = await stu.populate("students");
        return student1;
      })
    );
    data2.subjects = await Promise.all(
      data2.subjects.map(async (sub) => {
        const subj = await sub.populate("subSubjects");
        return subj;
      })
    );

    const updatedTeacher = {
      ...data2.toObject(),
      schoolLogo: school.image,
    };

    console.log(updatedTeacher);

    res.send(updatedTeacher);
  } catch (error) {
    console.error(error);
    res.status(500).send({ message: "Internal Server Error" });
  }
};

//get all the teachers of a school
teacher.getTeachersOfSchool = async (req, res, next) => {
  try {
    //restucturing from the params
    const { schoolId } = req.params;

    // Check if we are getting the data from the body
    if (!schoolId) {
      return next(
        new HttpError("Could not find the school id being sent!", 400)
      );
    }

    const idList = [schoolId];
    for (let id of idList) {
      if (!id) {
        continue;
      }
      const isValidObjectId = mongoose.Types.ObjectId.isValid(id);
      const isStringObjectId = typeof id === "string" && id.length === 24;

      if (!isValidObjectId && !isStringObjectId) {
        console.error("Invalid ID provided!");
        return next(new HttpError("Invalid ID", 400));
      }
    }

    const teacher = await Teacher.find({ school: schoolId }).select(
      "firstName lastName classes subjects"
    );

    if (!teacher) {
      console.error("Could not find the teacher with the given school id!");
      return next(new HttpError("Could not find the teachers!", 404));
    }

    //send the teacher as the response
    res
      .status(200)
      .json({ message: "Successfully sent the teachers", teacher });
  } catch (error) {
    console.error(error);
    return next(new HttpError("Internal Server Error", 500));
  }
};

//View all subjects
teacher.getSubject = async (req, res, next) => {
  try {
    const subject = await Subject.findOne({ _id: req.query.subjectId });
    if (subject) {
      res.status(200).send(subject);
      return;
    } else {
      res.status(404).send({ message: "Subject not found" });
    }
  } catch (error) {
    res.status(500).send({ message: "Internal server error" });
  }
};
teacher.getSubjects = async (req, res, next) => {
  try {
    const subjects = req.user.subjects;
    const subjectNames = [];
    subjects.forEach(async (element) => {
      subjectNames.push(await Subject.findOne({ _id: element }));
    });
    res.status(200).send(subjectNames);
  } catch (e) {
    res.status(500).send({ message: "Internal server error" });
  }
};

//To create new Teacher
teacher.newTeacher = async (req, res, next) => {
  const teacher = new Teacher(req.body.teacher);
  await teacher.save();
  res.redirect(`/teachers/${teacher._id}`);
};

//View Subject
teacher.viewSubject = async (req, res, next) => {
  try {
    const subjectDetails = await Subject.findById(req.params.id);
    if (!subjectDetails) {
      return res.status(404).send({ message: "Subject not found" });
    }
    res.status(200).send(subjectDetails);
  } catch (e) {
    res.status(500).send({ message: "Internal server error" });
  }
};

//Get School
teacher.getSchool = async (req, res, next) => {
  try {
    const schoolOfTeacher = await School.findById(req.user.schoolId);
    res.status(200).send(schoolOfTeacher);
  } catch (e) {
    res.status(500).send({ message: "Internal server error" });
  }
};

//Show activity status
teacher.activityStatus = async (req, res, next) => {
  try {
    const subjectDetails = await Subject.findById(req.params.id);
    if (!subjectDetails) {
      return res.status(404).send({ message: "Subject not found" });
    }
    var count = 0;
    subjectDetails.activityStatus.forEach((element) => {
      if (element === 1) {
        count++;
      }
    });
    const percentCompleted =
      (count * 100) / subjectDetails.activityStatus.length;
    res.status(200).send(percentCompleted);
  } catch (e) {
    res.status(500).send({ message: "Internal server error" });
  }
};

//Update activity status
teacher.updateActivityStatus = async (req, res, next) => {
  try {
    const { id, topic } = req.params;
    const subjectDetails = await Subject.findById(id);
    if (!subjectDetails) {
      return res.status(404).send({ message: "Subject not found" });
    }

    let newActivityStatus = [...subjectDetails.activityStatus];
    newActivityStatus[topic] =
      subjectDetails.activityStatus[topic] === 1 ? 0 : 1;
    await Subject.findByIdAndUpdate(
      id,
      { $set: { activityStatus: newActivityStatus } },
      { $new: true }
    );
    res.status(200).redirect("/activityStatus/" + id);
  } catch (e) {
    res.status(500).send({ message: "Internal server error" });
  }
};

//To delete a teacher
teacher.deleteTeacher = async (req, res) => {
  const { id } = req.params;
  // console.log(id)
  await Teacher.findByIdAndDelete({ _id: id });
  // console.log("teacher deleted")
  res.redirect(`/teacher/show`);
};

//Put route to edit teacher details.
teacher.updateTeacher = async (req, res) => {
  const { id } = req.params;
  const teacher = await Teacher.findByIdAndUpdate(id, {
    ...req.body.teacher,
  });
  res.redirect(`/teacher/${teacher._id}`);
};

teacher.uploadAv = async (req, res, next) => {
  try {
    const { subjectId } = req.body;
    const subject = await Subject.findById(subjectId);

    if (subject) {
      // res.send({
      //   video: req.files.video,
      //   image: req.files.image,
      // });
      const video =
        "data:image/jpeg;base64," +
        Buffer.from(req.files.video[0].buffer).toString("base64");
      const img =
        "data:image/jpeg;base64," +
        Buffer.from(req.files.image[0].buffer).toString("base64");
      //res.send({ image: img, video: video });
      const imageResponse = await axios.post(
        "http://localhost:8000/api/image/addImage",
        {
          img: img,
        }
      );
      const videoResponse = await cloudinary.uploader.upload(video, {
        resource_type: "video",
        public_id: "dev_setups",
        chunk_size: 6000000,
        eager: [
          {
            width: 300,
            height: 300,
            crop: "pad",
            audio_codec: "none",
          },
          {
            width: 160,
            height: 100,
            crop: "crop",
            gravity: "south",
            audio_codec: "none",
          },
        ],
        eager_async: true,
        eager_notification_url: "https://mysite.example.com/notify_endpoint",
      });
      const av = {
        Name: req.body.name,
        video: videoResponse,
        image: imageResponse.data,
      };
      const updatedSubject = await Subject.findOneAndUpdate(
        { _id: subjectId },
        { $push: { animatedVideo: av } }
      );
      if (updatedSubject)
        res.status(200).send({
          message: "Video uploaded successfully",
          data: av,
        });
      // res.send({
      //   videoResponse: videoResponse.url,
      //   imageResponse: imageResponse.data.url,
      // });
    } else {
      res.status(404).send({
        message: "Subject with the given id doesnt exist",
      });
    }
  } catch (error) {
    //console.error(error);
    res.status(500).send({
      message: "Internal Server Error",
      error: error.message,
    });
  }
};
teacher.uploadRecClass = async (req, res, next) => {
  try {
    // console.log(req.body);
    const subjectId = req.body.subjectId;
    const subject = await Subject.findById(subjectId);

    if (subject) {
      // res.send({
      //   video: req.files.video,
      //   image: req.files.image,
      // });
      const video =
        "data:image/jpeg;base64," +
        Buffer.from(req.files.video[0].buffer).toString("base64");
      const img =
        "data:image/jpeg;base64," +
        Buffer.from(req.files.image[0].buffer).toString("base64");
      //res.send({ image: img, video: video });
      const imageResponse = await axios.post(
        "http://localhost:8000/api/image/addImage",
        {
          img: img,
        }
      );
      const videoResponse = await cloudinary.uploader.upload(video, {
        resource_type: "video",
        public_id: "dev_setups",
        chunk_size: 6000000,
        eager: [
          {
            width: 300,
            height: 300,
            crop: "pad",
            audio_codec: "none",
          },
          {
            width: 160,
            height: 100,
            crop: "crop",
            gravity: "south",
            audio_codec: "none",
          },
        ],
        eager_async: true,
        eager_notification_url: "https://mysite.example.com/notify_endpoint",
      });
      const recClass = {
        Name: req.body.name,
        video: videoResponse,
        image: imageResponse.data,
      };
      const updatedSubject = await Subject.findOneAndUpdate(
        { _id: subjectId },
        { $push: { recClass: recClass } }
      );
      if (updatedSubject)
        res.status(200).send({
          message: "Video uploaded successfully",
          data: recClass,
        });
    } else {
      res.status(404).send({
        message: "Subject with the given id doesnt exist",
      });
    }
  } catch (error) {
    res.status(500).send({
      message: "Internal Server Error",
      error: error.message,
    });
  }
};
teacher.deleteRecClass = async (req, res, next) => {
  try {
    const { subjectId, name } = req.query;

    // pull the activity (if present) from the subject
    const updated = await Subject.findOneAndUpdate(
      { _id: subjectId, "recClass.Name": name },
      { $pull: { recClass: { Name: name } } }
    );
    if (!updated) {
      return res
        .status(404)
        .send({ message: `Subject or ${name} does not exist` });
    }

    // update the subprogress of student pull the given subject from subprogress also
    const subProgress = await SubProgress.findOneAndUpdate(
      {
        subject: subjectId,
        recClassStatus: name,
      },
      { $pull: { recClassStatus: name } }
    );

    return res
      .status(200)
      .send({ message: `${name} Deleted Successfully`, updated });
  } catch (err) {
    console.error(err);
    return res
      .status(500)
      .send({ message: err.message || "Internal server error" });
  }
};
teacher.deleteAv = async (req, res, next) => {
  try {
    const { subjectId, name } = req.query;

    // pull the av (if present) from the subject
    const updated = await Subject.findOneAndUpdate(
      { _id: subjectId, "animatedVideo.Name": name },
      { $pull: { animatedVideo: { Name: name } } }
    );
    if (!updated) {
      return res
        .status(404)
        .send({ message: `Subject or ${name} does not exist` });
    }

    // update the subprogress of student pull the given av from subprogress also
    const subProgress = await SubProgress.findOneAndUpdate(
      {
        subject: subjectId,
        animatedVideoStatus: name,
      },
      { $pull: { animatedVideoStatus: name } }
    );

    return res
      .status(200)
      .send({ message: `${name} Deleted Successfully`, updated });
  } catch (err) {
    console.error(err);
    return res
      .status(500)
      .send({ message: err.message || "Internal server error" });
  }
};
teacher.deleteGame = async (req, res, next) => {
  try {
    const { subjectId, name } = req.query;

    // pull the game (if present) from the subject
    const updated = await Subject.findOneAndUpdate(
      { _id: subjectId, "game.Name": name },
      { $pull: { game: { Name: name } } }
    );
    if (!updated) {
      return res
        .status(404)
        .send({ message: `Subject or ${name} does not exist` });
    }

    return res
      .status(200)
      .send({ message: `${name} Deleted Successfully`, updated });
  } catch (err) {
    console.error(err);
    return res
      .status(500)
      .send({ message: err.message || "Internal server error" });
  }
};

teacher.deleteActivity = async (req, res) => {
  // TODO : delete this from S3 also
  try {
    const { subjectId, name } = req.query;

    // pull the activity (if present) from the subject
    const updated = await Subject.findOneAndUpdate(
      { _id: subjectId, "activity.Name": name },
      { $pull: { activity: { Name: name } } }
    );
    if (!updated) {
      return res
        .status(404)
        .send({ message: `Subject or ${name} does not exist` });
    }

    // update the subprogress of student pull the given subject from subprogress also
    const subProgress = await SubProgress.findOneAndUpdate(
      {
        subject: subjectId,
        activityStatus: name,
      },
      { $pull: { activityStatus: name } }
    );

    return res
      .status(200)
      .send({ message: `Activity ${name} Deleted Successfully`, updated });
  } catch (err) {
    console.error(err);
    return res
      .status(500)
      .send({ message: err.message || "Internal server error" });
  }
};

teacher.getAv = async (req, res, next) => {
  try {
    const subjectId = req.query.subjectId;
    const subject = await Subject.findOne({ _id: subjectId });
    if (subject) {
      res.status(200).send(subject.animatedVideo);
    } else {
      res.status(404).send({
        message: "Subject with the given id doesnt exist",
      });
    }
  } catch (error) {
    console.error(error);
    return res.status(500).send({ message: "Internal server error" });
  }
};
teacher.addDocuments = async (req, res, next) => {
  try {
    // console.log(req.body.documentKey);
    const fileResponse = await uploadS3(
      req.file,
      req.body.documentKey,
      req.body.contentType
    );
    // console.log(fileResponse);
    if (fileResponse != false) {
      const updatedTeacher = await Teacher.findOneAndUpdate(
        { email: req.user.email },
        {
          $push: {
            documents: {
              ...fileResponse,
            },
          },
        },
        { new: true }
      );
      if (updatedTeacher) {
        res.status(200).send(updatedTeacher);
      }
    } else {
      res.status(409).send("File Already Exists");
    }
  } catch (error) {
    console.error(error);
    res.status(500).send({ message: "Internal server error" });
  }
};
teacher.deleteDocument = async (req, res, next) => {
  try {
    // console.log(req.query.key);

    const updatedTeacher = await Teacher.updateOne(
      { email: req.user.email },
      { $pull: { documents: { Key: req.query.key } } }
    );

    // console.log(updatedTeacher);
    const fileResponse = await deleteS3(req.query.key);
    // console.log("document deleted: ", fileResponse);
    return res.status(202).json({ message: `Document deleted successfully!` });
  } catch (error) {
    console.error(error);
    res.status(500).send({ message: "Internal server error" });
  }
};
teacher.viewDocuments = async (req, res, next) => {
  try {
    const documents = req.user.documents;
    res.status(200).send({
      TeacherDocuments: documents,
      StudentDocuments: documents,
    });
  } catch (e) {
    console.error(e);
    res.status(500).send({ message: "Internal server error" });
  }
};

teacher.addSubject = async (req, res, next) => {
  try {
    const subject = await Subject.find({ _id: req.query.subjectId });
    if (subject) {
      const updatedTeacher = await Teacher.findOneAndUpdate(
        { email: req.user.email },
        { $push: { subjects: req.query.subjectId } }
      );
      if (updatedTeacher) {
        res.status(200).send(updatedTeacher);
      }
    }
  } catch (error) {
    console.error(error.message);
    res.status(500).send({ message: "Internal server error" });
  }
};

teacher.notifInfo = async (req, res, next) => {
  const schoolId = req.params.schoolId;
  try {
    const school = await School.findById(schoolId);
    if (!school) {
      return res.status(404).send({ message: "No such school found 😒" });
    }

    //format
    let info = {
      studentInfo: {
        name: [],
        id: [],
      },
      teacherInfo: {
        name: [],
        id: [],
      },
      parentInfo: {
        name: [],
        id: [],
      },
      classInfo: {
        name: [],
        id: [],
      },
    };

    var popu = [
      { path: "teachers", select: "firstName lastName _id" },
      {
        path: "students",
        select: "firstName lastName _id",
        populate: { path: "parents", select: "firstName lastName _id" },
      },
      {
        path: "classes",
        select: "grade div stream _id",
      },
    ];

    let details = await School.findById(schoolId).populate(popu);

    for (const student of details.students) {
      info.studentInfo.id.push(student._id);
      info.studentInfo.name.push(student.firstName + " " + student.lastName);
      for (const parent of student.parents) {
        if (!info.parentInfo.id.includes(parent._id)) {
          info.parentInfo.id.push(parent._id);
          info.parentInfo.name.push(parent.firstName + " " + parent.lastName);
        }
      }
    }

    for (const teacher of details.teachers) {
      info.teacherInfo.name.push(teacher.firstName + " " + teacher.lastName);
      info.teacherInfo.id.push(teacher._id);
    }

    //adding class to the data
    for (const cl of details.classes) {
      info.classInfo.name.push(
        `${cl.grade} ${cl.stream === "NA" ? cl.div : cl.stream}`
      );
      info.classInfo.id.push(cl._id);
    }

    res.status(200).send(info);
  } catch (e) {
    console.log(e);
    res.status(500).send({ message: "Internal server error" });
  }
};

teacher.notification = async (req, res, next) => {
  const schoolId = req.params.schoolId;
  const role = req.query.role;

  const school = await School.findById(schoolId).select("schoolName");
  let teacher;
  if (role == "teacher") {
    teacher = await Teacher.findById(req.body.teacherId).select(
      "firstName lastName"
    );
  }

  try {
    if (!req.body.meetingName || !req.body.meetingId) {
      return res
        .status(404)
        .send({ message: "Meeting id or Meeting name is missing" });
    }

    let recievers = [];
    let students = req.body.students;
    let parents = req.body.parents;
    let teachers = req.body.teachers;

    if (students) {
      // const recievers1 = await Promise.all(
      //   students.map(async (e) => {
      //     const student = await Student.findById(e).select("-password");
      //     if (!student) {
      //       return res
      //         .status(404)
      //         .send({ message: `Student with id ${e} does not exist` });
      //     }
      //     return student;
      //   })
      // );
      // recievers = [...recievers1];
      for (const id of students) {
        const student = await Student.findById(id).select("-password");
        if (!student) {
          console.log("Student not found");
          throw new Error("Student not found");
        } else {
          recievers.push(student);
        }
      }
    }
    // console.log(recievers1);
    if (parents) {
      // const recievers2 = await Promise.all(
      //   parents.map(async (e) => {
      //     const parent = await Parent.findById(e).select("-password");
      //     if (!parent) {
      //       return res
      //         .status(404)
      //         .send({ message: `Parent with id ${e} does not exist` });
      //     }
      //     return parent;
      //   })
      // );
      // recievers = [...recievers, ...recievers2];
      for (const id of parents) {
        const parent = await Parent.findById(id).select("-password");
        if (!parent) {
          console.log("parent not found");
          throw new Error("parent not found");
        } else {
          recievers.push(parent);
        }
      }
    }

    // console.log(recievers2);
    if (teachers) {
      // const recievers3 = await Promise.all(
      //   teachers.map(async (e) => {
      //     const mappedTeacher = await Teacher.findById(e).select("-password");
      //     if (!mappedTeacher) {
      //       // return res
      //       //   .status(404)
      //       //   .send({ message: `Teacher with id ${e} does not exist` });
      //       throw new Error("Teacher not found");
      //     }
      //     console.log(mappedTeacher);
      //     if (mappedTeacher._id.toString() != teacher._id.toString()) {
      //       return mappedTeacher;
      //     }
      //     return null;
      //   })
      // );
      // recievers = [...recievers, ...recievers3];

      // recievers = [...recievers, ...recievers2];
      for (const id of teachers) {
        const mappedTeacher = await Teacher.findById(id).select("-password");
        if (!mappedTeacher) {
          console.log("parent not found");
          throw new Error("parent not found");
        } else if (teacher) {
          if (mappedTeacher._id.toString() != teacher._id.toString()) {
            recievers.push(mappedTeacher);
          }
        } else {
          recievers.push(mappedTeacher);
        }
      }
    }
    recievers = recievers.filter((reciever) => {
      if (reciever != null) {
        return reciever;
      }
    });

    //creating a session
    const session = await mongoose.startSession();
    //starting the transaction
    session.startTransaction();

    let sender = "";
    let sender_id = "";
    let title = "";

    if (role === "teacher") {
      sender = `${teacher.firstName} ${teacher.lastName}`;
      sender_id = req.body.teacherId;
      title = `${teacher.firstName} ${teacher.lastName} has created a new meeting`;
    } else if (role === "school") {
      sender = `${school.schoolName}`;
      sender_id = schoolId;
      title = `${school.schoolName} has created a new meeting`;
    }

    const notification = new Notification({
      receiver_id: recievers,
      sender: sender,
      sender_id: sender_id,
      title: title,
      // text: `Meeting Name : ${req.body.meetingName}, Meeting id : ${req.body.meetingId}`,
      meetingId: req.body.meetingId,
      meetingName: req.body.meetingName,
      active: true,
      type: ["meeting"],
    });

    await notification.save({ session });

    for (i = 0; i < recievers.length; i++) {
      if (recievers[i] == null) {
        continue;
      }
      recievers[i].notifications.push(notification._id);
      await recievers[i].save({ session });
    }

    //committing the transaction
    session.commitTransaction();

    return res.status(201).json({ message: "Meeting created" });
  } catch (e) {
    console.log(e);
    res.status(500).send({ message: "Internal server error" });
  }
};

// upload students marks
teacher.uploadRecords = async (req, res) => {
  try {
    if (req.file == undefined) {
      return res.status(400).send("Please upload an excel file!");
    }

    const { id, classId } = req.body; // check for ids

    // const teacher_email = req.body.email

    const workbook = xlsx.parse(req.file.buffer);
    // console.log(workbook[0])
    const testName = workbook[0].name;
    const rows = workbook[0].data;
    const n = rows.length;
    const header = workbook[0].data[0];
    const m = workbook[0].data[0].length;
    var records = [];

    const student_Records = await StudentRecord.find({
      schoolId: id,
      classId: classId,
      "studentRecords.testName": testName,
    }).count();

    if (student_Records) {
      return res.status(409).send({
        message: `Test Record for ${testName} Already Exists!`,
        student_Records,
      });
    }

    // read file
    for (i = 1; i < n; i++) {
      let row = rows[i];
      const data = {
        testName: testName,
      };
      for (j = 0; j < m; j++) {
        data[header[j]] = row[j];
      }
      console.log(data);

      const student = await Student.findOne({
        admNo: data.addNo,
        classId: classId,
      });

      if (!student) {
        return res
          .status(400)
          .json("Student with admission no " + data.addNo + " not found");
      }
      // console.log(student)
      records.push(data);
    }

    const student_record = await new StudentRecord({
      schoolId: id,
      classId,
      studentRecords: records,
      // createdBy: teacher_email
    }).save();

    return res.status(200).send({ message: "Record updated successfully" });
  } catch (err) {
    console.log(err);
    return res.status(500).send({
      message: "Could not upload the file",
    });
  }
};

// get records of all students of a class
teacher.getAllRecords = async (req, res) => {
  try {
    const school_id = req.body.id; //check for ids
    const classId = req.body.classId;

    const students_Records = await StudentRecord.find({
      $and: [{ schoolId: school_id, classId: classId }],
    });
    return res.status(200).send(students_Records);
  } catch (err) {
    return res.status(500).send({ message: "Internal server error", err: err });
  }
};

// delete a test record
teacher.deleteParticularTestRecord = async (req, res) => {
  try {
    const { testId } = req.query;

    const deletedTestResult = await studentRecord.findByIdAndDelete(testId);
    if (deletedTestResult) {
      return res.status(200).json({
        message: "Test record deleted successfully",
        Result: deletedTestResult,
      });
    }
    return res.status(404).json({ message: "Test record not found" });
  } catch (err) {
    return res
      .status(500)
      .send({ message: "Internal server error", err: err.message });
  }
};

// get records of a particular class
teacher.getStudentRecord = async (req, res) => {
  try {
    const addNo = Number(req.params.addNo);
    const schoolId = req.params.schoolId;

    const student_Records = await StudentRecord.find(
      { schoolId: schoolId, studentRecords: { $elemMatch: { addNo: addNo } } },
      { "studentRecords.$": 1, _id: 1 }
    );

    if (!student_Records) {
      return res.status(200).json({ message: "No student records found" });
    }

    return res.status(200).send(student_Records);
  } catch (err) {
    return res.status(500).send({ message: "Internal server error", err: err });
  }
};

teacher.deleteAssignment = async (req, res) => {
  try {
    const { subjectId, name } = req.query;

    // delete from S3 bucket
    const fileResponse = await deleteS3(name);

    // pull the activity (if present) from the subject
    const updated = await Subject.findOneAndUpdate(
      { _id: subjectId, "assignments.name": name },
      { $pull: { assignments: { name: name } } }
    );
    if (!updated) {
      return res
        .status(404)
        .send({ message: `Subject or Assignment ${name} does not exist` });
    }

    // update the subprogress of students (pull the given assignment from subprogress also)
    const subProgress = await SubProgress.findOneAndUpdate(
      {
        subject: subjectId,
        assignmentsStatus: name,
      },
      { $pull: { assignmentsStatus: name } }
    );
    return res
      .status(200)
      .send({ message: `Assignment ${name} Deleted Successfully`, updated });
  } catch (err) {
    console.error(err);
    res.status(500).send({ message: err.message || "Internal server error" });
  }
};

teacher.deleteQA = async (req, res, next) => {
  try {
    const { subjectId, name } = req.query;

    // delete from S3 bucket
    const fileResponse = await deleteS3(name);

    // pull the game (if present) from the subject
    const updated = await Subject.findOneAndUpdate(
      // TODO : delete this from S3 also
      { _id: subjectId, "qa.name": name },
      { $pull: { qa: { name: name } } }
    );
    if (!updated) {
      return res
        .status(404)
        .send({ message: `Subject or ${name} does not exist` });
    }

    return res
      .status(200)
      .send({ message: `${name} Deleted Successfully`, updated });
  } catch (err) {
    console.error(err);
    res.status(500).send({ message: err.message || "Internal server error" });
  }
};

teacher.deleteNotes = async (req, res, next) => {
  try {
    const { subjectId, name } = req.query;

    // delete from S3 bucket
    const fileResponse = await deleteS3(name);

    // pull the game (if present) from the subject
    const updated = await Subject.findOneAndUpdate(
      // TODO : delete this from S3 also
      { _id: subjectId, "notes.name": name },
      { $pull: { qa: { name: name } } }
    );
    if (!updated) {
      return res
        .status(404)
        .send({ message: `Subject or ${name} does not exist` });
    }

    return res
      .status(200)
      .send({ message: `${name} Deleted Successfully`, updated });
  } catch (err) {
    console.error(err);
    res.status(500).send({ message: err.message || "Internal server error" });
  }
};

teacher.deleteSubject = async (req, res, next) => {
  try {
    //restructuring from request body
    const { schoolId, teacherId, subjectId } = req.body;

    // Check if we are getting the data from the body
    if (!schoolId || !subjectId || !teacherId) {
      return next(new HttpError("Could not find the id being sent!", 400));
    }

    const idList = [schoolId, teacherId, subjectId];
    for (let id of idList) {
      if (!id) {
        continue;
      }
      const isValidObjectId = mongoose.Types.ObjectId.isValid(id);
      const isStringObjectId = typeof id === "string" && id.length === 24;

      if (!isValidObjectId && !isStringObjectId) {
        console.error("Invalid ID provided!");
        return next(new HttpError("Invalid ID", 400));
      }
    }

    //finding the school
    const school = await School.findById(schoolId);
    if (!school) {
      return next(new HttpError("School not found!", 404));
    }

    // Find a subject by its ID and update the isSelected status
    try {
      await Subject.findOneAndUpdate(
        { _id: subjectId }, // Replace 'your_subject_id_here' with the actual subject ID you want to update
        { $set: { "status.isSelected": false } },
        { new: true }
      );
    } catch (error) {
      console.error(error);
      return next(
        new HttpError("Something went wrong in updating the subject!", 500)
      );
    }

    //finding the teacher
    const teacher = await Teacher.findOne({
      _id: teacherId,
      school: schoolId,
      subjects: subjectId,
    }).select("subjects");
    if (!teacher) {
      console.error("No teacher found with the given id for the given school!");
      return next(new HttpError("No teacher found!", 404));
    }

    //delete the subject for the teacher
    teacher.subjects.pull(subjectId);
    await teacher.save();

    res.status(200).json({ message: "Deleted the subjects for the teacher" });
  } catch (error) {
    console.error(error);
    return next(new HttpError("Internal Server Error", 500));
  }
};

//controller for adding subject to teacher api
teacher.addTeacherSubject = async (req, res, next) => {
  //session
  const session = await mongoose.startSession();
  session.startTransaction();
  try {
    //restructuring from request body
    const { schoolId, teacherId, subjectId } = req.body;

    // Check if we are getting the data from the body
    if (!schoolId || !subjectId || !teacherId) {
      return next(new HttpError("Could not find the id(s) being sent!", 400));
    }

    const idList = [schoolId, teacherId, subjectId];
    for (let id of idList) {
      if (!id) {
        continue;
      }
      const isValidObjectId = mongoose.Types.ObjectId.isValid(id);
      const isStringObjectId = typeof id === "string" && id.length === 24;

      if (!isValidObjectId && !isStringObjectId) {
        console.error("Invalid ID provided!");
        return next(new HttpError("Invalid ID", 400));
      }
    }

    //finding the school
    const school = await School.findById(schoolId);
    if (!school) {
      return next(new HttpError("School not found!", 404));
    }

    //finding the teacher
    const teacher = await Teacher.findOne({
      _id: teacherId,
      school: schoolId,
    }).select("subjects");
    if (!teacher) {
      console.error("No teacher found with the given id for the given school!");
      return next(new HttpError("No teacher found for the given school!", 404));
    }

    //finding the subject in the school's list of subject
    const subject = await Subject.findOne({
      _id: subjectId,
      school: schoolId,
    }).select("id subSubjects");
    if (!subject) {
      console.error("No subject found with the given id for the given school!");
      return next(new HttpError("Subject not found!", 404));
    }

    if (subject.status.isSelected === true) {
      return next(new HttpError("Subject is already assigned!", 401));
    }

    //finding the subsubjects of the subjects if any
    const subSubjects = await Subject.find({
      _id: { $in: subject.subSubjects },
    }).select("subSubjects");

    //add the teacher to the sub subjects and update the status
    for (const subSubject of subSubjects) {
      subSubject.status.isSelected = true;
      subSubject.status.teacherId = teacherId;
      await subSubject.save(session);
    }

    subject.status.isSelected = true;
    subject.status.teacherId = teacherId;
    await subject.save(session);

    //add the subject to the teacher
    teacher.subjects.push(subjectId);
    await teacher.save(session);

    res
      .status(201)
      .json({ message: "Successfully added the subject to the teacher!" });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: "Internal Server Error" });
  }
};

//get all the teachers of a school
teacher.getTeachersOfSchool = async (req, res, next) => {
  try {
    //restucturing from the params
    const { schoolId } = req.params;

    // Check if we are getting the data from the body
    if (!schoolId) {
      return next(
        new HttpError("Could not find the school id being sent!", 400)
      );
    }

    const idList = [schoolId];
    for (let id of idList) {
      if (!id) {
        continue;
      }
      const isValidObjectId = mongoose.Types.ObjectId.isValid(id);
      const isStringObjectId = typeof id === "string" && id.length === 24;

      if (!isValidObjectId && !isStringObjectId) {
        console.error("Invalid ID provided!");
        return next(new HttpError("Invalid ID", 400));
      }
    }

    const teacher = await Teacher.find({ school: schoolId }).select(
      "firstName lastName classes subjects"
    );

    if (!teacher) {
      console.error("Could not find the teacher with the given school id!");
      return next(new HttpError("Could not find the teachers!", 404));
    }

    //send the teacher as the response
    res
      .status(200)
      .json({ message: "Successfully sent the teachers", teacher });
  } catch (error) {
    console.error(error);
    return next(new HttpError("Internal Server Error", 500));
  }
};

module.exports = teacher;
