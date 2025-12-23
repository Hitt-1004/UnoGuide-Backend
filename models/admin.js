const mongoose = require("mongoose");
const passwordComplexity = require("joi-password-complexity");
const Joi = require("joi");
const jwt = require("jsonwebtoken");


const adminSchema = mongoose.Schema({
  firstName: String,
  lastName: String,
  email: {
    type: String,
    required: true,
    trim: true
  },
  password: String,
  is2FA : {
    type: Boolean,
    default: false,
  }
});
adminSchema.methods.generateAuthToken = function (data) {
  const token = jwt.sign({ _id: this._id }, process.env.JWTPRIVATEKEY, {
    expiresIn: "7d",
  });
  return token;
};
const validateSignup = (data) => {
  const schema = Joi.object({
    firstName: Joi.string().required().label("firstName"),
    lastName: Joi.string().required().label("lastName"),
    email: Joi.string().email().required().label("email"),
    password: passwordComplexity().label("password"),
    is2FA: Joi.boolean().label("is2FA"),

  });
  return schema.validate(data);
};
const validateLogin = (data) => {
  const schema = Joi.object({
    email: Joi.string().email().required().label("email"),
    password: passwordComplexity().label("password"),
  });
  return schema.validate(data);
};
const Admin = mongoose.model("Admin", adminSchema);

module.exports = { Admin, validateSignup, validateLogin };

