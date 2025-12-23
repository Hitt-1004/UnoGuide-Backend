const AWS = require("aws-sdk");
const multer = require("multer");

AWS.config.update({
  secretAccessKey: process.env.S3_ACCESS_SECRET,
  accessKeyId: process.env.S3_ACCESS_KEY,
  region: process.env.S3_REGION,
});

const s3 = new AWS.S3();
const BUCKET = process.env.S3_BUCKET;

const getFileStream = async (filekey, contentType) => {
  try {
    return s3.getSignedUrl("getObject", {
      Bucket: BUCKET,
      Key: filekey,

      Expires: 100,
    });
  } catch (error) {
    console.error(error);
  }
};

const deleteS3 = async (key) => {
  try {
    const params = { Bucket: BUCKET, Key: key };
    return s3.deleteObject(params).promise();
  } catch (error) {
    console.error(error);
    return error;
  }
};

const uploadS3 = async (file, key, contentType) => {
  try {
    var params = {
      Bucket: BUCKET,
      Key: key,
    };
    const exists = await s3
      .headObject(params)
      .promise()
      .then(
        () => true,
        (err) => {
          if (err.code === "NotFound") {
            console.log("Not Found :-", err);
            return false;
          }
          throw err;
        }
      );
    console.log("exists : ", exists);
    if (!exists) {
      const uploadParams = {
        Bucket: BUCKET,
        Body: file.buffer,
        Key: key,
        ContentType: contentType, //<-- this is what you need!
        ACL: "public-read",
      };
      const response = await s3.upload(uploadParams).promise();
      delete response.key;
      return response;
    } else {
      // console.log("Exiting...");
      return false;
    }
  } catch (error) {
    console.error(error);
    return error;
  }
};
module.exports = { uploadS3, getFileStream, deleteS3 };
