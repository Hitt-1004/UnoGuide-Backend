const express = require("express");
const {
  registerUser,
  authUser,
  allUsers,
  changePassword,
} = require("../controllers/userControllers");
const jwt = require("jsonwebtoken");
const User = require("../models/userModal");
const asyncHandler = require("express-async-handler");
const dotenv = require("dotenv");
dotenv.config();

const protect = asyncHandler(async (req, res, next) => {
  let token;
  if (
    req.headers.authorization &&
    req.headers.authorization.startsWith("Bearer")
  ) {
    try {
      token = req.headers.authorization.split(" ")[1];
      const decoded = jwt.verify(token, process.env.JWT_TOKEN);

      req.user = await User.findById(decoded.id).select("-password");

      next();
    } catch (error) {
      res.status(401);
      throw new Error("Not Authorized,token failed");
    }
  } else {
    res.status(401);
    throw new Error("Not Authorized,token failed");
  }
});

const router = express.Router();

router.route("/").post(registerUser).get(protect, allUsers);
router.patch("/change-password", changePassword);

router.post("/login", authUser);

module.exports = router;
