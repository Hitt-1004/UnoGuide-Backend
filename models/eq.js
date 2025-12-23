const mongoose = require("mongoose");
const Joi = require("joi");

const eqSchema = mongoose.Schema({
    category: String,
    stress: Array,
    motivation: Array,
    empathy: Array,
    selfAwareness: Array,
    hope: Array,
    compassion: Array
})

const Eq = mongoose.model("Eq", eqSchema)

const validateEq = (data) => {
    const schema = Joi.object({
        category: Joi.string().label("Category"),
        stress: Joi.array().label("Stress"),
        motivation: Joi.array().label("Motivation"),
        empathy: Joi.array().label("Empathy"),
        selfAwareness: Joi.array().label("SelfAwareness"),
        hope: Joi.array().label("Hope"),
        compassion: Joi.array().label("Compassion"),
    });
    return schema.validate(data);
};

module.exports = { Eq, validateEq }