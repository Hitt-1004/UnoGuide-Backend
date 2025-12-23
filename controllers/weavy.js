const weavy = {};
const jwt = require("jsonwebtoken");

weavy.getJwt = async (req, res, next) => {
  try {
    const user = {
      iss: "uno-guide-token",
      sub: req.user._id,
      exp: "7d",
    };
    const weavyToken =
      // "Bearer " +
      jwt.sign({ user }, process.env.WEAVY_PRIVATE_KEY, {
        expiresIn: "7d",
      });
    res.status(200).send({ token: weavyToken });
  } catch (error) {
    console.error(error);
    res.status(500).send({ message: "Internal Server Error" });
  }
};

module.exports = weavy;
