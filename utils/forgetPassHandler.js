const jwt = require("jsonwebtoken");
const ResetPasswordToken = require("../models/forgotPassword");

const generateResetPasswordToken = async (payload) => {
  try {
    const token = jwt.sign(
      { payload },
      process.env.FORGET_PASSWORD_TOKEN_SECRET,
      { expiresIn: "5m" }
    );
    // const resetPasswordToken = await ResetPasswordToken.findOne({email: email});
    // if(resetPasswordToken){
    //     // return res.status(200).json({ message: "Reset Password is already there please check your mail." })
    //     return updateOne({email: email},{token: token} )
    //    }

    await ResetPasswordToken({
      id: payload,
      token,
    }).save();

    return token;
  } catch (error) {
    console.error(error);
    return error;
  }
};

// check so that the reset link is valid for only one time use
const verifyResetPasswordToken = async (id) => {
  const user = await ResetPasswordToken.findOne({ id: id });
  if (!user) {
    return false;
  }
  await ResetPasswordToken.findOneAndDelete({ id: user.id });
  return true;
};

module.exports = { generateResetPasswordToken, verifyResetPasswordToken };