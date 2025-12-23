const mongoose = require("mongoose");


const resetPasswordToken = new mongoose.Schema({
    id: mongoose.Types.ObjectId,                       
    token: String,
    });

module.exports=mongoose.model('ResetPasswordToken', resetPasswordToken);