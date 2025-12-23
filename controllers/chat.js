const StreamChat = require('stream-chat').StreamChat;
const {connect}  = require("getstream");
// instantiate your stream client using the API key and secret
// the secret is only used server side and gives you full access to the API
const chat = {};

chat.streamToken = async (req, res, next) => {
    try {
        const userId = req.user.id;
        // console.log(userId);
        const client = StreamChat.getInstance(process.env.STREAM_API_KEY, process.env.STREAM_API_SECRET);
        // you can still use new StreamChat('api_key', 'api_secret');

        // generate a token for the user with id 'john'
        const token = serverClient.createToken(userId);
        // console.log(token);
        if (!token) {
            res.status(404).send("No user found");
        }

        res.status(200).json({ payload: token })

    } catch (e) {
        console.log(e);
        res.status(500).send({ message: "Internal Server Error" });
    }
}
// next, hand this token to the client in your in your login or registration response
chat.upsertUser = async (req, res, next) => {
    try {
        const userId = req.user.id;
        console.log(userId)
        const serverClient = StreamChat.getInstance(process.env.STREAM_API_KEY, process.env.STREAM_API_SECRET);

        const response = await serverClient.upsertUsers([{
            id: userId,
            role: 'anonymous',
        }]);

        if (!response) {
            res.status(400).send("No user found")
        }

        res.status(200).send("User updated successfully");
    } catch (e) {
        console.log(e);
        res.status(500).send({ message: "Internal Server Error" });
    }
}

module.exports = chat;