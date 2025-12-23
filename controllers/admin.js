const jwt = require("jsonwebtoken");
const { Admin, validateSignup, validateLogin } = require("../models/admin");
const argon2 = require("argon2");
const { School, validate } = require("../models/School");
const { Student } = require("../models/student");
const User = require("../models/userModal");
const axios = require("axios");
const { validateTeacher, Teacher } = require("../models/teacher");
const { validateSubject, Subject } = require("../models/subject");
const { Class, validateClass } = require("../models/class");
const { validateStudent } = require("../models/student");
const xlsx = require("node-xlsx");
const { cloudinary } = require("../utils/cloudinary");
const { SubProgress } = require("../models/subject_student");
const { Parent } = require("../models/parent");
const HttpError = require("../models/httpError");
const { uploadS3, deleteS3, getFileStream } = require("./aws");
const StreamChat = require("stream-chat").StreamChat;
const { connect } = require("getstream");
const {
  generateResetPasswordToken,
  verifyResetPasswordToken,
} = require("../utils/forgetPassHandler");
const { sendResetPasswordByEmail } = require("../utils/mail");
const XLSX = require("xlsx");
const { sendContactDetailsByEmail } = require("../utils/contactUsMailer");
const { sendLoginOTPByEmail } = require("../utils/sendOTP");
const { generateOTP } = require("../utils/OTPservice");
const OTPModel = require("../models/loginOTP");
const { generateAuthToken } = require("../config/generateToken");

const Signup = async (req, res, next) => {
  try {
    const { error } = validateSignup(req.body);
    if (error)
      return res.status(400).send({ message: error.details[0].message });
    const admin = await Admin.findOne({
      email: req.body.email,
    });
    if (admin)
      return res
        .status(409)
        .send({ message: "Admin with given Email already exists!" });
    const hashPassword = await argon2.hash(req.body.password);
    await new Admin({ ...req.body, password: hashPassword }).save();
    res.status(201).send({ message: "User Created successfully" });
  } catch (error) {
    console.log(error.message);
    res.status(500).send({ message: "Internal Server Error" });
  }
};

