const express = require("express");
const dotenv = require("dotenv");
dotenv.config();
const app = express();
const cors = require("cors");
const mongoose = require("mongoose");
const useImageRoute = require("./routes/image");
const teacherRoutes = require("./routes/teacher");
const student = require("./routes/student");
const admin = require("./routes/admin");
const parent = require("./routes/parent");
const school = require("./routes/school");
const notification = require("./routes/notification");
const events = require("./routes/events");
const userRoutes = require("./routes/userRoutes");
const chatRoutes = require("./routes/chatRoutes");
const messageRoutes = require("./routes/messageRoutes");
const classRoutes = require("./routes/class");
const HttpError = require("./models/httpError");
// const { notFound, errorHandler } = require("./Middleware/ErrorHandler");

const PORT = process.env.PORT || 8000;

const server = app.listen(PORT, async () => {
  try {
    mongoose.connect(
      process.env.MONGO_URL,
      {
        useNewUrlParser: true,
      },
      () => {
        console.log("Connected to db");
        console.log(`Server running at port ${PORT}`);
      }
    );
  } catch (error) {
    console.log(error);
  }
});

require("./strategy/JwtStrategy");

const corsOptions = {
  origin: "*",
};
app.use(express.json({ limit: "30mb", extended: true }));
app.use(express.urlencoded({ limit: "30mb", extended: true }));
app.use(cors(corsOptions)); 
// {* All the routes here *}

app.use("/api/image", useImageRoute);
app.use("/teacher", teacherRoutes);
app.use("/admin", admin);
app.use("/student", student);
app.use("/parent", parent);
app.use("/school", school);
app.use("/notification", notification);
app.use("/class", classRoutes);
app.use("", events);

//chat routes
app.use("/api/user", userRoutes);
app.use("/api/chat", chatRoutes);
app.use("/api/message", messageRoutes);

// app.use(notFound);

app.get("/", (req, res) => {
  res.send(`API is running`);
});

app.use((req, res, next) => {
  const error = new HttpError("Could not find this route!", 404);
  throw error;
});

app.use((error, req, res, next) => {
  if (res.headerSent) {
    return next(error);
  }
  res.status(error.code || 500);
  res.json({ message: error.message || "An unknow error occured!" });
});

const io = require("socket.io")(server, {
  pingTimeout: 60000,
  cors: {
    origin: process.env.FRONTEND_URL,
  },
});

io.on("connection", (socket) => {
  console.log("Connected to socket io");

  socket.on("setup", (userData) => {
    socket.join(userData._id);
    socket.emit("connected");
  });

  socket.on("join chat", (room) => {
    socket.join(room);
    console.log(`User Joined Room: ${room}`);
  });

  socket.on("typing", (room) => socket.in(room).emit("typing"));
  socket.on("stop typing", (room) => socket.in(room).emit("stop typing"));

  socket.on("new message", (newMessageReceived) => {
    var chat = newMessageReceived.chat;

    if (!chat.users) return console.log("chat.users not defined");

    chat.users.forEach((user) => {
      if (user._id == newMessageReceived.sender._id) {
        return;
      }
      socket.in(user._id).emit("message received", newMessageReceived);
    });
    socket.off("setup", () => {
      consol.log("User Disconneted");
      socket.leave(userData._id);
    });
  });
});
