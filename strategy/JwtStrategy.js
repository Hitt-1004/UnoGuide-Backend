const passport = require("passport");
const { Admin } = require("../models/admin");
const { Parent } = require("../models/parent");
const { School } = require("../models/School");
const { Student } = require("../models/student");
const { Teacher } = require("../models/teacher");

const JwtStrategy = require("passport-jwt").Strategy,
  ExtractJwt = require("passport-jwt").ExtractJwt;
  console.log(process.env.JWTPRIVATEKEY)
var opts = {
  jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
  secretOrKey: process.env.JWTPRIVATEKEY,
};
passport.use(
  "student",
  new JwtStrategy(opts, async (jwt_payload, done) => {
    try {
      console.log(jwt_payload);

      const student = await Student.findOne({
        _id: jwt_payload._id,
      });
      if (student) {
        return done(null, student);
      } else {
        return done(null, false);
        // or you could create a new account
      }
    } catch (error) {
      console.log(error);
      return done(error, false);
    }
  })
);
passport.use(
  "admin",
  new JwtStrategy(opts, async (jwt_payload, done) => {
    try {
      //console.log("In admin");
      const admin = await Admin.findOne({
        _id: jwt_payload._id,
      });
      if (admin) {
        delete admin.password;
        return done(null, admin);
      } else {
        return done(null, false);
        // or you could create a new account
      }
    } catch (error) {
      return done(error, false);
    }
  })
);

passport.use(
  "teacher",
  new JwtStrategy(opts, async (jwt_payload, done) => {
    try {
      const teacher = await Teacher.findOne({
        _id: jwt_payload._id,
      });
      if (teacher) {
        delete teacher.password;
        return done(null, teacher);
      } else {
        return done(null, false);
        // or you could create a new account
      }
    } catch (error) {
      return done(error, false);
    }
  })
);

passport.use(
  "parent",
  new JwtStrategy(opts, async (jwt_payload, done) => {
    try {
      const parent = await Parent.findOne({
        _id: jwt_payload._id,
      });
      if (parent) {
        delete parent.password;
        return done(null, parent);
      } else {
        return done(null, false);
        // or you could create a new account
      }
    } catch (error) {
      return done(error, false);
    }
  })
);
passport.use(
  "school",
  new JwtStrategy(opts, async (jwt_payload, done) => {
    try {
      const school = await School.findOne({
        _id: jwt_payload._id,
      });
      if (school) {
        delete school.password;
        return done(null, school);
      } else {
        return done(null, false);
        // or you could create a new account
      }
    } catch (error) {
      return done(error, false);
    }
  })
);

module.exports = passport;
