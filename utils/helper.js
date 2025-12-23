const HttpError = require("../models/httpError");
const { deleteS3 } = require("../controllers/aws");
const mongoose = require("mongoose");

async function deleteS3File(key, next) {
  try {
    if (key) await deleteS3(key);
  } catch (error) {
    console.log("Error in deleting the document/image:", error);
    next(
      new HttpError(
        "Something went wrong while deleting the document/image.",
        500
      )
    );
  }
}

const requestBodyValidate = (idList, next) => {
  try {
    for (let id of idList) {
      if (!id) {
        continue;
      }
      const isValidObjectId = mongoose.Types.ObjectId.isValid(id);
      const isStringObjectId = typeof id === "string" && id.length === 24;

      if (!isValidObjectId && !isStringObjectId) {
        console.error("Invalid ID provided!");
        next(new HttpError("Invalid ID", 400));
      }
    }
  } catch (error) {
    console.error(error);
  }
};

module.exports.deleteS3File = deleteS3File;
module.exports.requestBodyValidate = requestBodyValidate;
