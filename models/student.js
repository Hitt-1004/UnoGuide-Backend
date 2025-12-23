const mongoose = require("mongoose");
const passwordComplexity = require("joi-password-complexity");
const Joi = require("joi");
const jwt = require("jsonwebtoken");
const Notification = require("./notification");
const { string } = require("joi");
const Schema = mongoose.Schema;

const studentSchema = mongoose.Schema({
  // email: { type: String },
  firstName: String,
  lastName: String,
  // schoolName: String,
  email: {
    type: String,
    required: true,
    trim: true,
    unique: true,
  },
  schoolName: {
    type: String,
    required: true,
  },
  admNo: {
    type: String,
    required: [true, "Must have admission"],
  },
  password: String,
  class: { type: mongoose.Types.ObjectId, ref: "Class" },
  Score: Number,
  dob: {
    type: Date,
    required: [true, "Must tell DOB"],
  },
  subjects: [{ type: mongoose.ObjectId, ref: "SubProgress" }],
  parents: [{ type: mongoose.ObjectId, ref: "Parent" }],
  fatherName: String,
  motherName: String,
  bloodGroup: String,
  image: Object,
  documents: Array,
  stream: String,
  notifications: [{ type: mongoose.Types.ObjectId, ref: "Notification" }],
  TuitionFee: Number,
  TransportFee: Number,
  LabFee: Number,
  is2FA : {
    type: Boolean,
    default: false,
  }
});

studentSchema.methods.generateAuthToken = function (data) {
  const token = jwt.sign({ _id: this._id }, process.env.JWTPRIVATEKEY, {
    expiresIn: "7d",
  });
  return token;
};

const validateStudent = (data) => {
  const schema = Joi.object({
    firstName: Joi.string().label("firstName"),
    lastName: Joi.string().label("lastName"),
    fatherName: Joi.string().label("fatherName"),
    motherName: Joi.string().label("motherName"),
    email: Joi.string().label("email"),
    schoolName: Joi.string().label("schoolName"),
    admNo: Joi.string().required().label("admNo"),
    password: passwordComplexity().label("password"),
    class: Joi.string().label("class"),
    Score: Joi.number().label("Score"),
    dob: Joi.date().label("Date-of-Birth"),
    subjects: Joi.array().label("ArrayOfSubjects"),
    parents: Joi.array().label("ArrayOfParents"),
    schoolId: Joi.string().label("SchoolId"),
    TuitionFee: Joi.string().label(" TuitionFee"),
    TransportFee: Joi.string().label(" TransportFee"),
    LabFee: Joi.string().label("LabFee"),
    bloodGroup: Joi.string().label("bloodGroup"),
    image: Joi.object().label("Image"),
    documents: Joi.array().label("Documents"),
    stream: Joi.string().label("stream"),
  });
  return schema.validate(data);
};
const validateLogin = (data) => {
  const schema = Joi.object({
    // admNo: Joi.string().label("admNo"),
    email: Joi.string().email().label("email"),
    password: passwordComplexity().label("password"),
  });
  return schema.validate(data);
};

module.exports = {
  Student: mongoose.model("Student", studentSchema),
  studentSchema: studentSchema,
  validateStudent,
  validateLogin,
};

/*
schema
{
  studentid;
  subjectid;
  progress;
}*/
