const mongoose = require("mongoose");
const passwordComplexity = require("joi-password-complexity");
const Joi = require("joi");
const jwt = require("jsonwebtoken");
const { studentSchema } = require("./student");

const parentSchema = mongoose.Schema({
  firstName: String,
  lastName: String,
  image: Object,
  email: String,
  password: String,
  schoolName:String,
  children: [{ type: mongoose.Types.ObjectId, ref: "Student" }],
  notifications: Array,
  is2FA : {
    type: Boolean,
    default: false,
  }
});

parentSchema.methods.generateAuthToken = function (data) {
  const token = jwt.sign({ _id: this._id }, process.env.JWTPRIVATEKEY, {
    expiresIn: "7d",
  });
  return token;
};

const validateParent = (data) => {
  const schema = Joi.object({
    firstName: Joi.string().label("firstName"),
    lastName: Joi.string().label("lastName"),
    image: Joi.object().label("Image"),
    email: Joi.string().email().label("Email"),
    children: Joi.array().label("children"),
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

module.exports = {
  Parent: mongoose.model("Parent", parentSchema),
  validateParent,
  validateLogin,
};


