const mongoose = require("mongoose");
const jwt = require("jsonwebtoken");
const express = require("express");
const argon = require("argon2");
const argon2 = require("argon2");
const { validateLogin, validateParent, Parent } = require("../models/parent");
const { Student } = require("../models/student");
const { School } = require("../models/School");
const User = require("../models/userModal");
const parent = {};
const { uploadS3 } = require("./aws");
const StreamChat = require("stream-chat").StreamChat;
const { connect } = require("getstream");
const {
  generateResetPasswordToken,
  verifyResetPasswordToken,
} = require("../utils/forgetPassHandler");
const { sendResetPasswordByEmail } = require("../utils/mail");
const { HttpRequest } = require("aws-sdk");
const XLSX = require("xlsx");
const OTPModel = require("../models/loginOTP");
const { sendLoginOTPByEmail } = require("../utils/sendOTP");
const { generateAuthToken } = require("../config/generateToken");
const { generateOTP } = require("../utils/OTPservice");
const HttpError = require("../models/httpError");
const { Class } = require("../models/class");
const { exist } = require("joi");

parent.Login = async (req, res) => {
  try {
    const { error } = validateLogin(req.body);
    if (error) {
      return res.status(400).send({ message: error.details[0].message });
    }

    const parent = await Parent.findOne({ email: req.body.email });
    if (!parent) {
      return res.status(401).send({ message: "Invalid credentials" });
    }

    const success = await argon.verify(
      parent.password,
      req.body.password.toString()
    );

    if (success) {
      // check if 2FA is on or off
      if (parent.is2FA === false) {
        //2FA is off
        const token = generateAuthToken(parent._id);
        return res.status(200).send({
          token: "Bearer " + token,
          message: "Logged In Successfully",
        });
      }

      // 2FA is on
      const OTP = generateOTP();
      const result = await sendLoginOTPByEmail(admin.email, OTP);
      if (result !== 1) {
        return res
          .status(401)
          .send({ message: "Error while sending login OTP" });
      }

      try {
        await OTPModel({
          id: parent._id,
          otp: OTP,
          email: parent.email,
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
      res.status(401).send({ message: "Invalid credentials" });
    }
  } catch (e) {
    return res.status(500).send({ message: e.message });
  }
};

parent.verifyLoginOTP = async (req, res, next) => {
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
    const parent = await Parent.findOne({
      email: req.body.email,
    });
    const token = generateAuthToken(parent._id);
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
parent.ChangePassword = async (req, res) => {
  try {
    // console.log(req.user.email);
    const { password } = req.body;
    if (!password) {
      return res.status(400).send("All the fields are required");
    }

    const hashedPassword = await argon.hash(password); //hashing password

    const parent = await Parent.findOneAndUpdate(
      { email: req.user.email },
      { $set: { password: hashedPassword } },
      { returnNewDocument: true }
    );

    return res.status(200).send({
      parent,
      message: "Password Changed Successfully",
    });
  } catch (err) {
    res.status(500).send({ message: "Internal Server Error" });
  }
};

// forget password
parent.forgotPassword = async (req, res) => {
  try {
    const { email } = req.body;
    if (!email) {
      return res.status(400).json({ message: "Invalid Credentials!" });
    }

    const user = await Parent.findOne({ email: email });
    if (!user) {
      return res.status(401).send({ message: "Invalid Email" });
    }
    let token;
    try {
      token = await generateResetPasswordToken(user._id);
    } catch (err) {
      return res.status(500).json({ message: "Internal Server Error!" });
    }
    const link = `${process.env.FRONTEND_URL}parent/reset-password/${token}`;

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
parent.ResetPassword = async (req, res) => {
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
        const user = await Parent.findByIdAndUpdate(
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

parent.addParent = async (req, res, next) => {
  try {
    let data;
    if (req.body.image) {
      // const result = await axios.post(
      //   "http://127.0.0.1:8000/api/image/addImage",
      //   {
      //     img: req.body.image,
      //   }
      // );
      const image = await uploadS3(
        req.file,
        req.body.image,
        req.body.contentType
      );
      data = { image: image };
    }

    const school = await School.findById(req.body.schoolId);
    if (!school) {
      res.status(404).json({ message: "School not found!" });
    }

    const childrens = [];

    for (let i = 0; i < req.body.children.length; i++) {
      const admNo = req.body.children[i];
      const child = await Student.findOne({ admNo: admNo });
      if (!child) {
        return res.status(404).send({
          message: `Student with the Admission no. ${admNo} does not exist`,
        });
      }
      childrens.push(child._id.toString());
    }

    const { error } = validateParent(data);
    if (error) {
      res.status(400).send({ message: error.details[0].message });
      return;
    }

    // Remove the "image" field from the req.body object
    delete req.body.image;

    data = {
      ...data,
      ...req.body,
      password: process.env.PARENT_PASSWORD,
      children: childrens,
    };

    const hashPassword = await argon.hash(data.password);

    const parent = await Parent.findOne({ email: data.email });
    if (parent) {
      res
        .status(409)
        .send({ message: "Parent with given email id already exists!" });
      return;
    } else {
      const parent = await new Parent({
        ...data,
        password: hashPassword,
      }).save();

      //creating a new user for chat
      await new User({
        name: `${req.body.firstName} ${req.body.lastName}`,
        email: req.body.email,
        pic: `${data.image.Location}`,
        school: school._id.toString(),
      }).save();

      if (parent) {
        const student = await Promise.all(
          parent.children.map(async (stud) => {
            await Student.findOneAndUpdate(
              { _id: stud },
              { $push: { parents: parent._id } }
            );
          })
        );
        //stream add
        // const userId = parent.id;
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
        // // generate a token for the user with id 'john'
        // const token = serverClient.createUserToken(userId);
        // console.log(token);
        // if (!token) {
        //   return res.status(404).send("No user found");
        // }
        res.status(201).send({ message: "Parent Created successfully" });
      }
    }
  } catch (error) {
    console.error(error);
    res.status(500).send({ message: "Internal Server Error" });
  }
};

//adding parents in bulk using excel sheet
parent.addParents = async (req, res, next) => {
  try {
    //extracting data from the request
    const file = req.file;
    const { schoolId } = req.body;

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
    for (const parent of data) {
      //check if the email is already existing or not, existing then skip that teacher
      const existingParent = await Parent.findOne({ email: parent.email });

      if (existingParent) {
        console.log(
          "The email for",
          parent.firstName,
          "-",
          parent.email,
          "is already registered!"
        );
        existingEmail.push({
          name: parent.firstName,
          email: parent.email,
        });
        continue;
      }

      //if the email is not already registered then create a new teacher
      const hashPassword = await argon2.hash("Ak@123456");
      await new Parent({
        firstName: parent.firstName,
        lastName: parent.lastName,
        password: hashPassword,
        email: parent.email,
      }).save();

      //creating a new user for chat
      await new User({
        name: `${parent.firstName} ${parent.lastName}`,
        email: parent.email,
        school: schoolId.toString(),
      }).save();
    }

    if (existingEmail.length > 0)
      return res.status(201).json({
        message: "Successfully added the parents!",
        existingEmail: {
          existingEmail,
          err: "Email already exists for these parents, couldn't create them! Please try again using different email!",
        },
      });
    else
      return res
        .status(201)
        .json({ message: "Successfully added the parents!" });
  } catch (error) {
    console.log(error);
    return next(new HttpError("Internal server Error", 500));
  }
};

parent.getAll = async (req, res) => {
  try {
    const parent = await Parent.findOne({ _id: req.user._id })
      .populate({
        path: "children",
        select: "-password",
        populate: [
          { path: "class", select: "-students" },
          {
            path: "subjects",
            populate: [{ path: "subject", populate: "subSubjects" }],
          },
        ],
      })
      .populate({ path: "notifications", model: "Notification" });

    const schoolId = parent.children[0].class.school;
    const school = await School.findById(
      { _id: schoolId },
      { schoolName: 1, image: 1, _id: 0 }
    );
    if (!school) {
      return next(new HttpError("Could not find the school", 404));
    }

    // parent.schoolName = school.schoolName;
    // parent.schoolLogo = school.image;
    // console.log(parent);

    if (parent) {
      delete parent.password;
      const updatedParent = {
        ...parent.toObject(),
        schoolName: school.schoolName,
        schoolLogo: school.image,
      };
      console.log(updatedParent);
      res.status(200).send(updatedParent);
    }
  } catch (e) {
    res.status(500).send({ message: "Internal server error" });
  }
};

parent.getParentsOfClass = async (req, res, next) => {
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
        select: "parents",
        populate: {
          path: "parents",
          select: "firstName lastName image email",
        },
      });

    if (!existingClass) {
      console.error(
        "Could not find the class with the given class and school ids!"
      );
      return next(new HttpError("Could not find the class!", 404));
    }

    // Create a Set to store unique parent IDs
    const uniqueParentIds = new Set();

    // Iterate over the students and add their parents' IDs to the Set
    existingClass.students.forEach((student) => {
      student.parents.forEach((parent) => {
        uniqueParentIds.add(parent._id.toString());
      });
    });

    // Convert the Set to an array of parent IDs
    const parentIds = Array.from(uniqueParentIds);

    // Fetch the parent documents based on the parent IDs
    const parents = await Parent.find({ _id: { $in: parentIds } }).select(
      "firstName lastName image email"
    );

    return res.status(200).json({ parents });
  } catch (error) {
    console.error(error);
    return next(new HttpError("Internal server Error", 500));
  }
};

module.exports = parent;
