const mongoose = require("mongoose");
const { studentSchema } = require("./student");
const Joi = require("joi");
const classSchema = mongoose.Schema({
  grade: Number,
  div: String,
  stream: String,
  school: { type: mongoose.Types.ObjectId, ref: "School" },
  students: [{ type: mongoose.Types.ObjectId, ref: "Student" }],
  subjects: [{ type: mongoose.Types.ObjectId, ref: "Subject" }],
  classTeacher: { type: mongoose.Types.ObjectId, ref: "Teacher" },
  teachers: [{ type: mongoose.Types.ObjectId, ref: "Teacher" }],
});

const validateClass = (data) => {
  const schema = Joi.object({
    grade: Joi.number().label("Grade"),
    div: Joi.string().label("Division"),
    stream: Joi.string().label("stream"),
    school: Joi.string().label("School"),
    subjects: Joi.array().label("subjects"),
  });
  return schema.validate(data);
};

module.exports = {
  Class: mongoose.model("Class", classSchema),
  classSchema: classSchema,
  validateClass,
};
