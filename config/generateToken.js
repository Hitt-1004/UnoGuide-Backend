const jwt = require("jsonwebtoken");

const dotenv = require("dotenv");
dotenv.config();
const generateToken = (id) => {
  return jwt.sign({ id }, process.env.JWT_TOKEN, {
    expiresIn: "20d",
  });
};

const generateAuthToken = function ( id ) {
  const token = jwt.sign({ _id: id }, process.env.JWTPRIVATEKEY, {
    expiresIn: "7d",
  });
  return token;
};
module.exports = {generateToken, generateAuthToken};
