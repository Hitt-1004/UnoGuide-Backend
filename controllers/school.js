var school = {};
// const express = require('express');
// const app = express();

const mongoose = require("mongoose");
const zlib = require("zlib");
const jwt = require("jsonwebtoken");
const { School, validate, validateLogin } = require("../models/School");
const argon2 = require("argon2");
const student = require("../models/student");
const { Eq } = require("../models/eq");
const axios = require("axios");
const e = require("express");
const { Parent } = require("../models/parent");
const { Student } = require("../models/student");
const { Teacher } = require("../models/teacher");
const Notification = require("../models/notification");
const { uploadS3, getFileStream, deleteS3 } = require("./aws");
const StreamChat = require("stream-chat").StreamChat;
const { connect } = require("getstream");
const { Subject } = require("../models/subject");
const { Class } = require("../models/class");
const HttpError = require("../models/httpError");
const { SubProgress } = require("../models/subject_student");
const {
  verifyResetPasswordToken,
  generateResetPasswordToken,
} = require("../utils/forgetPassHandler");
const { sendResetPasswordByEmail } = require("../utils/mail");
const { deleteS3File } = require("../utils/helper");
const { generateAuthToken } = require("../config/generateToken");
const { generateOTP } = require("../utils/OTPservice");
const { sendLoginOTPByEmail } = require("../utils/sendOTP");
const OTPModel = require("../models/loginOTP");

