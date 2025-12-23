const mongoose = require("mongoose");
const { classSchema } = require("./class");
const { studentSchema } = require("./student");
const passwordComplexity = require("joi-password-complexity");
const Joi = require("joi");
const jwt = require("jsonwebtoken");

const schoolSchema = mongoose.Schema({
  schoolName: {
    type: String,
    required: [true, "Admin with no name? Sorry"],
  },
  email: {
    type: String,
    unique: true,
    required: true,
  },
  password: String,
  branch: String,
  address: {
    type: String,
    required: true,
  },
  classes: [{ type: mongoose.Types.ObjectId, ref: "Class" }],
  teachers: [{ type: mongoose.Types.ObjectId, ref: "Teacher" }],
  students: [{ type: mongoose.Types.ObjectId, ref: "Student" }],
  image: Object,
  documents: Array,
  post: { type: String, required: [true, "Post is required!"] },
  resgn: { type: Number, required: [true, "Resgn is required!"] },
  notifications: [{ type: mongoose.Types.ObjectId, ref: "Notification" }],
  is2FA : {
    type: Boolean,
    default: false,
  }
});
const validate = (data) => {
  const schema = Joi.object({
    schoolName: Joi.string().required().label("SchoolName"),
    address: Joi.string().required().label("address"),
    email: Joi.string().email().label("email"),
    password: passwordComplexity().label("password"),
    branch: Joi.string().label("branch"),
    address: Joi.string().required().label("address"),
    image: Joi.object(),
    documents: Joi.array().label("Documents"),
    post: Joi.string().required().label("post"),
    resgn: Joi.number().required().label("resgn"),
  });
  return schema.validate(data);
};
const validateLogin = (data) => {
  const schema = Joi.object({
    email: Joi.string().email().label("email"),
    password: passwordComplexity().label("password"),
  });
  return schema.validate(data);
};
schoolSchema.methods.generateAuthToken = function (data) {
  const token = jwt.sign({ _id: this._id }, process.env.JWTPRIVATEKEY, {
    expiresIn: "7d",
  });
  return token;
};
const School = mongoose.model("School", schoolSchema);
module.exports = { School, validate, validateLogin };
