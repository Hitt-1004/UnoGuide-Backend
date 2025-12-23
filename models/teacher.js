const mongoose = require("mongoose");
const passwordComplexity = require("joi-password-complexity");
const Joi = require("joi");
const jwt = require("jsonwebtoken");

const teacherSchema = mongoose.Schema({
  firstName: String,
  lastName: String,
  classTeacher: String,
  email: {
    type: String,
    unique: true,
    trim: true,
    required: [true, "Must have email"],
  },
  password: String,
  dob: {
    type: Date,
    required: [true, "Must tell DOB"],
  },
  bloodGroup: String,
  school: { type: mongoose.Types.ObjectId, ref: "School" },
  classes: [{ type: mongoose.Types.ObjectId, ref: "Class" }],
  subjects: [{ type: mongoose.Types.ObjectId, ref: "Subject" }],
  image: {
    type: Object,
  },
  documents: [
    {
      _id: false,
      ETag: String,
      Location: String,
      Key: String,
      Bucket: String,
    },
  ],
  notifications: Array,
  is2FA : {
    type: Boolean,
    default: false,
  }
});

const validateTeacher = (data) => {
  const schema = Joi.object({
    firstName: Joi.string().required().label("firstName"),
    lastName: Joi.string().required().label("lastName"),
    classTeacher: Joi.string().label("classTeacher").allow(""),
    email: Joi.string().email().label("email"),
    password: passwordComplexity().label("password"),
    dob: Joi.date().label("Date-of-Birth"),
    bloodGroup: Joi.string().label("bloodGroup"),
    school: Joi.string().label("SchoolId"),
    classes: Joi.array().label("classes"),
    subjects: Joi.array().label("subjects"),
    image: Joi.object().label("Image_url"),
    documents: Joi.array().label("documents"),
  });
  return schema.validate(data);
};

teacherSchema.methods.generateAuthToken = function () {
  const token = jwt.sign({ _id: this._id }, process.env.JWTPRIVATEKEY, {
    expiresIn: "7d",
  });
  return token;
};

const validateLogin = (data) => {
  const schema = Joi.object({
    email: Joi.string().email().label("email"),
    password: passwordComplexity().label("password"),
  });
  return schema.validate(data);
};

const Teacher = mongoose.model("Teacher", teacherSchema);
module.exports = {
  Teacher,
  validateLogin,
  teacherSchema: teacherSchema,
  validateTeacher,
};