const Login = async (req, res, next) => {
  try {
    const { error } = validateLogin(req.body);
    if (error)
      return res.status(400).send({ message: error.details[0].message });

    const admin = await Admin.findOne({
      email: req.body.email,
    });
    if (!admin)
      return res.status(401).send({ message: "Invalid Email  or Password" });

    if (await argon2.verify(admin.password, req.body.password)) {
      // check if 2FA is on or off
      if (admin.is2FA === false) {                //2FA is off
        const token = generateAuthToken(admin._id);
        return res.status(200).send({
          token: "Bearer " + token,
          message: "Logged In Successfully",
        });
      }

      const OTP = generateOTP();
      const result = await sendLoginOTPByEmail(admin.email, OTP);
      if (result !== 1) {
        return res
          .status(401)
          .send({ message: "Error while sending login OTP" });
      }

      try {
        await OTPModel({
          id: admin._id,
          otp: OTP,
          email: admin.email,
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
      return res.status(401).send({ message: "Invalid Email  or Password" });
    }
  } catch (error) {
    console.log(error);
    return res.status(500).send({ message: "Internal Server Error", error });
  }
};

const verifyLoginOTP = async (req, res) => {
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
  const admin = await Admin.findOne({
    email: req.body.email,
  });
  const token = generateAuthToken(admin._id);
  res.status(200).send({
    token: "Bearer " + token,
    message: "Logged In Successfully",
  });
};

// change password
const ChangePassword = async (req, res) => {
  try {
    const { password } = req.body;
    if (!password) {
      return res.status(400).send("All the fields are required");
    }

    const hashedPassword = await argon2.hash(password);

    const admin = await Admin.findOneAndUpdate(
      { email: req.user.email },
      { $set: { password: hashedPassword } },
      { returnNewDocument: true }
    );

    return res.status(200).send({
      admin,
      message: "Password Changed Successfully",
    });
  } catch (err) {
    res.status(500).send({ message: "Internal Server Error" });
  }
};

// forget password
const forgotPassword = async (req, res) => {
  try {
    const { email } = req.body;
    if (!email) {
      return res.status(400).json({ message: "Invalid Credentials!" });
    }

    const admin = await Admin.findOne({ email: email });
    console.log(admin);
    if (!admin) {
      return res.status(401).send({ message: "Invalid Email" });
    }
    let token;
    try {
      // const id = admin._id;
      token = await generateResetPasswordToken(admin._id);
      console.log("token: " + token);
    } catch (err) {
      return res.status(500).json({ message: "Internal Server Error!" });
    }
    const link = `${process.env.BASE_URL}admin/reset-password/${token}`;
    console.log("link controller: " + link);

    // send mail
    const result = await sendResetPasswordByEmail(email, link);

    if (result !== 1) {
      return res
        .status(401)
        .send({ message: "Error while sending reset password link" });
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
const ResetPassword = async (req, res) => {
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
        return res.status(200).send({ message: "This link has been expired!" });
      }

      // new password
      const { newPassword } = req.body;
      if (!newPassword) {
        return res.status(401).send({ message: " Password Not Found!" });
      }
      const hashPassword = await argon2.hash(newPassword);
      try {
        const user = await Admin.findByIdAndUpdate(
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
    return res.status(500).json({ message: "Invalid Token!" });
  }
};

const addSchool = async (req, res, next) => {
  try {
    data = { ...req.body, password: process.env.SCHOOL_PASSWORD };

    const school = await School.findOne({
      email: data.email,
    });
    //console.log(school);
    if (school) {
      return res
        .status(409)
        .send({ message: "School with given email already exists!" });
    }
    let imageResponse;
    if (req.body.image) {
      imageResponse = await uploadS3(
        req.file,
        req.body.image,
        req.body.contentType
      );
      if (!imageResponse === false) data = { ...data, image: imageResponse };
      else {
        return res.status(409).send({ message: "Image key already exists" });
      }
    }

    delete data.contentType;
    const { error } = validate(data);
    if (error) {
      return res.status(400).send({ message: error.details[0].message });
    }
    const hashPassword = await argon2.hash(process.env.SCHOOL_PASSWORD);
    const newSchool = await new School({
      ...data,
      password: hashPassword,
    }).save();

    //if the school is not already registered creating a new user for chat

    const existingUser = await User.findOne({ email: data.email });

    if (existingUser) {
      return next(new HttpError("User with this email already exists", 409));
    }

    const newUser = await new User({
      name: `${data.schoolName}`,
      email: `${data.email}`,
      pic: `${imageResponse.Location}`,
      school: newSchool._id.toString(),
    });

    await newUser.save();

    // const userId = newSchool.id;
    // //console.log(userId);
    // const serverClient = connect(
    //   process.env.STREAM_API_KEY,
    //   process.env.STREAM_API_SECRET,
    //   process.env.STREAM_API_ID
    // );
    // // you can still use new StreamChat('api_key', 'api_secret');
    // const client = StreamChat.getInstance(
    //   process.env.STREAM_API_KEY,
    //   process.env.STREAM_API_SECRET
    // );

    // await client.upsertUsers([
    //   {
    //     id: userId,
    //     role: "anonymous",
    //   },
    // ]);
    // // generate a token for the user with id 'john'
    // const token = serverClient.createUserToken(userId);
    // console.log(token);
    // if (!token) {
    //   res.status(404).send("No user found");
    // }
    res.status(201).send({ message: "User Created successfully", newSchool });
  } catch (error) {
    console.error(error);
    res.status(500).send({ message: "Internal Server Error" });
  }
};

const addClass = async (req, res, next) => {
  try {
    const { error } = validateClass(req.body);
    if (error) {
      res.status(400).send({ message: error.details[0].message });
      return;
    }
    let className;
    if (req.body.grade > 10) {
      className = await Class.findOne({
        grade: req.body.grade,
        div: req.body.div,
        stream: req.body.stream,
        school: req.body.school,
      });
    } else {
      className = await Class.findOne({
        grade: req.body.grade,
        div: req.body.div,
        school: req.body.school,
      });
    }

    if (className) {
      return res.status(409).send({ message: " Class already exists!" });
    } else {
      const classId = await new Class(req.body).save();
      await School.updateOne(
        { _id: req.body.school },
        { $push: { classes: classId._id } }
      );
      return res.status(201).send({ message: "Class Created successfully" });
    }
  } catch (error) {
    console.error(error);
    res.status(500).send({ message: "Internal Server Error" });
  }
};

const addStudent = async (req, res, next) => {
  try {
    const school = await School.findById({ _id: req.body.schoolId });

    //check if the student is above 10 std if yes then filter subjects with stream
    let className;

    className = await Class.findOne({
      school: school._id,
      grade: req.body.grade,
    }).populate("subjects");
    // if (req.body.grade > 10) {
    //   className = await Class.findOne({
    //     grade: req.body.grade,
    //     div: req.body.div,
    //     stream: req.body.stream,
    //   }).populate("subjects");
    // } else {
    //   className = await Class.findOne({
    //     grade: req.body.grade,                //   _id: req.body.classId
    //     div: req.body.div,
    //   }).populate("subjects");
    // }

    // let url = await axios.post("http://localhost:8000/api/image/addImage", {
    //   img: req.body.image,
    // });
    let image = await uploadS3(req.file, req.body.image, req.body.contentType);
    const subjects = await Promise.all(
      className.subjects.map(async (ele) => {
        const Sub = await SubProgress({
          student: req.body.email,
          subject: ele._id,
          activityStatus: new Array(ele.activity.length).fill(0),
          recClassStatus: new Array(ele.recClass.length).fill(0),
          animatedVideoStatus: new Array(ele.animatedVideo.length).fill(0),
          assignmentsStatus: new Array(ele.assignments.length).fill(0),
        }).save();
        return Sub._id;
      })
    );

    if (!className) {
      res.status(404).send({ message: "Class does not exist" });
      return;
    } else {
      data = {
        ...req.body,
        class: className._id.toString(),
        schoolId: school._id.toString(),
        subjects: subjects,
        password: process.env.STUDENT_PASSWORD,
        image: image,
      };
    }
    // const mother = await Parent.findOne({
    //   firstName: req.body.motherFirstName,
    //   lastName: req.body.motherLastName,
    // });
    // const father = await Parent.findOne({
    //   firstName: req.body.fatherFirstName,
    //   lastName: req.body.fatherLastName,
    // });
    // if (father) {
    //   parents.push(father._id);
    // }

    // if (mother) {
    //   parents.push(mother._id);
    // }

    delete data.classId;
    delete data.grade;
    delete data.div;
    delete data.contentType;
    const { error } = validateStudent(data);
    if (error) {
      res.status(400).send({ message: error.details[0].message });
      return;
    }
    const student = await Student.findOne({ admNo: data.admNo });

    if (student) {
      return res
        .status(409)
        .send({ message: " Student with given admission id already exists!" });
    } else {
      const hashPassword = await argon2.hash(process.env.STUDENT_PASSWORD);
      data.password = hashPassword;
      const student = await new Student(data).save();

      //if the student is not already registered creating a new user for chat

      const existingUser = await User.findOne({ email: req.body.email });

      if (existingUser) {
        throw new Error("User with this email already exists");
      }

      const newUser = await new User({
        name: `${req.body.firstName} ${req.body.lastName}`,
        email: req.body.admNo,
        pic: `${image.Location}`,
        school: school._id.toString(),
      });

      await newUser.save();

      // const userId = student.id;
      // console.log(userId);
      // const serverClient = connect(
      //   process.env.STREAM_API_KEY,
      //   process.env.STREAM_API_SECRET,
      //   process.env.STREAM_API_ID
      // );
      // // you can still use new StreamChat('api_key', 'api_secret');
      // const client = StreamChat.getInstance(
      //   process.env.STREAM_API_KEY,
      //   process.env.STREAM_API_SECRET
      // );

      // await client.upsertUsers([
      //   {
      //     id: userId,
      //     role: "anonymous",
      //   },
      // ]);
      // generate a token for the user with id 'john'
      // const token = serverClient.createUserToken(userId);
      // console.log(token);
      // if (!token) {
      //   res.status(404).send("No user found");
      // }

      await Class.updateOne(
        { _id: className._id },
        { $push: { students: student._id } }
      );
      await School.updateOne(
        { _id: school._id },
        { $push: { students: student._id } }
      );
      // if (mother) {
      //   await Parent.updateOne(
      //     { _id: mother._id },
      //     { $push: { children: student._id } }
      //   );
      // }
      // if (father) {
      //   await Parent.updateOne(
      //     { _id: father._id },
      //     { $push: { children: student._id } }
      //   );
      // }
      res.status(201).send({ message: "Student Created successfully" });
      return;
    }
  } catch (error) {
    console.error(error.message);
    res.status(500).send({ message: "Internal server error" });
  }
};

const editStudent = async (req, res, next) => {
  try {
  } catch (error) {
    console.error(error);
    res.status(500).send({ message: "Internal Server Error" });
  }
};

const addTeacher = async (req, res, next) => {
  try {
    console.log(req.body);
    let data;
    if (req.body.classTeacher == "") {
      return res.status(400).send({ message: "Invalid Data" });
    }
    if (req.body.classTeacher) {
      classTeacherId = req.body.classTeacher.toString();
    }
    let school = await School.findOne({ _id: req.body.school });

    let schoolId;
    if (school) {
      schoolId = school.toString();
    } else {
      return res.status(404).send({ message: "No such school exists" });
    }
    // let url = await axios.post("http://localhost:8000/api/image/addImage", {
    //   img: req.body.image,
    // });
    let image = await uploadS3(req.file, req.body.image, req.body.contentType);
    data = {
      ...req.body,
      image: image,
      password: process.env.TEACHER_PASSWORD,
    };
    delete data.contentType;
    const { error } = validateTeacher(data);
    if (error) {
      res.status(400).send({ message: error.details[0].message });
      return;
    }
    const teacher = await Teacher.findOne({ email: data.email });

    if (teacher) {
      return res
        .status(409)
        .send({ message: " Teacher with given email id already exists!" });
      // return;
    } else {
      const hashPassword = await argon2.hash(data.password);
      const teacher = await new Teacher({
        ...data,
        password: hashPassword,
      });

      //creating a new user for chat
      const newUser = await new User({
        name: `${req.body.firstName} ${req.body.lastName}`,
        email: req.body.email,
        pic: `${image.Location}`,
        school: school._id.toString(),
      });

      await teacher.save();
      await newUser.save();

      if (teacher.classTeacher) {
        await Class.updateOne(
          { _id: teacher.classTeacher },
          { classTeacher: teacher._id }
        );
      }

      await Promise.all(
        teacher.subjects.map(async (subject) => {
          const updated = await Subject.findByIdAndUpdate(
            { _id: subject },
            { status: { teacherId: teacher._id, isSelected: true } }
          );
        })
      );

      await School.updateOne(
        { _id: teacher.school },
        { $push: { teachers: teacher._id } }
      );

      res.status(201).send({ message: "Teacher Created successfully" });
      return;
    }
  } catch (error) {
    console.error(error);
    res
      .status(500)
      .send({ message: "Internal Server Error", error: error.message });
  }
};

const addStudents = async (req, res, next) => {
  try {
    const file = req.file;
    console.dir(file);

    const workbook = XLSX.read(file.buffer, { type: "buffer" });
    const sheetName = workbook.SheetNames[0];
    const worksheet = workbook.Sheets[sheetName];

    // Convert the Excel data to an array of objects
    const data = XLSX.utils.sheet_to_json(worksheet);
    console.log(data);

    const { classId, schoolId } = req.body;
    if (!classId || !schoolId) {
      return res.status(404).json({ message: "Class or School ID not found!" });
    }

    const foundClass = await Class.findById(classId);
    if (!foundClass) {
      return res.status(404).json({ message: "class not found!" });
    }

    const foundSchool = await School.findById(schoolId);
    if (!foundSchool) {
      return res.status(404).json({ message: "School not found!" });
    }

    // Create an array of promises to insert the data into MongoDB
    const promises = data.map(async (studentData) => {
      const subjects = await Promise.all(
        foundClass.subjects.map(async (ele) => {
          const Sub = await SubProgress({
            student: studentData.Email,
            subject: ele._id,
          }).save();
          return Sub._id;
        })
      );
      // Create a new Student object
      const student = await new Student({
        firstName: studentData["First Name"],
        lastName: studentData["Last Name"],
        admNo: studentData["Admission Number"],
        password: process.env.STUDENT_PASSWORD,
        schoolName: foundSchool.schoolName,
        subjects: subjects,
        dob: new Date(studentData["Date of Birth"]),
        fatherName: studentData["Father Name"],
        motherName: studentData["Mother Name"],
        email: studentData.Email,
        bloodGroup: studentData["Blood Group"],
        stream: studentData.Stream,
        TuitionFee: studentData["Tuition Fee"],
        TransportFee: studentData["Transport Fee"],
        LabFee: studentData["Lab Fee"],
        class: foundClass._id,
      }).save();

      // push student id to the students array of class collection
      await Class.updateOne(
        { _id: foundClass._id },
        { $push: { students: student._id } }
      );
      // push student id to the students array of school collection
      await School.updateOne(
        { _id: foundSchool._id },
        { $push: { students: student._id } }
      );

      return student;
    });
    const createdStudents = await Promise.all(promises);
    return res
      .status(200)
      .json({ createdStudents, message: "File Uploaded Successfully" });
  } catch (error) {
    console.error(error);
    res
      .status(500)
      .send({ message: "Internal Server Error", error: error.message });
  }
};

const addTeachers = async (req, res, next) => {
  try {
    //extracting data from the request
    const file = req.file;
    const { schoolId } = req.body;

    if (!schoolId) {
      return next(new HttpError("School id not found in request.", 404));
    }

    const school = await School.findById(schoolId);
    if (!school) {
      console.log("School with id:", schoolId, "not found");
      return next(new HttpError("School not found", 404));
    }

    // Reading the contents of the Excel file
    const workbook = XLSX.read(file.buffer);

    // Get the first worksheet
    const worksheet = workbook.Sheets[workbook.SheetNames[0]];

    // Converting the worksheet to a JSON object
    const data = XLSX.utils.sheet_to_json(worksheet);

    let existingEmail = [];

    //iterating over each activity in data
    for (const teacher of data) {
      //check if the email is already existing or not, existing then skip that teacher
      const existingTeacher = await Teacher.findOne({ email: teacher.email });

      if (existingTeacher) {
        console.log(
          "The email for",
          teacher.firstName,
          "-",
          teacher.email,
          "is already registered!"
        );
        existingEmail.push({
          name: teacher.firstName,
          email: teacher.email,
        });
        continue;
      }

      //if the email is not already registered then create a new teacher
      const hashPassword = await argon2.hash("Ak@123456");
      const newTeacher = await new Teacher({
        firstName: teacher.firstName,
        lastName: teacher.lastName,
        password: hashPassword,
        email: teacher.email,
        dob: teacher.dob,
        bloodGroup: teacher.bloodGroup,
        school: schoolId,
      });

      //creating a new user for chat
      const newUser = await new User({
        name: `${teacher.firstName} ${teacher.lastName}`,
        email: teacher.email,
        school: schoolId.toString(),
      });

      //adding the teacher to the school
      await school.teachers.push(newTeacher._id);

      //saving the updated school
      await school.save();

      //saving the newly created teacher and user
      await newTeacher.save();
      await newUser.save();
    }

    if (existingEmail.length > 0)
      return res.status(201).json({
        message: "Successfully added the teachers!",
        existingEmail: {
          existingEmail,
          err: "Email already exists for these teachers, couldn't create them! Please try again using different email!",
        },
      });
    else
      return res
        .status(201)
        .json({ message: "Successfully added the teachers!" });
  } catch (error) {
    console.log(error);
    return next(new HttpError("Internal server Error", 500));
  }
};

// const ImageUpload = async (req, res, next) => {
//   try {
//     const url = await axios.post("http://localhost:8000/api/image/addImage", {
//       img: req.body.image,
//     });
//     res.status(200).send(url.data);
//   } catch (error) {
//     console.error(error);
//     res.status(500).send({ message: "Internal Server Error" });
//   }
// };

const addSubject = async (req, res, next) => {
  try {
    let data;
    if (req.body.image) {
      let image = await uploadS3(
        req.file,
        req.body.image,
        req.body.contentType
      );
      // const result = await axios.post(
      //   "http://localhost:8000/api/image/addImage",
      //   {
      //     img: req.body.image,
      //   }
      // );

      data = { ...req.body, image };
    } else {
      res.status(400).send({ message: "Image is required" });
      return;
    }
    delete data.contentType;
    const { error } = validateSubject(data);
    if (error) res.status(400).send({ message: error.details[0].message });
    let subject;
    if (data.grade > 10) {
      subject = await Subject.findOne({
        name: data.name,
        grade: data.grade,
        div: data.div,
        school: data.school,
        stream: data.stream,
      });
    } else {
      subject = await Subject.findOne({
        name: data.name,
        grade: data.grade,
        div: data.div,
        school: data.school,
      });
    }

    if (subject) {
      return res.status(409).send({
        message: " Subject with given name already exists!",
      });
    } else {
      const subject = await new Subject(data).save();
      res.status(201).send({
        message: "Subject Created successfully",
        subjectId: subject._id,
      });
    }
  } catch (error) {
    console.error(error);
    res.status(500).send({ message: "Internal Server Error" });
  }
};

const getSubject = async (req, res, next) => {
  try {
    console.log(req.user);
    const subject = await Subject.findOne({ _id: req.query.subjectId });
    if (subject) {
      res.status(200).send(subject);
    } else {
      res.status(404).send({ message: "Subject not found" });
    }
  } catch (error) {
    console.error(error);
    res.status(500).send({ message: "Internal Server Error" });
  }
};
const editSubject = async (req, res, next) => {
  try {
    let subject = await Subject.findOne({ name: req.body.name });
    if (!subject)
      return res
        .status(404)
        .send({ message: " Subject with given name doesn't exists!" });
    const data = req.body;
    subject = { ...subject, data };
    const updatedSubject = await Subject.findOneAndUpdate(
      { name: req.body.name },
      subject
    );
    if (updatedSubject) res.status(200).send("Document Updated Successfully");
  } catch (error) {
    console.error(error);
    res.status(500).send({ message: "Internal Server Error" });
  }
};
const addSubSubject = async (req, res, next) => {
  try {
    let subject = await Subject.findOne({ name: req.body.name });
    if (!subject) {
      return res
        .status(404)
        .send({ message: " Subject with given name doesn't exists!" });
      return;
    } else {
      const updatedSubject = await Subject.findOneAndUpdate(
        { _id: req.subjectId },
        { $push: { subSubjects: req.body.id } }
      );
      res.send(updatedSubject);
    }
  } catch (error) {
    console.error(error);
    res.status(500).send({ message: "Internal Server Error" });
  }
};
const getSubjects = async (req, res, next) => {
  try {
    const subjects = await Subject.find({
      $or: [{ school: req.body.schoolId }, { public: true }],
    });
    // console.log(req.body.schoolId);
    res.status(200).send(subjects);
  } catch (error) {
    console.error(error);
    res.status(500).send({ message: "Internal Server Error" });
  }
};
const addStudentDocuments = async (req, res, next) => {
  try {
    let document = await uploadS3(
      req.file,
      req.body.documentKey,
      req.body.contentType
    );
    const updatedStudent = await Student.findOneAndUpdate(
      { admNo: req.body.admNo },
      { $push: { documents: document } }
    );
    if (updatedStudent) res.status(200).send(updatedStudent);
  } catch (error) {
    console.error(error);
    res.status(500).send({ message: "Internal Server Error" });
  }
};
const addSubjectVideo = async (req, res, next) => {
  try {
  } catch (error) {
    console.error(error);
    res.status(500).send({ message: "Internal Server Error" });
  }
};
const addClassSubjects = async (req, res, next) => {
  try {
    // console.log(req.query);
    const subject = await Subject.findOne({ _id: req.query.subjectId });
    if (!subject) {
      return res.status(204).send({ message: "Subject not found" });
    }
    // console.log(subject);
    const updatedClass = await Class.findByIdAndUpdate(
      { _id: req.query.classId },
      { $push: { subjects: req.query.subjectId } },
      { new: true }
    );
    // console.log(updatedClass);
    if (!updatedClass) {
      return res.status(204).send({ message: "Class not found" });
    }

    return res.status(200).send(updatedClass);
  } catch (error) {
    console.error(error.message);
    res.status(500).send({ message: "Internal Server Error" });
  }
};
const getSchools = async (req, res, next) => {
  try {
    const schools = await School.find({});

    // const promise1 = await schools.populate("classes");
    // const promise2 = await .populate("teachers");
    // const promise3 = await schools.populate("students");
    const schoolArray = await Promise.all(
      schools.map(async (ele) => {
        var school = await ele.populate("classes");
        school.classes = await Promise.all(
          school.classes.map(async (obj) => {
            const o = await obj.populate("subjects");
            return o;
          })
        );
        return school;
      })
    );
    const data = await Promise.all(
      schoolArray.map(async (School) => {
        const temp = await School.populate("students teachers");
        return temp;
      })
    );
    res.status(200).send(data);
  } catch (error) {
    console.error(error.message);
    res.status(500).send({ message: "Internal Server Error" });
  }
};

const contentAV = async (req, res, next) => {
  try {
    console.log(req.files);
    const subjectId = req.body.subjectId;
    console.log(subjectId);
    const subject = await Subject.find({ _id: subjectId });
    console.log(req.body);
    if (subject) {
      let arr = [];
      k = 0;
      for (var i = 0; i < req.files.length; i += 2) {
        _name = "name." + k;
        k++;
        const video =
          "data:image/jpeg;base64," +
          Buffer.from(req.files[i].buffer).toString("base64");
        const img =
          "data:image/jpeg;base64," +
          Buffer.from(req.files[i + 1].buffer).toString("base64");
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

        const animatedVideo = {
          Name: req.files[i].originalname,
          video: videoResponse,
          image: imageResponse.data,
        };
        const updatedSubject = await Subject.findOneAndUpdate(
          { _id: subjectId },
          { $push: { animatedVideo: animatedVideo } }
        );
      }
      res.status(200).send({
        message: "Video uploaded successfully",
      });
      return;
    } else {
      res.status(404).send({
        message: "Subject with the given id doesnt exist",
      });
      return;
    }
  } catch (error) {
    console.error(error.message);
    res.status(500).send({ message: "Internal Server Error" });
  }
};
const contentRecClass = async (req, res, next) => {
  try {
    // console.log(req.files);
    const subjectId = req.body.subjectId;
    // console.log(subjectId);
    const subject = await Subject.find({ _id: subjectId });
    // console.log(req.body);
    if (subject) {
      let arr = [];
      k = 0;
      for (var i = 0; i < req.files.length; i += 2) {
        console.log(req.files[i], req.files[i + 1]);
        _name = "name." + k;
        k++;
        const video =
          "data:image/jpeg;base64," +
          Buffer.from(req.files[i].buffer).toString("base64");
        const img =
          "data:image/jpeg;base64," +
          Buffer.from(req.files[i + 1].buffer).toString("base64");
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
          Name: req.files[i].originalname,
          video: videoResponse,
          image: imageResponse.data,
        };
        const updatedSubject = await Subject.findOneAndUpdate(
          { _id: subjectId },
          { $push: { recClass: recClass } }
        );
      }
      res.status(200).send({
        message: "Video uploaded successfully",
      });
      return;
    } else {
      res.status(404).send({
        message: "Subject with the given id doesnt exist",
      });
      return;
    }
  } catch (error) {
    console.error(error.message);
    res.status(500).send({ message: "Internal Server Error" });
  }
};
const contentNotes = async (req, res, next) => {
  try {
    const subjectId = req.body.subjectId;
    const subject = await Subject.find({ _id: subjectId });
    if (subject) {
      // const imageResponse = await axios.post(
      //   "http://localhost:8000/api/image/addImage",
      //   {
      //     img: img,
      //   }
      // );
      if (req.body.documentKey) {
        const imageResponse = await uploadS3(
          req.file,
          req.body.documentKey,
          req.body.contentType
        );

        const updatedSubject = await Subject.findOneAndUpdate(
          { _id: subjectId },
          {
            $push: {
              notes: {
                name: req.body.documentKey,
                file: imageResponse,
              },
            },
          }
        );
        if (updatedSubject) {
          res.status(200).send(updatedSubject);
        }
      } else {
        res.status(404).send({
          message: "Subject with the given id doesnt exist",
        });
        return;
      }
    } else {
      res.status(409).send({ message: "Duplicate Document key" });
    }
  } catch (error) {
    console.error(error.message);
    res.status(500).send({ message: "Internal Server Error" });
  }
};

const contentActivity = async (req, res, next) => {
  try {
    const subjectId = req.body.subjectId;
    const subject = await Subject.find({ _id: subjectId });
    const imageResponse = "";
    if (req.file) {
      imageResponse = await uploadS3(
        req.file,
        req.body.documentKey,
        req.body.contentType
      );
    }
    const content = {
      Name: req.body.name,
      video: req.body.url,
      image: imageResponse,
    };
    if (subject) {
      const updatedSubject = await Subject.findOneAndUpdate(
        { _id: subjectId },
        { $push: { activity: content } },
        { returnNewDocument: true }
      );
      if (updatedSubject) {
        res.status(200).send(updatedSubject);
      }
    } else {
      res.status(404).send({
        message: "Subject with the given id doesnt exist",
      });
      return;
    }
  } catch (error) {
    console.error(error.message);
    res.status(500).send({ message: "Internal Server Error" });
  }
};

//adding activities from excel file
const addActivities = async (req, res, next) => {
  try {
    //extracting data from the request
    const file = req.file;
    const { subjectId } = req.body;

    const subject = await Subject.findById(subjectId);
    if (!subject) {
      console.log("Subject with id:", subjectId, "not found");
      return next(new HttpError("Subject not found", 404));
    }

    // Reading the contents of the Excel file
    const workbook = XLSX.read(file.buffer);

    // Get the first worksheet
    const worksheet = workbook.Sheets[workbook.SheetNames[0]];

    // Converting the worksheet to a JSON object
    const data = XLSX.utils.sheet_to_json(worksheet);

    //iterating over each activity in data
    for (const activity of data) {
      const content = {
        Name: activity.name,
        video: activity.video,
        image: activity?.image || "",
      };

      subject.activity.push(content);
      await subject.save();
    }

    return res
      .status(201)
      .json({ message: "Successfully added the activities!" });
  } catch (error) {
    console.log(error);
    return next(new HttpError("Internal server Error", 500));
  }
};

const UploadGames = async (req, res, next) => {
  try {
    const subjectId = req.body.subjectId;
    const subject = await Subject.find({ _id: subjectId });

    const content = {
      Name: req.body.name,
      url: req.body.url,
    };
    if (subject) {
      const updatedSubject = await Subject.findOneAndUpdate(
        { _id: subjectId },
        { $push: { game: content } },
        { returnDocument: "after" }
      );
      if (updatedSubject) {
        res.status(200).send({
          message: "Game uploaded successfully",
        });
        return;
      }
    } else {
      return res.status(404).send({
        message: "Subject with the given id doesnt exist",
      });
    }
  } catch (error) {
    console.error(error.message);
    res.status(500).send({ message: "Internal Server Error" });
  }
};

//adding games in bulk from excel file
const addGames = async (req, res, next) => {
  try {
    //extracting data from the request
    const file = req.file;
    const { subjectId } = req.body;

    const subject = await Subject.findById(subjectId);
    if (!subject) {
      console.log("Subject with id:", subjectId, "not found");
      return next(new HttpError("Subject not found", 404));
    }

    // Reading the contents of the Excel file
    const workbook = XLSX.read(file.buffer);

    // Get the first worksheet
    const worksheet = workbook.Sheets[workbook.SheetNames[0]];

    // Converting the worksheet to a JSON object
    const data = XLSX.utils.sheet_to_json(worksheet);

    //iterating over each activity in data
    for (const game of data) {
      const content = {
        Name: game.name,
        url: game.url,
      };

      subject.game.push(content);
      await subject.save();
    }

    return res.status(201).json({ message: "Successfully added the games!" });
  } catch (error) {
    console.log(error);
    return next(new HttpError("Internal server Error", 500));
  }
};

const contentQA = async (req, res, next) => {
  try {
    const subjectId = req.body.subjectId;
    const subject = await Subject.find({ _id: subjectId });
    if (subject) {
      // const img =
      //   "data:image/jpeg;base64," +
      //   Buffer.from(req.file.buffer).toString("base64");
      // const imageResponse = await axios.post(
      //   "http://localhost:8000/api/image/addImage",
      //   {
      //     img: img,
      //   }
      // );
      const imageResponse = await uploadS3(
        req.file,
        req.body.documentKey,
        req.body.contentType
      );
      const updatedSubject = await Subject.findOneAndUpdate(
        { _id: subjectId },
        {
          $push: {
            qa: {
              name: req.body.documentKey,
              file: imageResponse,
            },
          },
        }
      );
      if (updatedSubject) {
        res.status(200).send(updatedSubject);
      }
    } else {
      res.status(404).send({
        message: "Subject with the given id doesnt exist",
      });
      return;
    }
  } catch (error) {
    console.error(error.message);
    res.status(500).send({ message: "Internal Server Error" });
  }
};
const contentAssignment = async (req, res, next) => {
  try {
    const subjectId = req.body.subjectId;
    const subject = await Subject.find({ _id: subjectId });
    if (subject) {
      // const img =
      //   "data:image/jpeg;base64," +
      //   Buffer.from(req.file.buffer).toString("base64");
      // const imageResponse = await axios.post(
      //   "http://localhost:8000/api/image/addImage",
      //   {
      //     img: img,
      //   }
      // );
      const imageResponse = await uploadS3(
        req.file,
        req.body.documentKey,
        req.body.contentType
      );
      const updatedSubject = await Subject.findOneAndUpdate(
        { _id: subjectId },
        {
          $push: {
            assignments: {
              name: req.body.documentKey,
              file: imageResponse,
            },
          },
        }
      );
      if (updatedSubject) {
        res.status(200).send(updatedSubject);
      }
    } else {
      res.status(404).send({
        message: "Subject with the given id doesnt exist",
      });
      return;
    }
  } catch (error) {
    console.error(error.message);
    res.status(500).send({ message: "Internal Server Error" });
  }
};

const getClass = async (req, res, next) => {
  try {
    const classObject = await Class.findOne({ _id: req.query.ClassId });

    res.status(200).send(classObject);
  } catch (error) {
    console.error(error.message);
    res.status(500).send({ message: "Internal Server Error" });
  }
};
const getClasses = async (req, res, next) => {
  try {
    console.log(req.query.schoolId);
    const classObject = await Class.find({ school: req.query.schoolId });
    classObject.sort((a, b) => {
      return a.grade - b.grade;
    });
    // console.log("classObject  : " + classObject);
    res.status(200).send({ classes: classObject });
  } catch (error) {
    console.error(error.message);
    res.status(500).send({ message: "Internal Server Error" });
  }
};
const getFile = async (req, res, next) => {
  try {
    const fileResponse = await getFileStream(req.query.fileKey);
    console.log(fileResponse);
    res.send(fileResponse);
  } catch (error) {
    console.error(error.message);
    res.status(500).send({ message: "Internal Server Error" });
  }
};
const uploadAvURL = async (req, res, next) => {
  try {
    const { subjectId } = req.body;
    const subject = await Subject.findById(subjectId);
    const av = {
      Name: req.body.name,
      video: req.body.url,
      image: "",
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
  } catch (error) {
    console.error(error.message);
    res.status(500).send({ message: "Internal Server Error" });
  }
};

//adding animated videoes in bulk using excel sheet
const addAnimatedVideos = async (req, res, next) => {
  try {
    //extracting data from the request
    const file = req.file;
    const { subjectId } = req.body;

    const subject = await Subject.findById(subjectId);
    if (!subject) {
      console.log("Subject with id:", subjectId, "not found");
      return next(new HttpError("Subject not found", 404));
    }

    // Reading the contents of the Excel file
    const workbook = XLSX.read(file.buffer);

    // Get the first worksheet
    const worksheet = workbook.Sheets[workbook.SheetNames[0]];

    // Converting the worksheet to a JSON object
    const data = XLSX.utils.sheet_to_json(worksheet);

    //iterating over each activity in data
    for (const AVs of data) {
      const content = {
        Name: AVs.name,
        video: AVs.video,
        image: AVs?.image || "",
      };

      subject.animatedVideo.push(content);
      await subject.save();
    }

    return res
      .status(201)
      .json({ message: "Successfully added animated videos!" });
  } catch (error) {
    console.log(error);
    return next(new HttpError("Internal server Error", 500));
  }
};

const uploadRecClassURL = async (req, res, next) => {
  try {
    const { subjectId } = req.body;
    const subject = await Subject.findById(subjectId);
    if (!subject) {
      return next(new HttpError("Subject not found", 404));
    }
    const recClass = {
      Name: req.body.name,
      video: req.body.url,
      image: "",
    };
    const updatedSubject = await Subject.findOneAndUpdate(
      { _id: subjectId },
      { $push: { recClass: recClass } }
    );
    if (updatedSubject)
      res.status(200).send({
        message: "Rec Class uploaded successfully",
        data: recClass,
      });
  } catch (error) {
    console.error(error.message);
    res.status(500).send({ message: "Internal Server Error" });
  }
};

//adding recorded classes in bulk from excel file with video link
const addRecClasses = async (req, res, next) => {
  try {
    //extracting data from the request
    const file = req.file;
    const { subjectId } = req.body;

    const subject = await Subject.findById(subjectId);
    if (!subject) {
      console.log("Subject with id:", subjectId, "not found");
      return next(new HttpError("Subject not found", 404));
    }

    // Reading the contents of the Excel file
    const workbook = XLSX.read(file.buffer);

    // Get the first worksheet
    const worksheet = workbook.Sheets[workbook.SheetNames[0]];

    // Converting the worksheet to a JSON object
    const data = XLSX.utils.sheet_to_json(worksheet);

    //iterating over each activity in data
    for (const recClass of data) {
      const content = {
        Name: recClass.name,
        video: recClass.video,
        image: recClass?.image || "",
      };

      subject.recClass.push(content);
      await subject.save();
    }

    return res
      .status(201)
      .json({ message: "Successfully added recorded classes!" });
  } catch (error) {
    console.log(error);
    return next(new HttpError("Internal server Error", 500));
  }
};

const getSchoolLogo = async (req, res, next) => {
  try {
    const school = await School.findById(req.query.id);
    if (school)
      return res
        .status(200)
        .send({ image: school.image, name: school.schoolName });
    else return res.status(404).send({ message: "School not found" });
  } catch (error) {
    console.error(error.message);
    res.status(500).send({ message: "Internal Server Error" });
  }
};

const contactDetails = async (req, res, next) => {
  try {
    const { fName, lName, email, phone, message } = req.body;
    if (!email || !fName || !lName || !message) {
      return res.status(400).json({ error: "Missing required fields" });
    }
    const result = await sendContactDetailsByEmail({
      fName,
      lName,
      message,
      email,
      phone,
    });
    if (result !== 1) {
      return res.status(401).send({ message: "Error while sending email" });
    }
    return res.status(200).json({ message: "Success!" });
  } catch (err) {
    console.log(err);
    return next(
      new HttpError(`${err.message || "Internal server Error"}`, 500)
    );
  }
};

const schoolList = async (req, res, next) => {
  try {
    const schoolList = await School.find({}, { _id: 1, schoolName: 1 });
    return res.status(200).json(schoolList);
  } catch (err) {
    return next(
      new HttpError(`${err.message || "Internal server Error"}`, 500)
    );
  }
};

const schoolDetails = async (req, res, next) => {
  try {
    const schoolId = req.query.schoolId;
    if (!schoolId) {
      return res.status(400).json({ error: "School id not specified" });
    }
    const school = await School.findById(schoolId);
    return res.status(200).json(school);
  } catch (err) {
    return next(
      new HttpError(`${err.message || "Internal server Error"}`, 500)
    );
  }
};
module.exports = {
  Signup,
  Login,
  ChangePassword,
  addSchool,
  addStudent,
  addStudents,
  addTeacher,
  addTeachers,
  addClass,
  addSubject,
  editSubject,
  getSubjects,
  addStudentDocuments,
  addSubjectVideo,
  addSubSubject,
  addClassSubjects,
  getSchools,
  getSubjects,
  contentAV,
  contentRecClass,
  contentNotes,
  contentQA,
  contentActivity,
  UploadGames,
  contentAssignment,
  getClass,
  getSubject,
  getClasses,
  getFile,
  uploadAvURL,
  uploadRecClassURL,
  getSchoolLogo,
  forgotPassword,
  ResetPassword,
  addActivities,
  addGames,
  addRecClasses,
  addAnimatedVideos,
  contactDetails,
  schoolList,
  schoolDetails,
  verifyLoginOTP,
};