school.Login = async (req, res, next) => {
  try {
    // console.log(req.body);
    const { error } = validateLogin(req.body);
    if (error)
      return res.status(400).send({ message: error.details[0].message });

    const school = await School.findOne({
      email: req.body.email,
    });
    if (!school)
      return res.status(401).send({ message: "Invalid Email  or Password" });
    // console.log(school);
    if (await argon2.verify(school.password, req.body.password)) {
      // check if 2FA is on or off
      if (school.is2FA === false) {
        //2FA is off
        const token = generateAuthToken(school._id);
        return res.status(200).send({
          token: "Bearer " + token,
          message: "Logged In Successfully",
        });
      }

      // 2FA is on
      const OTP = generateOTP();
      const result = await sendLoginOTPByEmail(school.email, OTP);
      if (result !== 1) {
        return res
          .status(401)
          .send({ message: "Error while sending login OTP" });
      }

      try {
        await OTPModel({
          id: school._id,
          otp: OTP,
          email: school.email,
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
      return res.status(401).send({ message: "Invalid credentials" }); // password did not match
    }
  } catch (error) {
    console.log(error);
    return res.status(500).send({ message: "Internal Server Error" });
  }
};

school.verifyLoginOTP = async (req, res, next) => {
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
    const school = await School.findOne({
      email: req.body.email,
    });
    const token = generateAuthToken(school._id);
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
school.ChangePassword = async (req, res) => {
  try {
    console.log("req.user");
    console.log(req.user);
    // console.log(req.body.password);
    const { password } = req.body;
    if (!password) {
      return res.status(400).send("All the fields are required");
    }

    const hashedPassword = await argon2.hash(password);

    const school = await School.findOneAndUpdate(
      { email: req.user.email },
      { $set: { password: hashedPassword } },
      { returnNewDocument: true }
    );

    return res.status(200).send({
      school,
      message: "Password Changed Successfully",
    });
  } catch (err) {
    console.log(err);
    res.status(500).send({ message: "Internal Server Error" });
  }
};

// forget password
school.forgotPassword = async (req, res) => {
  try {
    const { email } = req.body;
    if (!email) {
      return res.status(400).json({ message: "Invalid Credentials!" });
    }

    const user = await School.findOne({ email: email });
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
    const link = `${process.env.FRONTEND_URL}school/reset-password/${token}`;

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
school.ResetPassword = async (req, res) => {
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
        const user = await School.findByIdAndUpdate(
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

school.getAll = async (req, res, next) => {
  try {
    // console.log(req.user);
    var data = await req.user.populate("teachers");
    data = await data.populate("students");
    data = await data.populate("classes");

    var data = await Student.populate(req.user, {
      path: "classes.students",
      // select: "firstName lastName admNo subjects parents bloodGroup",
    });

    // console.log("after populating classes.students", data);

    data = await Subject.populate(data, {
      path: "classes.students.subjects",
    });
    data = await Subject.populate(data, {
      path: "classes.subjects",
    });
    data = await Subject.populate(data, {
      path: "classes.students.subjects.subject",
    });
    data = await Parent.populate(data, {
      path: "classes.students.parents",
    });
    data = await Subject.populate(data, {
      path: "teachers.subjects",
    });
    data = await Class.populate(data, {
      path: "teachers.classes",
    });
    data = await Class.populate(data, {
      path: "teachers.classTeacher",
    });

    data.classes = data.classes.sort((a, b) => {
      if (a.grade === b.grade) {
        if (a.div === b.div && a.stream) {
          return a.stream.localeCompare(b.stream);
        }
        return a.div.localeCompare(b.div);
      }
      return a.grade - b.grade;
    });

    data.password = undefined;

    // Compress data using gzip
    const compressedData = zlib.gzipSync(JSON.stringify(data));
    // Encode compressed data as Base64
    const encodedData = compressedData.toString("base64");

    res.status(200).send(encodedData);
  } catch (error) {
    console.error(error.message);
    res.status(500).send({ message: "Internal Server Error" });
  }
};

school.createEqCategory = async (req, res, next) => {
  try {
    const eq = {
      category: req.body.category,
      stress: [],
      motivation: [],
      empathy: [],
      selfAwareness: [],
      hope: [],
      compassion: [],
    };
    const EQ = await new Eq(eq).save();
    if (EQ) res.status(201).send({ message: "Eq created successfully" });
  } catch (error) {
    console.error(error.message);
    res.status(500).send({ message: "Internal Server Error" });
  }
};
school.stress = async (req, res, next) => {
  try {
    const img = await uploadS3(
      req.file,
      req.body.documentKey,
      req.body.contentType
    );
    console.log(req.body.category);
    const updatedStress = await Eq.findOneAndUpdate(
      { category: req.body.category },
      { $push: { stress: { img } } }
    );

    if (updatedStress) {
      res.status(200).send(img);
    } else {
      res.status(404).send({ message: "Category not found" });
    }
  } catch (error) {
    console.error(error);
    res.status(500).send({ message: "Internal server error" });
  }
};

school.motivation = async (req, res, next) => {
  try {
    const img = await uploadS3(
      req.file,
      req.body.documentKey,
      req.body.contentType
    );
    const updatedMotivation = await Eq.findOneAndUpdate(
      { category: req.body.category },
      { $push: { motivation: { img } } }
    );

    if (updatedMotivation) {
      res.status(200).send(updatedMotivation);
    } else {
      res.status(404).send({ message: "Category not found" });
    }
  } catch (error) {
    console.error(error);
    res.status(500).send({ message: "Internal server error" });
  }
};

school.empathy = async (req, res, next) => {
  try {
    const img = await uploadS3(
      req.file,
      req.body.documentKey,
      req.body.contentType
    );

    const updatedEmpathy = await Eq.findOneAndUpdate(
      { category: req.body.category },
      { $push: { empathy: { img } } }
    );

    if (updatedEmpathy) {
      res.status(200).send(updatedEmpathy);
    } else {
      res.status(404).send({ message: "Category not found" });
    }
  } catch (error) {
    console.error(error);
    res.status(500).send({ message: "Internal server error" });
  }
};

school.selfAwareness = async (req, res, next) => {
  try {
    const img = await uploadS3(
      req.file,
      req.body.documentKey,
      req.body.contentType
    );
    const updatedSelfAwareness = await Eq.findOneAndUpdate(
      { category: req.body.category },
      { $push: { selfAwareness: img } }
    );

    if (updatedSelfAwareness) {
      res.status(200).send(updatedSelfAwareness);
    } else {
      res.status(404).send({ message: "Category not found" });
    }
  } catch (error) {
    console.error(error);
    res.status(500).send({ message: "Internal server error" });
  }
};

school.hope = async (req, res, next) => {
  try {
    const img = await uploadS3(
      req.file,
      req.body.documentKey,
      req.body.contentType
    );
    const updatedHope = await Eq.findOneAndUpdate(
      { category: req.body.category },
      { $push: { hope: { img } } }
    );

    if (updatedHope) {
      res.status(200).send(updatedHope);
    } else {
      res.status(404).send({ message: "Category not found" });
    }
  } catch (error) {
    console.error(error);
    res.status(500).send({ message: "Internal server error" });
  }
};

school.compassion = async (req, res, next) => {
  try {
    const img = await uploadS3(
      req.file,
      req.body.documentKey,
      req.body.contentType
    );

    const updatedCompassion = await Eq.findOneAndUpdate(
      { category: req.body.category },
      {
        $push: {
          compassion: {
            img,
          },
        },
      }
    );

    if (updatedCompassion) {
      res.status(200).send(updatedCompassion);
    } else {
      res.status(404).send({ message: "Category not found" });
    }
  } catch (error) {
    console.error(error);
    res.status(500).send({ message: "Internal server error" });
  }
};

school.viewEq = async (req, res, next) => {
  try {
    const eq = await Eq.find({ category: req.query.category });
    res.status(200).send(eq);
  } catch (e) {
    res.status(500).send({ message: "Internal server error" });
  }
};

school.getFile = async (req, res, next) => {
  try {
    const fileResponse = getFileStream(req.query.fileKey);
    res.send(fileResponse);
  } catch (e) {
    res.status(500).send({ message: "Internal server error" });
  }
};

school.notifInfo = async (req, res, next) => {
  try {
    const school = await School.findById(req.user.id);
    if (!school) {
      return res.status(401).send({ message: "No such school found 😒" });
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
    };

    var popu = [
      { path: "teachers", select: "firstName lastName _id" },
      {
        path: "students",
        select: "firstName lastName _id",
        populate: { path: "parents", select: "firstName lastName _id" },
      },
    ];

    let details = await school.populate(popu);

    details.students.forEach(async (student) => {
      info.studentInfo.id.push(student._id);
      info.studentInfo.name.push(student.firstName + " " + student.lastName);
      student.parents.forEach((parent) => {
        if (!info.parentInfo.id.includes(parent._id)) {
          info.parentInfo.id.push(parent._id);
          info.parentInfo.name.push(parent.firstName + " " + parent.lastName);
        }
      });
    });

    details.teachers.forEach(async (teacher) => {
      info.teacherInfo.name.push(teacher.firstName + " " + teacher.lastName);
      info.teacherInfo.id.push(teacher._id);
    });

    res.status(200).send(info);
  } catch (e) {
    res.status(500).send({ message: "Internal server error" });
  }
};

school.notification = async (req, res, next) => {
  try {
    const sender = await req.user;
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
      const recievers1 = await Promise.all(
        students.map(async (e) => {
          const student = await Student.findById(e).select("-password");
          if (!student) {
            return res
              .status(404)
              .send({ message: `Student with id ${e} does not exist` });
          }
          return student;
        })
      );
      recievers = [...recievers1];
    }
    // console.log(recievers1);
    if (parents) {
      const recievers2 = await Promise.all(
        parents.map(async (e) => {
          const parent = await Parent.findById(e).select("-password");
          if (!parent) {
            return res
              .status(404)
              .send({ message: `Parent with id ${e} does not exist` });
          }
          return parent;
        })
      );
      recievers = [...recievers, ...recievers2];
    }

    // console.log(recievers2);
    if (teachers) {
      const recievers3 = await Promise.all(
        teachers.map(async (e) => {
          const teacher = await Teacher.findById(e).select("-password");
          if (!teacher) {
            return res
              .status(404)
              .send({ message: `Teacher with id ${e} does not exist` });
          }
          return teacher;
        })
      );
      recievers = [...recievers, ...recievers3];
    }
    // console.log(recievers3);

    for (i = 0; i < recievers.length; i++) {
      const notification = new Notification();
      notification.receiver =
        recievers[i].firstName + " " + recievers[i].lastName;
      notification.sender = sender.schoolName;
      notification.receiver_id = recievers[i]._id;
      notification.sender_id = sender._id;
      notification.title = `${notification.from} has created a new meeting`;
      // notification.text = `Meeting Name : ${req.body.meetingName}, Meeting id : ${req.body.meetingId}`;
      (notification.meetingId = req.body.meetingId),
        (notification.meetingName = req.body.meetingName),
        (notification.active = true);
      notification.type = ["meeting"];
      recievers[i].notifications.push(notification);
      await recievers[i].save();
    }

    res.status(200).send(recievers);
  } catch (e) {
    res.status(500).send({ message: "Internal server error" });
  }
};

//to update the class teacher of a class
school.updateClassTeacher = async (req, res, next) => {
  //extracting data from the request body
  const { schoolId, classId, teacherId } = req.body;

  try {
    const school = await School.findById(schoolId).select("_id");
    //if school doesn't exists
    if (!school) {
      console.log("School with id:", schoolId, "was not found!");
      return next(new HttpError("School not found", 404));
    }

    //find class with given id and school id
    const existingClass = await Class.findOne({
      _id: classId,
      school: schoolId,
    });
    //if class is not present
    if (!existingClass) {
      console.log(
        "Class with id:",
        classId,
        "for school with id:",
        schoolId,
        "was not found!"
      );
      return next(new HttpError("Class not found", 404));
    }

    //find the teacher with given teacher id and school id
    const teacher = await Teacher.findOne({
      _id: teacherId,
      school: schoolId,
    }).select("_id, classTeacher, classes");

    //if teacher is not present
    if (!teacher) {
      console.log(
        "Teacher with id:",
        teacherId,
        "in school with id:",
        schoolId,
        "was not found!"
      );
      return next(new HttpError("Teacher not found!", 404));
    }

    //updating class teacher of class and saving the class data
    existingClass.classTeacher = teacher._id;
    if (
      existingClass.teachers.find(
        (tid) => tid.toString() === teacherId.toString()
      )
    ) {
      await existingClass.save();
    } else {
      existingClass.teachers.push(teacher._id);
      await existingClass.save();
    }

    //updating the teacher with new class's class teacher and saving the teacher data
    teacher.classTeacher = existingClass._id;
    //if the teacher is not already assigned in the given class then only add the class id to the classes to avoid duplicate
    if (
      teacher.classes.find(
        (cid) => cid.toString() === existingClass._id.toString()
      )
    ) {
      await teacher.save();
    } else {
      teacher.classes.push(existingClass._id);
      await teacher.save();
    }

    return res
      .status(201)
      .json({ message: "Successfull changed the class teacher!" });
  } catch (error) {
    console.log(error);
    return next(new HttpError("Internal Server Error", 500));
  }
};

//helper function
function removeIdFromArray(arr, id) {
  const index = arr.indexOf(id);
  if (index !== -1) {
    arr.splice(index, 1);
  }
  return arr;
}

//to delete a teacher of a class
school.deleteTeacherOfClass = async (req, res, next) => {
  //extracting data from the request body
  const { schoolId, classId, teacherId } = req.body;
  //session
  const session = await mongoose.startSession();
  session.startTransaction();
  try {
    const school = await School.findById(schoolId);
    if (!school) {
      return next(new HttpError("School not found", 404));
    }

    const existingClass = await Class.findOne({
      _id: classId,
      school: schoolId,
    });
    if (!existingClass) {
      return next(new HttpError("Class not found", 404));
    }

    const teacher = await Teacher.findOne({
      _id: teacherId,
      school: schoolId,
    })
      .select("classTeacher classes subjects")
      .populate({ path: "subjects", select: "subSubjects status" });

    if (!teacher) {
      return next(new HttpError("Teacher not found!", 404));
    }

    //change the status of subjects and the teacher id
    const subjects = teacher.subjects;
    const subSubjects = subjects.map((sub) => sub.subSubjects);
    //updating the sub-subjects
    for (const id of subSubjects) {
      const subSubject = await Subject.findById(id).select("status");
      if (!subSubject) {
        console.log("SubSubject with id:" + id + "not found");
        continue;
      }
      subSubject.status = { teacherId: null, isSelected: false };
      await subSubject.save(session);
    }

    //updating the subjects
    for (const subject of subjects) {
      subject.status = { teacherId: null, isSelected: false };
      await subject.save(session);
    }

    // Remove teacher from the class
    const index = existingClass.teachers.indexOf(teacherId);
    if (index !== -1) {
      existingClass.teachers.splice(index, 1);
    }
    if (
      existingClass.classTeacher &&
      existingClass.classTeacher.toString() === teacherId.toString()
    ) {
      existingClass.classTeacher = undefined;
    }
    await existingClass.save(session);

    // Remove class from teacher's list of classes
    teacher.classes = removeIdFromArray(teacher.classes, existingClass._id);

    // Remove class teacher flag
    if (
      teacher.classTeacher &&
      teacher.classTeacher.toString() === classId.toString()
    ) {
      teacher.classTeacher = undefined;
    }

    //remove the subjects that the teacher thought in the class
    const classSubjects = existingClass.subjects;
    teacher.subjects = teacher.subjects.filter(
      (subject) => !classSubjects.includes(subject)
    );

    //saving the teacher
    await teacher.save(session);

    return res
      .status(201)
      .json({ message: "Successfully deleted the teacher!" });
  } catch (error) {
    console.log(error);
    return next(new HttpError("Internal Server Error", 500));
  }
};

//to add a teacher to the class
school.addTeacherToClass = async (req, res, next) => {
  //extracting data from the request body
  const { schoolId, classId, teacherId } = req.body;

  try {
    const school = await School.findById(schoolId);
    //if school doesn't exists
    if (!school) {
      console.log("School with id:", schoolId, "was not found!");
      return next(new HttpError("School not found", 404));
    }

    //check if the teacher is present in the school
    if (!school.teachers.includes(teacherId)) {
      return next(
        new HttpError("The teacher is not present in the school.", 404)
      );
    }

    //find class with given id and school id
    const existingClass = await Class.findOne({
      _id: classId,
      school: schoolId,
    });
    //if class is not present
    if (!existingClass) {
      console.log(
        "Class with id:",
        classId,
        "for school with id:",
        schoolId,
        "was not found!"
      );
      return next(new HttpError("Class not found", 404));
    }

    //find the teacher with given teacher id and school id
    const teacher = await Teacher.findOne({
      _id: teacherId,
      school: schoolId,
    }).select("_id, classTeacher, classes");

    //if teacher is not present
    if (!teacher) {
      console.log(
        "Teacher with id:",
        teacherId,
        "in school with id:",
        schoolId,
        "was not found!"
      );
      return next(new HttpError("Teacher not found!", 404));
    }

    const teacherIdObj = mongoose.Types.ObjectId(teacherId.toString());

    const isIDPresent = existingClass.teachers.some((id) =>
      id.equals(teacherIdObj)
    );

    if (!isIDPresent) {
      existingClass.teachers.push(teacherId);
      await existingClass.save();
    }

    //if the teacher is not already assigned in the given class then only add the class id to the classes to avoid duplicate
    const teacherExists = teacher.classes.some(
      (id) => id.toString() === teacherId.toString()
    );

    if (!teacherExists) {
      teacher.classes.push(classId);
      await teacher.save();
    } else {
      return res.status(409).json({ message: "Teacher already assigned!" });
    }

    return res.status(201).json({ message: "Successfull added the teacher!" });
  } catch (error) {
    console.log(error);
    return next(new HttpError("Internal Server Error", 500));
  }
};

//api to delete a student
school.deleteStudent = async (req, res, next) => {
  //creating a session
  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    // Extracting the school id and student id from the request body
    const { schoolId, studentId } = req.body;

    // Check if we are getting the data from the body
    if (!schoolId || !studentId) {
      return next(
        new HttpError(
          "Could not find the school id or student id being sent!",
          400
        )
      );
    }

    const idList = [schoolId, studentId];
    for (let id of idList) {
      const isValidObjectId = mongoose.Types.ObjectId.isValid(id);
      const isStringObjectId = typeof id === "string" && id.length === 24;

      if (!isValidObjectId && !isStringObjectId) {
        return next(new HttpError("Invalid ID", 400));
      }
    }

    // Find the school
    const school = await School.findById(schoolId)
      .select("students")
      .session(session);

    if (!school) {
      await session.abortTransaction();
      session.endSession();
      return next(new HttpError("School not found!", 404));
    }

    // Find the student
    const student = await Student.findById(studentId).session(session);

    if (!student) {
      await session.abortTransaction();
      session.endSession();
      return next(new HttpError("Student not found!", 404));
    }

    //if the student is not present in the school show the error, else remove the student from the school
    const studentIndex = school.students.indexOf(studentId);
    if (studentIndex === -1) {
      await session.abortTransaction();
      session.endSession();
      return next(new HttpError("Student not found in the school.", 404));
    } else {
      //remove the student from the school
      school.students.splice(studentIndex, 1);

      try {
        //save the changes
        await school.save(session);
      } catch (error) {
        await session.abortTransaction();
        session.endSession();
        console.log("Error in removing the student from the school:", error);
        return next(
          new HttpError(
            "Something went wrong while removing the student from the school",
            500
          )
        );
      }
    }

    // Deleting the subprogress of the student
    try {
      //search with email or any other query
      const deleteResult = await SubProgress.deleteMany({
        student: student.admNo,
      }).session(session);
      if (deleteResult.deletedCount === 0) {
        console.log(`No SubProgress documents found for student.`);
      } else {
        console.log(
          `${deleteResult.deletedCount} SubProgress documents deleted successfully`
        );
      }
    } catch (error) {
      await session.abortTransaction();
      session.endSession();
      console.error(
        "Error occured in deleting the subprogress of the student:",
        error
      );
      return next(
        new HttpError(
          "Something went wrong in deleting the subprogress of the student",
          500
        )
      );
    }

    // Deleting the parents
    try {
      const parentIds = student.parents.map((parentId) => parentId.toString());
      for (const parentId of parentIds) {
        const parent = await Parent.findById(parentId).select(
          "image notifications"
        );
        if (!parent) {
          console.log(`No Parent found for id: ${parentId}`);
          return next(new HttpError("Could not find the parent", 404));
        }

        //deleting the parent image
        try {
          if (parent.image) {
            await deleteS3File(parent.image.Key, next);
          }
        } catch (error) {
          console.log(error);
          return next(new HttpError(error.message, error.code));
        }

        //delete the notification
        await Notification.updateMany(
          { _id: parentId },
          { $pull: { receiver_id: parentId } }
        ).session(session);
      }

      await Parent.deleteMany({ _id: { $in: parentIds } }).session(session);
    } catch (error) {
      // await session.abortTransaction();
      // session.endSession();
      console.log("Error in deleting the parents:", error);
      return next(
        new HttpError(
          "Something went wrong while deleting the parent of the student.",
          500
        )
      );
    }

    // Removing the student from the notification's receiver ids
    try {
      await Notification.updateMany(
        { _id: { $in: student.notifications } },
        { $pull: { receiver_id: studentId } }
      ).session(session);
    } catch (error) {
      await session.abortTransaction();
      session.endSession();
      console.log("Error in deleting the notification:", error);
      return next(
        new HttpError(
          "Something went wrong while removing the student from notification",
          404
        )
      );
    }

    // Deleting the student image from the aws
    if (student && student.image) {
      try {
        const key = student.image.Key;
        await deleteS3File(key, next);
      } catch (error) {
        await session.abortTransaction();
        session.endSession();
        console.log(error);
        return next(new HttpError(error.message, error.code));
      }
    }

    // Deleting the student documents from the AWS
    const documents = student.documents;
    if (documents.length > 0)
      try {
        for (const document of documents) {
          await deleteS3File(document.Key, next);
        }
      } catch (error) {
        await session.abortTransaction();
        session.endSession();
        console.log(error);
        return next(new HttpError(error.message, error.code));
      }

    // Removing the student from the class
    try {
      const classId = student.class;
      await Class.updateOne(
        { _id: classId },
        { $pull: { students: studentId } }
      ).session(session);
    } catch (error) {
      await session.abortTransaction();
      session.endSession();
      console.log(
        "Error occured in removing the student from the class:",
        error
      );
      return next(
        new HttpError(
          "Something went wrong in removing the student from the class",
          500
        )
      );
    }

    //finally deleting the student
    try {
      await student.deleteOne({ session: session });
      console.log("Student deleted successfully!");
    } catch (error) {
      await session.abortTransaction();
      session.endSession();
      console.log("Error occured in deleting the student.", error);
      return next(
        new HttpError("Something went wrong in deleting the student.", 500)
      );
    }

    await session.commitTransaction();

    return res
      .status(204)
      .json({ message: "Successfully deleted the student!" });
  } catch (error) {
    console.log(error);
    return next(new HttpError("Internal Server Error!", 500));
  }
};

//api to delete a teacher
school.deleteTeacher = async (req, res, next) => {
  //creating a session
  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    // Extracting the school id and student id from the request body
    const { schoolId, teacherId } = req.body;

    // Check if we are getting the data from the body
    if (!schoolId || !teacherId) {
      return next(
        new HttpError(
          "Could not find the school id or teacher id being sent!",
          400
        )
      );
    }

    const idList = [schoolId, teacherId];
    for (let id of idList) {
      const isValidObjectId = mongoose.Types.ObjectId.isValid(id);
      const isStringObjectId = typeof id === "string" && id.length === 24;

      if (!isValidObjectId && !isStringObjectId) {
        return next(new HttpError("Invalid ID", 400));
      }
    }

    // Find the school
    const school = await School.findById(schoolId)
      .select("teachers")
      .session(session);

    if (!school) {
      await session.abortTransaction();
      session.endSession();
      return next(new HttpError("School not found!", 404));
    }

    // Find the teacher
    const teacher = await Teacher.findById(teacherId)
      .populate({ path: "subjects", select: "subSubjects status" })
      .session(session);

    if (!teacher) {
      await session.abortTransaction();
      session.endSession();
      return next(new HttpError("Teacher not found!", 404));
    }

    //if the teacher is not present in the school show the error, else remove the teacher from the school
    const teacherIndex = school.teachers.indexOf(teacherId);
    if (teacherIndex === -1) {
      await session.abortTransaction();
      session.endSession();
      return next(new HttpError("Student not found in the school.", 404));
    } else {
      //remove the student from the school
      school.teachers.splice(teacherIndex, 1);

      try {
        //save the changes
        await school.save(session);
      } catch (error) {
        await session.abortTransaction();
        session.endSession();
        console.log("Error in removing the teacher from the school:", error);
        return next(
          new HttpError(
            "Something went wrong while removing the teacher from the school",
            500
          )
        );
      }
    }

    /*change the status of subjects*/

    const subjects = teacher.subjects;
    const subSubjects = subjects.map((sub) => sub.subSubjects);
    //updating the sub-subjects
    const subSubjectIds = subSubjects.filter(
      (subSubject) => subSubject !== null
    );

    // Update the status of sub-subjects
    await Subject.updateMany(
      { _id: { $in: subSubjectIds } },
      { $set: { status: { teacherId: null, isSelected: false } } },
      { session }
    );

    // Update the status of subjects
    await Subject.updateMany(
      { _id: { $in: subjects } },
      { $set: { status: { teacherId: null, isSelected: false } } },
      { session }
    );

    // Removing the teacher from the notification's receiver ids
    try {
      await Notification.updateMany(
        { _id: { $in: teacher.notifications } },
        { $pull: { receiver_id: teacherId } }
      ).session(session);
    } catch (error) {
      await session.abortTransaction();
      session.endSession();
      console.log("Error in deleting the notification:", error);
      return next(
        new HttpError(
          "Something went wrong while removing the teacher from notification",
          404
        )
      );
    }

    // Deleting the student image from the aws
    if (teacher && teacher.image) {
      try {
        const key = teacher.image.Key;
        await deleteS3File(key, next);
      } catch (error) {
        await session.abortTransaction();
        session.endSession();
        console.log(error);
        return next(new HttpError(error.message, error.code));
      }
    }

    // Deleting the teacher documents from the AWS
    const documents = teacher.documents;
    if (documents.length > 0) {
      try {
        for (const document of documents) {
          await deleteS3File(document.Key, next);
        }
      } catch (error) {
        await session.abortTransaction();
        session.endSession();
        console.log(error);
        return next(new HttpError(error.message, error.code));
      }
    }

    // Removing the teacher from the class and also removing as the classteacher if assigned previously
    try {
      const classIds = teacher.classes;

      for (const classId of classIds) {
        const theClass = await Class.findById(classId).session(session);

        if (!theClass) {
          console.log(`Class with ID ${classId} not found`);
          continue;
        }

        if (
          theClass.classTeacher &&
          theClass.classTeacher.toString() === teacherId
        ) {
          theClass.classTeacher = null;
          await theClass.save({ session });
        }

        await theClass
          .updateOne({ $pull: { teachers: teacherId } })
          .session(session);
      }
    } catch (error) {
      await session.abortTransaction();
      session.endSession();
      console.log(
        "Error occurred in removing the teacher from the class:",
        error
      );
      return next(
        new HttpError(
          "Something went wrong in removing the teacher from the class",
          500
        )
      );
    }

    //finally deleting the teacher
    try {
      await teacher.deleteOne({ session: session });
      console.log("Teacher deleted successfully!");
    } catch (error) {
      await session.abortTransaction();
      session.endSession();
      console.log("Error occured in deleting the teacher.", error);
      return next(
        new HttpError("Something went wrong in deleting the teacher.", 500)
      );
    }

    await session.commitTransaction();

    return res
      .status(204)
      .json({ message: "Successfully deleted the teacher!" });
  } catch (error) {
    console.log(error);
    return next(new HttpError("Internal Server Error!", 500));
  }
};

//api to delete a parent
school.deleteParent = async (req, res, next) => {
  //creating a session
  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    // Extracting the school id and student id from the request body
    const { parentId } = req.body;

    // Check if we are getting the data from the body
    if (!parentId) {
      return next(
        new HttpError("Could not find the parent id being sent!", 400)
      );
    }

    const isValidObjectId = mongoose.Types.ObjectId.isValid(parentId);
    const isStringObjectId = typeof id === "string" && id.length === 24;

    if (!isValidObjectId && !isStringObjectId) {
      return next(new HttpError("Invalid ID", 400));
    }

    // Find the school
    const parent = await Parent.findById(parentId)
      .select("children notifications image")
      .session(session);

    if (!parent) {
      await session.abortTransaction();
      session.endSession();
      return next(new HttpError("Parent not found!", 404));
    }

    // Removing the parent from the notification's receiver ids
    try {
      await Notification.updateMany(
        { _id: { $in: parent.notifications } },
        { $pull: { receiver_id: parentId } }
      ).session(session);
    } catch (error) {
      await session.abortTransaction();
      session.endSession();
      console.log("Error in deleting the notification:", error);
      return next(
        new HttpError(
          "Something went wrong while removing the parent from notification",
          404
        )
      );
    }

    // Deleting the parent image from the aws
    if (parent && parent.image) {
      try {
        const key = parent.image.Key;
        await deleteS3File(key, next);
      } catch (error) {
        await session.abortTransaction();
        session.endSession();
        console.log(error);
        return next(new HttpError(error.message, error.code));
      }
    }

    // Removing the parent from the student's parents list
    try {
      await Student.updateMany(
        { _id: { $in: parent.children } },
        { $pull: { parents: parentId } }
      ).session(session);
    } catch (error) {
      await session.abortTransaction();
      session.endSession();
      console.log(
        "Error occurred in removing the parent from the student:",
        error
      );
      return next(
        new HttpError(
          "Something went wrong in removing the parent from the student",
          500
        )
      );
    }

    //finally deleting the teacher
    try {
      await parent.deleteOne({ session: session });
      console.log("Parent deleted successfully!");
    } catch (error) {
      await session.abortTransaction();
      session.endSession();
      console.log("Error occured in deleting the parent.", error);
      return next(
        new HttpError("Something went wrong in deleting the parent.", 500)
      );
    }

    await session.commitTransaction();

    return res
      .status(204)
      .json({ message: "Successfully deleted the parent!" });
  } catch (error) {
    console.log(error);
    return next(new HttpError("Internal Server Error!", 500));
  }
};

//api to update the the subject for a student
school.updateSubjectOfStudent = async (req, res, next) => {
  //creating a session
  const session = await mongoose.startSession();
  session.startTransaction();
  try {
    //destructuring the requset body
    const { studentId, newSubjectId, currSubjectId } = req.body;

    // Check if we are getting the data from the body
    if (!studentId) {
      await session.abortTransaction();
      session.endSession();
      return next(
        new HttpError("Could not find the student id being sent!", 400)
      );
    }

    const idList = [studentId];
    if (currSubjectId) {
      idList.push(currSubjectId);
    }
    if (newSubjectId) {
      idList.push(newSubjectId);
    }
    for (let id of idList) {
      if (!id) {
        continue;
      }
      const isValidObjectId = mongoose.Types.ObjectId.isValid(id);
      const isStringObjectId = typeof id === "string" && id.length === 24;

      if (!isValidObjectId && !isStringObjectId) {
        await session.abortTransaction();
        session.endSession();
        return next(new HttpError("Invalid ID", 400));
      }
    }

    //finding the student
    const student = await Student.findById(studentId)
      .select("subjects class admNo")
      .populate({ path: "class", select: "subjects" })
      .session(session);

    //if student is not present
    if (!student) {
      await session.abortTransaction();
      session.endSession();
      console.error("Student not found with the given id.");
      return next(new HttpError("Student not found with the given id.", 404));
    }

    //if the current subject is not present in the student's list of subject
    if (currSubjectId) {
      const currentSubjectProgress = await SubProgress.findOne({
        subject: currSubjectId,
        student: student.admNo,
      })
        .select("subject")
        .session(session);
      if (currentSubjectProgress.subject.toString() !== currSubjectId) {
        await session.abortTransaction();
        session.endSession();
        console.error("Current subject not found.");
        return next(new HttpError("Current subject not found", 404));
      }
    }

    //if the class does not has the new/current or both subject provided in the request body
    const subjects = student.class.subjects;
    if (
      (newSubjectId &&
        !subjects.some((subId) => subId.toString() === newSubjectId)) ||
      (currSubjectId &&
        !subjects.some((subId) => subId.toString() === currSubjectId))
    ) {
      await session.abortTransaction();
      session.endSession();
      console.error(
        "The give subject is not in correspondence with the student's class."
      );
      return next(
        new HttpError(
          "The give subject is not in correspondence with the student's class.",
          409
        )
      );
    }

    if (newSubjectId) {
      //make a new subject progress for the student of the new subject
      const newSubjectProgress = await new SubProgress({
        student: student.admNo,
        subject: newSubjectId,
      });

      try {
        await newSubjectProgress.save(session);

        if (newSubjectProgress) {
          //add the new subject progress to the student's list of sub progress
          student.subjects.push(newSubjectProgress._id);
          //saving the student
          await student.save(session);
        }
      } catch (error) {
        await session.abortTransaction();
        session.endSession();
        console.log("Error occured in saving the new subject progress.", error);
        return next(new HttpError("Internal Server Error", 500));
      }
    }

    if (currSubjectId || (currSubjectId && newSubjectId)) {
      //delete the previous subject progress of the previous subject of the student
      try {
        const deletedSubProgress = await SubProgress.findOneAndDelete({
          student: student.admNo,
          subject: currSubjectId,
        }).session(session);

        //remove the previous subject progress from the student's document
        if (deletedSubProgress) {
          student.subjects.pull(deletedSubProgress);
          await student.save(session);
        }
      } catch (error) {
        await session.abortTransaction();
        session.endSession();
        console.log(
          "Error occured in deleting the subject progress for the current subject id.",
          error
        );
        return next(
          new HttpError(
            "Something went wrong in deleting the suject progress.",
            500
          )
        );
      }
    }

    //if everything goes well
    await session.commitTransaction();
    return res
      .status(200)
      .json({ message: "Successfully updated the subject for the student." });
  } catch (error) {
    await session.abortTransaction();
    session.endSession();
    console.log("Error occured in updating the subject of the student:", error);
    return next(new HttpError("Internal Server Error", 500));
  }
};

//api to delete the subject for a class
school.deleteSubjectOfClass = async (req, res, next) => {
  //starting a session
  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    //destructuring the request body
    const { classId, subjectId } = req.body;

    // Check if we are getting the data from the body
    if (!classId || !subjectId) {
      await session.abortTransaction();
      session.endSession();
      return next(
        new HttpError("Could not find the student id being sent!", 400)
      );
    }

    const idList = [classId, subjectId];
    for (let id of idList) {
      if (!id) {
        continue;
      }
      const isValidObjectId = mongoose.Types.ObjectId.isValid(id);
      const isStringObjectId = typeof id === "string" && id.length === 24;

      if (!isValidObjectId && !isStringObjectId) {
        await session.abortTransaction();
        session.endSession();
        console.error("Invalid ID provided!");
        return next(new HttpError("Invalid ID", 400));
      }
    }

    //finding the class
    const existingClass = await Class.findOne({
      _id: classId,
      subjects: subjectId,
    })
      .select("subjects students")
      .populate({ path: "students", select: "subjects" })
      .session(session);

    //if class is not present
    if (!existingClass) {
      await session.abortTransaction();
      session.endSession();
      console.error("Class not found with the given class and subject id.");
      return next(
        new HttpError(
          "Class not found with the given class id and subject id.",
          404
        )
      );
    }

    //deleting the subject progress for all the students in the class
    try {
      const studentList = existingClass.students;
      for (const student of studentList) {
        //delete the current subject progress of the student
        const deletedSubProgress = await SubProgress.findOneAndDelete({
          _id: { $in: student.subjects },
          subject: subjectId,
        }).session(session);
        //remove the current subject progress of the student from their document
        student.subjects.pull({ _id: deletedSubProgress._id });
        //save the student document
        await student.save(session);
      }
    } catch (error) {
      console.error(
        "Error occured in deleting the subject progress of the students:",
        error
      );
      return next(new HttpError("Internal Server Error"));
    }

    //remove the subject from the list of subjects in class document
    existingClass.subjects.pull(subjectId);
    await existingClass.save(session);

    //if everything goes well
    await session.commitTransaction();
    return res
      .status(204)
      .json({ message: "Successfully deleted the subject of the class!" });
  } catch (error) {
    console.log(
      "Something went wrong in deleting the subject of class:",
      error
    );
    return next(new HttpError("Internal Server Error", 500));
  }
};

//api to add a new subject for a class
school.addSubjectToClass = async (req, res, next) => {
  //starting a session
  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    //destructuring the request body
    const { classId, subjectId } = req.body;

    // Check if we are getting the data from the body
    if (!classId || !subjectId) {
      await session.abortTransaction();
      session.endSession();
      return next(
        new HttpError("Could not find the student id being sent!", 400)
      );
    }

    const idList = [classId, subjectId];
    for (let id of idList) {
      if (!id) {
        continue;
      }
      const isValidObjectId = mongoose.Types.ObjectId.isValid(id);
      const isStringObjectId = typeof id === "string" && id.length === 24;

      if (!isValidObjectId && !isStringObjectId) {
        await session.abortTransaction();
        session.endSession();
        console.error("Invalid ID provided!");
        return next(new HttpError("Invalid ID", 400));
      }
    }

    //finding the class
    const existingClass = await Class.findById(classId)
      .populate({ path: "students", select: "subjects admNo" })
      .session(session);

    //if class is not present
    if (!existingClass) {
      await session.abortTransaction();
      session.endSession();
      console.error("Class not found with the given class id.");
      return next(new HttpError("Class not found with the given id.", 404));
    }

    //find the subject
    try {
      const subject = await Subject.findOne({
        _id: subjectId,
        grade: existingClass.grade,
        school: existingClass.school,
      }).session(session);
      if (!subject) {
        console.info(
          "Given subject was not found in correspondence with the class."
        );
        return next(
          new HttpError(
            "Subject not in correspondence with the given class.",
            400
          )
        );
      }

      //if we have the subject then add it to the class
      existingClass.subjects.push(subject._id);
      await existingClass.save(session);

      //add a new subject progress for all the students of the class
      const studentList = existingClass.students;
      for (const student of studentList) {
        //create a new for the student
        const studentProgress = await new SubProgress({
          student: student.admNo,
          subject: subject._id,
        }).save(session);

        //add the subject progress to the student's document
        student.subjects.push(studentProgress._id);
        await student.save(session);
      }
    } catch (error) {
      console.log("Error occured in finding the subject for the class:", error);
      return next(
        new HttpError("Error occured in finding the subject for the class.")
      );
    }

    //if everything goes well
    await session.commitTransaction();
    return res
      .status(201)
      .json({ message: "Successfull added the subject to the class!" });
  } catch (error) {
    await session.abortTransaction();
    session.endSession();
    console.error(
      "Something went wrong in adding the subject to the class:",
      error
    );
    return res.status(500).json({ message: "Internal Server Error" });
  }
};

module.exports = school;
