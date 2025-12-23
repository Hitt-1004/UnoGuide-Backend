const express = require("express");
const router = express.Router();
const {
  getImages,
  addImage,
  deleteImage,
  addVideo,
} = require("../controllers/image");

router.get("/getImage", getImages);
router.post("/addImage", addImage);
router.delete("/deleteImage", deleteImage);
router.post("/addVideo", addVideo);

module.exports = router;
