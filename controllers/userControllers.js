const asyncHandler = require("express-async-handler");
const User = require("../models/userModal");
const generateToken = require("../config/generateToken");

const registerUser = asyncHandler(async (req, res) => {
  console.log(req.body);
  const { name, email, password, pic, school } = req.body;

  if (!name || !email || !password) {
    throw new Error("Please Enter all the Feilds");
  }

  const userExists = await User.findOne({ email });

  if (userExists) {
    throw new Error("User already exists");
  }

  const user = await User.create({
    name,
    email,
    password,
    pic,
    school,
  });

  if (user) {
    res.status(201).json({
      _id: user._id,
      name: user.name,
      email: user.email,
      pic: user.pic,
      school: user.school,
      token: generateToken(user._id),
    });
  } else {
    res.status(400);
    throw new Error("Failed to create a user");
  }
});

const changePassword = asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  console.log(req.body);
  if (!email || !password) {
    throw new Error("Please send all the details");
  }
  const user = await User.findOne({ email });
  if (!user) {
    throw new Error("User not found");
  }
  user.password = password;
  await user.save();
  res.json("Password updation successful");
});

const authUser = asyncHandler(async (req, res) => {
  console.log(req.body);
  const { email } = req.body;

  const user = await User.findOne({ email });

  if (user) {
    res.json({
      _id: user._id,
      name: user.name,
      email: user.email,
      pic: user.pic,
      school: user.school ? user.school : "",
      token: generateToken(user._id),
    });
  } else {
    throw new Error("Invalid UserName or Password");
  }
});

const allUsers = asyncHandler(async (req, res) => {
  // console.log(req.query);
  const keyword = req.query.search
    ? {
        $or: [
          { name: { $regex: req.query.search, $options: "i" } },
          { email: { $regex: req.query.search, $options: "i" } },
        ],
      }
    : {};
  // console.log(req.user);
  const users = await User.find(keyword).find({
    _id: { $ne: req.user._id },
    school: { $eq: req.user.school },
  });
  res.json(users);
});
module.exports = { registerUser, authUser, allUsers, changePassword };
