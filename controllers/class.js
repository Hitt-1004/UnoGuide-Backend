const mongoose = require("mongoose");

const { Class } = require("../models/class");
const { Student } = require("../models/student");
const { School } = require("../models/School");
const { Teacher } = require("../models/teacher");
const { SubProgress } = require("../models/subject_student");
const HttpError = require("../models/httpError");

const { requestBodyValidate } = require("../utils/helper");

//API TO DELETE A CLASS
const deleteClass = async (req, res, next) => {
  //starting a session
  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const { classId } = req.params;
    // Validate classId
    if (!mongoose.Types.ObjectId.isValid(classId)) {
      return res.status(400).send("Invalid classId");
    }

    const gradeMinusOne = -1;
    const deletedClass = await Class.findById(classId);
    const schoolId = deletedClass.school;
    const grade = deletedClass.grade;
    const classTeacher = deletedClass.classTeacher;
    const students = deletedClass.students;
    const teachers = deletedClass.teachers;

    // Update students in the deleted class
    const gradeMinusOneClass = await Class.findOne({
      grade: gradeMinusOne,
      school: schoolId,
    });
    const newClassId = gradeMinusOneClass
      ? gradeMinusOneClass._id
      : new Class({
          grade: gradeMinusOne,
          div: "",
          stream: "",
          school: schoolId,
          students: [...students],
          subjects: [],
          classTeacher: undefined,
          teachers: [],
        })
          .save(session)
          .then((newClass) => newClass._id);

    if (gradeMinusOneClass) {
      gradeMinusOneClass.students = students;
      await gradeMinusOneClass.save(session);
    }

    const classStudents = await Student.find({ class: classId });
    for (const student of classStudents) {
      student.class = newClassId;

      //delete the subject progress
      try {
        const subjectProgress = student.subjects;
        if (subjectProgress)
          await SubProgress.deleteMany({
            _id: { $in: subjectProgress },
          }).session(session);
      } catch (error) {
        console.log("Error in deleting the student progress!", error);
        await session.abortTransaction();
        session.endSession();
        return next(
          new HttpError("Error in deleting the student progress!", 500)
        );
      }

      student.subjects = [];

      await student.save(session);
    }

    // Update school's classes
    await School.updateOne(
      { _id: schoolId },
      {
        $pull: { classes: classId },
      }
    ).session(session);

    // Update teachers in the deleted class
    await Teacher.updateMany(
      { classes: classId },
      { $pull: { classes: classId } }
    ).session(session);
    if (classTeacher) {
      const classTeach = await Teacher.findOne({ _id: classTeacher });
      classTeach.classTeacher = "";
      await classTeach.save(session);
    }

    // Delete the class
    await Class.findByIdAndDelete(classId).session(session);

    //commiting the session
    await session.commitTransaction();

    console.log("Deleted class successfully");
    res.status(200).json({ message: "Class deleted successfully" });
  } catch (error) {
    //ending the session
    await session.abortTransaction();
    session.endSession();
    console.error(error);
    res.status(500).send("Internal server error");
  }
};

//create a class
const addClass = async (req, res, next) => {
  //session
  const session = await mongoose.startSession();
  session.startTransaction();
  try {
    //restructuring the request body
    const { schoolId, grade, div, stream } = req.body;
    if (!schoolId || !grade || !div) {
      return next(
        new HttpError("Please provide all the required fields.", 400)
      );
    }

    const idList = [schoolId];
    try {
      if (idList && idList.length > 0) {
        requestBodyValidate(idList, next);
      }
    } catch (error) {
      console.log(error);
      await session.abortTransaction();
      session.endSession();
      return next(new HttpError(error.message, error.code));
    }

    //find the school
    const school = await School.findById(schoolId).select("classes");
    if (!school) {
      return next(new HttpError("School not found!", 404));
    }

    //check if a class is already present in the school with same grade and division
    const existingClass = await Class.findOne({
      school: schoolId,
      grade: grade,
      div: div,
    });
    if (existingClass) {
      return next(
        new HttpError(
          "A class with same grade and division already exists.",
          400
        )
      );
    }

    //create a new class
    const newClass = await new Class({
      school: schoolId,
      grade: grade,
      div: div,
      stream: stream ? stream : "NA",
    }).save(session);

    //update the school's classes
    school.classes.push(newClass._id);
    //save the changes
    await school.save(session);

    await session.commitTransaction();

    res
      .status(201)
      .json({ message: "Successfully created the class!", newClass });
  } catch (error) {
    console.log(error);
    await session.abortTransaction();
    session.endSession();
    return next(
      new HttpError("Something went wrong while creating a class.", 500)
    );
  }
};

module.exports = { deleteClass, addClass };
