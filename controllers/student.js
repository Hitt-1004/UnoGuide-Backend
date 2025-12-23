const { Student, validateLogin } = require("../models/student");
const jwt = require("jsonwebtoken");
const argon = require("argon2");
const argon2 = require("argon2");
const { Class } = require("../models/class");
const { School } = require("../models/School");
const { Teacher } = require("../models/teacher");
const Notification = require("../models/notification");
const axios = require("axios");
const { SubProgress } = require("../models/subject_student");
const { Eq } = require("../models/eq");
const StreamChat = require("stream-chat").StreamChat;
const { connect } = require("getstream");
const {
  generateResetPasswordToken,
  verifyResetPasswordToken,
} = require("../utils/forgetPassHandler");
const { sendResetPasswordByEmail } = require("../utils/mail");
const { Subject } = require("../models/subject");
const HttpError = require("../models/httpError");
const mongoose = require("mongoose");
const { uploadS3, deleteS3 } = require("./aws");
const { generateAuthToken } = require("../config/generateToken");
const { generateOTP } = require("../utils/OTPservice");
const { sendLoginOTPByEmail } = require("../utils/sendOTP");
const OTPModel = require("../models/loginOTP");
const student = {};

student.Login = async (req, res, next) => {
  try {
    const { error } = validateLogin(req.body);
    if (error) {
      return res.status(400).send({ message: error.details[0].message });
    }

    // let start = process.hrtime();

    const student = await Student.findOne({ email: req.body.email }); //Heavy Calculation or API Hit

    // let stop = process.hrtime(start);

    // console.log(
    //   `Time Taken to execute: ${(stop[0] * 1e9 + stop[1]) / 1e9} seconds`
    // );

    if (!student) {
      return res.status(401).send({ message: "Invalid credentials" });
    }
    const success = await argon.verify(
      student.password,
      req.body.password.toString()
    );

    //console.log(student);
    if (success) {
      // check if 2FA is on or off
      if (student.is2FA === false) {
        //2FA is off
        const token = generateAuthToken(student._id);
        return res.status(200).send({
          token: "Bearer " + token,
          message: "Logged In Successfully",
        });
      }

      // 2FA is on
      const OTP = generateOTP();
      const result = await sendLoginOTPByEmail(student.email, OTP);
      if (result !== 1) {
        return res
          .status(401)
          .send({ message: "Error while sending login OTP" });
      }

      try {
        await OTPModel({
          id: student._id,
          otp: OTP,
          email: student.email,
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
    } else {
      return res.status(401).send({ message: "Invalid credentials" });
    }
  } catch (e) {
    console.log(e);
    res.status(500).send({ message: "Internal server error" });
  }
};

student.verifyLoginOTP = async (req, res, next) => {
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
    const student = await Student.findOne({
      email: req.body.email,
    });
    const token = generateAuthToken(student._id);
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
student.ChangePassword = async (req, res) => {
  try {
    // console.log(req.body.password);
    const { password } = req.body;
    if (!password) {
      return res.status(400).send("All the fields are required");
    }

    const hashedPassword = await argon.hash(password);

    const student = await Student.findOneAndUpdate(
      // add email field to filter object
      { email: req.user.email },
      // { admNo: req.user.admNo },
      { $set: { password: hashedPassword } },
      { returnNewDocument: true }
    );

    return res.status(200).send({
      student,
      message: "Password Changed Successfully",
    });
  } catch (err) {
    console.log(err);
    res.status(500).send({ message: "Internal Server Error" });
  }
};

// forget password
student.forgotPassword = async (req, res) => {
  try {
    const { email } = req.body;
    if (!email) {
      return res.status(400).json({ message: "Invalid Credentials!" });
    }

    const user = await Student.findOne({ email: email });
    // console.log(admin);
    if (!user) {
      return res.status(401).send({ message: "Invalid Email" });
    }
    let token;
    try {
      token = await generateResetPasswordToken(user._id);
    } catch (err) {
      return res.status(500).json({ message: "Internal Server Error!" });
    }
    const link = `${process.env.FRONTEND_URL}student/reset-password/${token}`;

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
student.ResetPassword = async (req, res) => {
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
        const user = await Student.findByIdAndUpdate(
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

student.getAll = async (req, res, next) => {
  try {
    const popu = [
      {
        path: "class",
        select: "-students -subjects",
      },
      "subjects",
      { path: "parents", select: "-password -notifications" },
      { path: "notifications" },
    ];
    const student = await Student.findOne({ _id: req.user._id }).populate(popu);

    //finding the school of the student
    const schoolId = student.class.school;
    const schoolLogo = await School.findById(schoolId).select("image -_id");

    let data;
    if (student) {
      student.password = undefined;
      const school = await School.findById(
        { _id: student.class.school },
        { schoolName: 1, _id: 0 }
      );
      data = { ...student._doc, schoolLogo: schoolLogo.image };
      const subjects = await Promise.all(
        await data.subjects.map(async (sub) => {
          return await sub.populate({
            path: "subject",
            populate: { path: "subSubjects" },
          });
        })
      );
      data.subjects = subjects;

      res.status(200).send(data);
    }
  } catch (error) {
    console.log(error.message);
    res.status(500).send({ message: "Internal server error" });
  }
};

student.getClass = async (req, res, next) => {
  try {
    const classOfStudent = await Class.findById(req.user.class);
    res.status(200).send(classOfStudent.div);
  } catch (e) {
    res.status(500).send({ message: "Internal server error" });
  }
};

student.viewDocuments = async (req, res, next) => {
  try {
    const documents = req.user.documents;
    res.status(200).send(documents);
  } catch (e) {
    res.status(500).send({ message: "Internal server error" });
  }
};

student.viewSubject = async (req, res, next) => {
  try {
    const id = req.params.id;
    let subProgress = await SubProgress.findById(id);
    if (!subProgress) {
      return res.status(404).send({ message: "Subject not found" });
    }
    subProgress = await SubProgress.findById(id).populate("subject");

    res.status(200).send(subProgress);
  } catch (e) {
    res.status(500).send({ message: "Internal server error" });
  }
};

student.activityStatus = async (req, res, next) => {
  try {
    const admNo = req.params.admNo;
    const classId = req.params.classId;

    // find student
    const student = await Student.findOne({
      //works well with given filter object (add email field to filter object is optional)
      $and: [{ admNo: admNo, class: classId }],
    });
    if (!student) {
      throw new Error("Student not found");
    }
    let activity = [];

    await Promise.all(
      student.subjects.map(async (subject) => {
        // calculate the percentage for each subject activity status
        //   find subprogress of activity
        let progress = await SubProgress.findById(subject);
        if (!progress) {
          throw new Error("Subject not found");
        }
        //   find length of activity completed
        let completed = progress.activityStatus.length;

        //  find subject
        let sub = await Subject.findById(progress.subject);
        if (!sub) {
          throw new Error("Subject not found");
        }
        //   find length of activity
        let total = sub.activity.length;

        if (total > 0) {
          //   calculate percentage
          let percentCompleted = ((completed * 100) / total)
            .toFixed(2)
            .toString();
          activity.push({ name: sub.name, percentage: percentCompleted });
        } else {
          activity.push({
            name: sub.name,
            percentage: "No Activity Assigned!",
          });
        }
      })
    );

    // sort results by subject name
    activity.sort((a, b) => a.name.localeCompare(b.name));

    if (!res.headersSent) {
      return res.status(200).json(activity);
    }
  } catch (e) {
    // console.error(e);
    return res
      .status(500)
      .send({ message: e.message || "Internal server error" });
  }
};

student.recClassStatus = async (req, res, next) => {
  try {
    const id = req.params.id;
    let subjectDetails = await SubProgress.findById(id);

    if (!subjectDetails) {
      return res.status(404).send({ message: "Subject not found" });
    }

    if (subjectDetails.recClassStatus.length === 0) {
      res.status(200).send({ message: "No activities found" });
      return;
    }
    var count = 0;
    subjectDetails.recClassStatus.forEach((element) => {
      if (element === "1") {
        count++;
      }
    });

    const percentCompleted = (
      (count * 100) /
      subjectDetails.recClassStatus.length
    )
      .toFixed(2)
      .toString();

    res.status(200).send(percentCompleted);
  } catch (e) {
    res.status(500).send({ message: "Internal server error" });
  }
};

// student.animatedVideoStatus = async (req, res, next) => {
//   try {
//     const id = req.params.id;
//     console.log(id)
//     let subjectDetails = await SubProgress.findById(id);
//     console.log(subjectDetails)

//     if (!subjectDetails) {
//       return res.status(404).send({ message: "Subject not found" });
//     }

//     if (subjectDetails.animatedVideoStatus.length === 0) {
//       res.status(200).send({ message: "No activities found" });
//       return;
//     }
//     var count = 0;
//     subjectDetails.animatedVideoStatus.forEach((element) => {
//       if (element === "1") {
//         count++;
//       }
//     });

//     const percentCompleted = (
//       (count * 100) /
//       subjectDetails.animatedVideoStatus.length
//     )
//       .toFixed(2)
//       .toString();

//     res.status(200).send(percentCompleted);
//   } catch (e) {
//     res.status(500).send({ message: "Internal server error" });
//   }
// };

student.animatedVideoStatus = async (req, res, next) => {
  try {
    const student_id = req.params.id;
    const subject_id = req.params.subjectId; //subject id
    let subjectDetails = await SubProgress.findOne({
      //working fine for now
      $and: [{ student: student_id, subject: subject_id }],
    });
    // console.log(subjectDetails);

    if (!subjectDetails) {
      return res.status(404).send({ message: "Subject not found" });
    }

    // const subject = await Subject.findById(subject_id);
    // // console.log(subject);

    // if (!subject) {
    //   return res.status(404).send({ message: "Subject not found" });
    // }

    // const completed = subjectDetails.animatedVideoStatus.length
    // console.log("completed", completed);
    // console.log("  subject.animatedVideo.length",   subject.animatedVideo.length)
    // const percentCompleted = (
    //   (completed * 100) /
    //   subject.animatedVideo.length
    // )
    //   .toFixed(2)
    //   .toString();
    //   console.log(percentCompleted);
    return res.status(200).send(subjectDetails); //modify for percentage calculation

    // if (subjectDetails.animatedVideoStatus.length === 0) {
    //   res.status(200).send({ message: "No activities found" });
    //   return;
    // }
    // else {
    // var count = subjectDetails.animatedVideoStatus.length;
    // console.log("count: " + count);
    // const percentCompleted = (
    //   (count * 100) /
    //   subjectDetails.animatedVideoStatus.length
    // )
    //   .toFixed(2)
    //   .toString();

    // res.status(200).send(percentCompleted);
    // }
  } catch (e) {
    console.log(e);
    res.status(500).send({ message: "Internal server error" });
  }
};

student.assignmentsStatus = async (req, res, next) => {
  try {
    const id = req.params.id;
    let subjectDetails = await SubProgress.findById(id);

    if (!subjectDetails) {
      return res.status(404).send({ message: "Subject not found" });
    }

    if (subjectDetails.assignmentsStatus.length === 0) {
      res.status(200).send({ message: "No activities found" });
      return;
    }
    var count = 0;
    subjectDetails.assignmentsStatus.forEach((element) => {
      if (element === "1") {
        count++;
      }
    });

    const percentCompleted = (
      (count * 100) /
      subjectDetails.assignmentsStatus.length
    )
      .toFixed(2)
      .toString();

    res.status(200).send(percentCompleted);
  } catch (e) {
    res.status(500).send({ message: "Internal server error" });
  }
};

student.updateActivityStatus = async (req, res, next) => {
  try {
    const { id, sub } = req.params;
    const topic = req.body.name; //unique activity name

    let subject = await SubProgress.findOneAndUpdate(
      { $and: [{ student: id, subject: sub }] },
      { $push: { activityStatus: topic } },
      { new: true }
    );

    if (!subject) {
      return res.status(404).send({ message: "Subject not found" });
    }

    return res.sendStatus(200);
  } catch (e) {
    res.status(500).send({ message: e.message });
  }
};

student.updateRecClassStatus = async (req, res, next) => {
  try {
    const { id, sub } = req.params;
    const topic = req.body.name; //chapter name

    let subject = await SubProgress.findOneAndUpdate(
      { $and: [{ student: id, subject: sub }] },
      { $push: { recClassStatus: topic } },
      { new: true }
    );
    console.log(subject);

    if (!subject) {
      return res.status(404).send({ message: "Subject not found" });
    }

    // if (topic >= subject.recClassStatus.length) {
    //   res.status(404).send({ message: "Some error occurred" });
    //   return;
    // }

    // subject.recClassStatus[topic] =
    //   subject.recClassStatus[topic] === "1" ? "0" : "1";
    // subject.save();

    return res.sendStatus(200);
  } catch (e) {
    res.status(500).send({ message: "Internal server error" });
  }
};

student.updateAnimatedVideoStatus = async (req, res, next) => {
  try {
    const { id, sub } = req.params; // id --addmission nunmber
    const topic = req.body.name; //chapter name

    let subject = await SubProgress.findOneAndUpdate(
      { $and: [{ student: id, subject: sub }] },
      { $push: { animatedVideoStatus: topic } },
      { new: true }
    );
    console.log(subject);
    if (!subject) {
      return res.status(404).send({ message: "Subject not found" });
    }

    // if (topic >= subject.animatedVideoStatus.length) {
    //   res.status(404).send({ message: "Some error occurred" });
    //   return;
    // }

    // subject.animatedVideoStatus[topic] =
    //   subject.animatedVideoStatus[topic] === "1" ? "0" : "1";
    // subject.save();

    return res.sendStatus(200);
  } catch (e) {
    res.status(500).send({ message: "Internal server error" });
  }
};

student.updateAssignmentsStatus = async (req, res, next) => {
  try {
    const { id, sub } = req.params; // id --addmission nunmber
    const topic = req.body.name; //unique assignment name

    let subject = await SubProgress.findOneAndUpdate(
      { $and: [{ student: id, subject: sub }] },
      { $push: { assignmentsStatus: topic } },
      { new: true }
    );
    console.log(subject);
    if (!subject) {
      return res.status(404).send({ message: "Subject not found" });
    }

    // if (topic >= subject.assignmentsStatus.length) {
    //   res.status(404).send({ message: "Some error occurred" });
    //   return;
    // }

    // subject.assignmentsStatus[topic] =
    //   subject.assignmentsStatus[topic] === "1" ? "0" : "1";
    // subject.save();

    return res.sendStatus(200);
  } catch (e) {
    res.status(500).send({ message: "Internal server error" });
  }
};
student.updateNotesStatus = async (req, res, next) => {
  try {
    const { id, sub } = req.params; // id --addmission nunmber
    const topic = req.body.name; //unique assignment name

    let subject = await SubProgress.findOneAndUpdate(
      { $and: [{ student: id, subject: sub }] },
      { $push: { notesStatus: topic } },
      { new: true }
    );
    console.log(subject);
    if (!subject) {
      return res.status(404).send({ message: "Subject not found" });
    }

    // if (topic >= subject.assignmentsStatus.length) {
    //   res.status(404).send({ message: "Some error occurred" });
    //   return;
    // }

    // subject.assignmentsStatus[topic] =
    //   subject.assignmentsStatus[topic] === "1" ? "0" : "1";
    // subject.save();

    return res.sendStatus(200);
  } catch (e) {
    res.status(500).send({ message: "Internal server error" });
  }
};
student.updateQAStatus = async (req, res, next) => {
  try {
    const { id, sub } = req.params; // id --addmission nunmber
    const topic = req.body.name; //unique assignment name

    let subject = await SubProgress.findOneAndUpdate(
      { $and: [{ student: id, subject: sub }] },
      { $push: { qaStatus: topic } },
      { new: true }
    );
    console.log(subject);
    if (!subject) {
      return res.status(404).send({ message: "Subject not found" });
    }

    // if (topic >= subject.assignmentsStatus.length) {
    //   res.status(404).send({ message: "Some error occurred" });
    //   return;
    // }

    // subject.assignmentsStatus[topic] =
    //   subject.assignmentsStatus[topic] === "1" ? "0" : "1";
    // subject.save();

    return res.sendStatus(200);
  } catch (e) {
    res.status(500).send({ message: "Internal server error" });
  }
};
student.updateGameStatus = async (req, res, next) => {
  try {
    const { id, sub } = req.params; // id --addmission nunmber
    const topic = req.body.name; //unique assignment name

    let subject = await SubProgress.findOneAndUpdate(
      { $and: [{ student: id, subject: sub }] },
      { $push: { gameStatus: topic } },
      { new: true }
    );
    console.log(subject);
    if (!subject) {
      return res.status(404).send({ message: "Subject not found" });
    }

    // if (topic >= subject.assignmentsStatus.length) {
    //   res.status(404).send({ message: "Some error occurred" });
    //   return;
    // }

    // subject.assignmentsStatus[topic] =
    //   subject.assignmentsStatus[topic] === "1" ? "0" : "1";
    // subject.save();

    return res.sendStatus(200);
  } catch (e) {
    res.status(500).send({ message: "Internal server error" });
  }
};

student.viewNotifications = async (req, res, next) => {
  try {
    res.send("Notifications");
  } catch (e) {
    res.status(500).send({ message: "Internal server error" });
  }
};

student.viewEq = async (req, res, next) => {
  try {
    // console.log(req.user.class)
    const class_id = req.user.class;
    console.log(class_id);
    const cls = await Class.findOne({ _id: class_id });
    console.log(cls);
    const grade = 9;

    if (grade > 6 && grade <= 8) {
      category = "Middle";
    } else if (grade > 8 && grade <= 10) {
      category = "Lower Secondary";
    } else if (grade > 10) {
      category = "Higher Secondary";
    }

    const eq = await Eq.find({ category: category });
    res.status(200).send(eq);
  } catch (e) {
    res.status(500).send({ message: "Internal server error" });
    console.error(e.message);
  }
};

student.sendNotificationToClass = async (req, res, next) => {
  try {
    //extracting from the req body
    const { schoolId, classId, senderId, title, meetingId, meetingName } =
      req.body;

    //check if the school exists
    const school = await School.findOne({ _id: schoolId }).select(
      "_id schoolName"
    );
    if (!school) {
      return res.status(404).json({ message: "School not found!" });
    }

    //find the class
    const existingClass = await Class.findOne({
      _id: classId,
      school: schoolId,
    }).select("students teachers");

    if (!existingClass) {
      return res
        .status(404)
        .json({ message: "Class not found for the given school!" });
    }

    //if we have a valid class send notification to all the students
    const receiverIds = existingClass.students;
    console.log(receiverIds);

    let sender = {};
    if (senderId.toString() !== schoolId.toString()) {
      const teacher = await Teacher.findById(senderId).select("firstName");
      if (!teacher) {
        return next(new HttpError("Teacher not found!"));
      }
      if (
        existingClass.teachers.some(
          (tid) => tid.toString() === senderId.toString()
        )
      ) {
        sender.name = teacher.firstName;
        sender.id = teacher._id;
      } else {
        return next(new HttpError("Teacher not authorised!", 401));
      }
    } else {
      sender.name = school.schoolName;
      sender.id = schoolId;
    }

    //create a new notification
    const notification = new Notification({
      sender: sender.name,
      receiver_id: receiverIds,
      title: `${sender.name} has created a new meeeting: ${title}`,
      // text: `Meeting Name : ${meetingName}, Meeting id : ${meetingId}`,
      meetingId: meetingId,
      meetingName: meetingName,
      active: true,
      type: ["meeting"],
    });

    //save the newly created notification
    await notification.save();

    //start session
    const session = await mongoose.startSession();
    //start the transaction
    session.startTransaction();

    //send the notification to all the receivers
    for (const receiver of receiverIds) {
      const student = await Student.findOne({
        _id: receiver,
        class: classId,
      }).select("notifications");

      student.notifications.push(notification._id);
      await student.save(session);
    }

    return res.status(200).json({
      message:
        "Successfully sent notification to all the students of the class!",
    });
  } catch (error) {
    console.log(error);
    return next(new HttpError("Internal Server Error!", 500));
  }
};

student.addDocuments = async (req, res, next) => {
  try {
    // console.log(req.body.documentKey);
    const fileResponse = await uploadS3(
      req.file,
      req.body.documentKey,
      req.body.contentType
    );
    // console.log(fileResponse);
    if (fileResponse != false) {
      const updatedStudent = await Student.findOneAndUpdate(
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
      if (updatedStudent) {
        return res.status(200).send(updatedStudent);
      }
    } else {
      return res.status(409).send("File Already Exists");
    }
  } catch (error) {
    console.error(error);
    return next(new HttpError("Internal Server Error!", 500));
  }
};

student.deleteDocument = async (req, res, next) => {
  try {
    // console.log(req.query.key);

    const updatedStudent = await Student.updateOne(
      { email: req.user.email },
      { $pull: { documents: { Key: req.query.key } } }
    );

    // console.log(updatedTeacher);
    const fileResponse = await deleteS3(req.query.key);
    // console.log("document deleted: ", fileResponse);
    return res.status(202).json({ message: `Document deleted successfully!` });
  } catch (error) {
    console.error(error);
    return next(new HttpError(error.message || "internal server error", 500));
  }
};

student.viewDocuments = async (req, res, next) => {
  try {
    const documents = req.user.documents;
    return res.status(200).send({
      StudentDocuments: documents,
    });
  } catch (error) {
    console.error(error);
    return next(new HttpError(error.message || "internal server error", 500));
  }
};

//controller to send the student's data of a class
student.getStudentsOfClass = async (req, res, next) => {
  try {
    // Destructuring classId and schoolId from the request body
    const { classId, schoolId } = req.params;

    // Check if we are getting the data from the body
    if (!schoolId || !classId) {
      return next(new HttpError("Could not find the id(s) being sent!", 400));
    }

    const idList = [schoolId, classId];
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

    // Find the class of the given school
    const existingClass = await Class.findOne({
      _id: classId,
      school: schoolId,
    })
      .select("students")
      .populate({
        path: "students",
        select: "lastName firstName admNo image dob",
      });

    if (!existingClass) {
      console.error(
        "Could not find the class with the given class and school ids!"
      );
      return next(new HttpError("Could not find the class!", 404));
    }

    //send the response
    res.status(200).json({ students: existingClass.students });
  } catch (error) {
    console.error(error);
    return next(new HttpError("Internal server Error", 500));
  }
};

module.exports = student;
