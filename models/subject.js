const mongoose = require("mongoose");
const Joi = require("joi");
const subjectSchema = mongoose.Schema({
  name: String,
  grade: Number,
  div: String,
  stream: String,
  school: { type: mongoose.Types.ObjectId, ref: "School" },
  subSubjects: [{ type: mongoose.Types.ObjectId, ref: "Subject" }],
  public: {
    type: Boolean,
    default: false
  },
  image: Object,
  notes: Array,
  qa: Array,
  activity: Array,
  game: Array,
  recClass: Array,
  animatedVideo: Array,
  lessons: Array,
  assignments: Array,
  minutes: Number,
  noOfStudents: Number,
  complete: {
    type: Number,
    min: 0,
    max: 100,
  },
  status: {
    teacherId: {
      type: String,
      default:null
    },
    isSelected: {
      type: Boolean,
      default: false
    },
  },
  subject_work: { type: mongoose.Types.ObjectId, ref: "SubProgress" },
});
const validateSubject = (data) => {
  const schema = Joi.object({
    name: Joi.string().label("SubjectName"),
    school: Joi.string().label("SchoolEmail"),
    grade: Joi.number().label("Grade"),
    image: Joi.object().label("ImageURL"),
    subSubjects: Joi.array().label("Array of SubSubjects"),
    stream: Joi.string().label("stream"),
    div: Joi.string().label("div"),
    status: Joi.object().label("status"),
  });
  return schema.validate(data);
};
module.exports = {
  Subject: mongoose.model("Subject", subjectSchema),
  subjectSchema: subjectSchema,
  validateSubject,
};
