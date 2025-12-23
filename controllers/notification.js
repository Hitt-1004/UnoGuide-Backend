const Notification = require("../models/notification");
const { Student } = require("../models/student");
const { School } = require("../models/School");
const { Teacher } = require("../models/teacher");
const { Parent } = require("../models/parent");
const HttpError = require("../models/httpError");
const mongoose = require("mongoose");

module.exports.createNotification = (type) => {
  return async (req, res, next) => {
    try {
      switch (type) {
        //  NOTIFICATION FOR TESTING::::::::::::::::::::::::::::::::::
        case "test": {
          const notification = new Notification();
          notification.receiver = "Abhay";
          notification.sender = "Aditya ";
          notification.title = `You have a new message from ${notification.sender}`;
          notification.text = "Click to view";
          notification.active = true;
          notification.type = [type];
          await notification.save();
          if (notification) {
            console.log(notification);
            res.send(notification);
          }
          //next();
          break;
        }

        // NOTIFICATION FOR MESSAGE:::::::::::::::::::::::
        case "message": {
          const notification = new Notification();
          const sender = await req.user;

          const reciever = await Student.findById(req.body.receiver_id);

          notification.receiver = reciever.firstName;
          notification.sender = sender.firstName;
          notification.title = `You have a new message from ${notification.sender}`;
          notification.text = "Click to view";
          notification.active = true;
          notification.type = [type];
          reciever.notifications.push(notification);
          await reciever.save();
          // req.flash('success', 'Created new notification!')
          // next();
          console.log(req.user.firstName); //sender.firstName)
          res.send(reciever); //sender.firstName)
          //res.send(reciever.notification)//sender.firstName)
          //res.send(sender.firstName)
          //res.send(reciever.firstName)

          break;
        }

        // NOTIFICATION FOR ACHIEVEMENT:::::::::::::::::::::::
        case "achievement": {
          const notification = new Notification();
          const sender = await Student.findById(req.user._id);
          const reciever = Student.findById(res.user._id);
          notification.receiver = reciever.firstName;
          notification.sender = sender.firstName;
          notification.title = `Congratulations you have an Achievement `;
          notification.text = "Click to view";
          notification.active = true;
          notification.type = [type];
          reciever.notifications.push(notification);
          await reciever.save();
          req.flash("success", "Created new notification!");
          next();
          break;
        }

        // NOTIFICATION FOR EXAMS FOR STUDENTS:::::::::::::::::::::::
        case "exam_student": {
          const notification = new Notification();
          const sender = await Student.findById(req.user._id);
          const reciever = Student.findById(res.user._id);
          notification.receiver = reciever.firstName;
          notification.sender = sender.firstName;
          notification.title = `Your exam has been scheduled by `;
          notification.text = "Click to view";
          notification.active = true;
          notification.type = [type];
          reciever.notifications.push(notification);
          await reciever.save();
          req.flash("success", "Created new notification!");
          next();
          break;
        }

        // NOTIFICATION FOR EXAMS FOR PARENTS:::::::::::::::::::::::
        case "exam_parent": {
          const notification = new Notification();
          const sender = await Student.findById(req.user._id);
          const reciever = Student.findById(res.user._id);
          notification.receiver = reciever.firstName;
          notification.sender = sender.firstName;
          notification.title = `  's exams of subject _ has been scheduled `;
          notification.text = "Click to view";
          notification.active = true;
          notification.type = [type];
          reciever.notifications.push(notification);
          await reciever.save();
          req.flash("success", "Created new notification!");
          next();
          break;
        }

        // NOTIFICATION CUSTOMIZE:::::::::::::::::::::::
        case "custom": {
          try {
            const schoolId = req.params.schoolId;
            const role = req.query.role;
            console.log(req.body);

            const school = await School.findById(schoolId).select("schoolName");
            let teacher;
            if (role == "teacher") {
              teacher = await Teacher.findById(req.body.teacherId).select(
                "firstName lastName"
              );
              if (!teacher) {
                console.log("User not found");
                return res.status(404).send({ message: "User not found" });
              }
            }

            //creating a session
            const session = await mongoose.startSession();
            //starting the transaction
            session.startTransaction();

            const receiverIds = req.body.receiver_info.ids;

            let sender = "";
            let sender_id = "";

            if (role === "teacher") {
              sender = `${teacher.firstName} ${teacher.lastName}`;
              sender_id = req.body.teacherId;
            } else if (role === "school") {
              sender = `${school.schoolName}`;
              sender_id = schoolId;
            }

            const notification = new Notification({
              sender: sender,
              receiver_id: receiverIds,
              sender_id: sender_id,
              title: req.body.receiver_info.title,
              text: req.body.receiver_info.text,
              active: true,
              type: [type],
            });

            //saving the newly created notification
            await notification.save({ session });

            for (const receiverId of receiverIds) {
              try {
                const receiver = await Student.findById(receiverId).session(
                  session
                );
                if (!receiver) {
                  console.log(`Receiver with ID ${receiverId} not found`);
                  continue;
                }

                //pushing the object id of notification in receiver's notification array
                receiver.notifications.push(notification._id);

                //saving the receiver
                await receiver.save({ session });
              } catch (error) {
                console.log("Error in finding the student!", error);
              }
            }

            //committing the transaction
            session.commitTransaction();

            res.status(201).send({
              message: "Notification sent successfully",
            });
            break;
          } catch (err) {
            console.error(err);
            if (!res.hendersSent)
              res.status(500).send({ message: "Something went wrong" });
          }
        }

        // NOTIFICATION FOR MEETING:::::::::::::::::::::::
        case "meeting": {
          const sender = await req.user;

          try {
            //creating a session
            const session = await mongoose.startSession();
            //starting the transaction
            session.startTransaction();

            const receivers = await Student.find({
              class: req.body.receiver_info,
            }).session(session);

            //object ids of all the receivers (students) of the notification
            let receivers_id = receivers.map((student) => student._id);

            if (receivers_id.length === 0) {
              return res
                .status(404)
                .json({ message: "No receiver found, please add receivers!" });
            }

            const notification = new Notification({
              sender: sender.firstName,
              receiver_id: receivers_id,
              title: `${sender.firstName} has created a new meeting`,
              text: "Click to view",
              active: true,
              type: [type],
            });

            // console.log(notification);

            await notification.save({ session });

            for (let i = 0; i < receivers.length; i++) {
              receivers_id.push(receivers[i]._id);
              try {
                // Pushing the notification object id to each receiver's notification array
                receivers[i].notifications.push(notification._id);

                // Saving the receiver object with updated notification array
                await receivers[i].save({ session });
              } catch (error) {
                console.log(error);
                throw new Error(
                  "Error while saving the notification or receiver"
                );
              }
            }

            //committing the transaction
            session.commitTransaction();

            // Sending a response after completing the loop
            res
              .status(201)
              .json({ message: "Notifications sent successfully" });
          } catch (error) {
            console.log(error);
            res.status(500).json({ message: "Something went wrong" });
          }

          break;
        }
      }
    } catch (error) {
      console.log(error);
      res.status(500).json({ message: "Something went wrong" });
    }
  };
};

const getAllNotifications = async (req, res) => {
  try {
    const notifications = await Notification.find(
      {},
      { title: 1, text: 1, meetingId: 1, meetingName: 1, createdAt: 1 }
    );
    res.status(200).json({ notifications });
  } catch (error) {
    console.log(error);
    return res
      .status(500)
      .json({ message: "Something went wrong, fetching the notifications!" });
  }
};

//to delete a notification using the notification id from the database
const deleteNotification = async (req, res, next) => {
  try {
    const notificationId = req.params.notificationId;
    const { schoolId } = req.body;

    //session
    const session = await mongoose.startSession();
    session.startTransaction();

    //finding the school
    const school = await School.findById(schoolId).session(session);
    if (!school) {
      return next(new HttpError("School not found", 404));
    }

    //finding the notification using the id
    const notification = await Notification.findById(notificationId).session(
      session
    );

    if (!notification) {
      return next(new HttpError("Could not find the notification!", 404));
    }

    //receiver's ids
    const receiversId = notification.receiver_id;

    //looping through each receiver ID and updating the notifications array
    for (const receiverId of receiversId) {
      // Define the conditions for each collection
      const conditions = [
        { _id: receiverId, __t: "Teacher" },
        { _id: receiverId, __t: "Student" },
        { _id: receiverId, __t: "Parent" },
      ];

      let user;

      //dynamically retrieving the appropriate model based on receiver's model
      for (const model of [Student, Teacher, Parent]) {
        user = await model.findOne({ $or: conditions }).session(session);
        if (user) {
          break;
        }
      }

      //if we don't find a receiver
      if (!user) {
        console.log(
          "Could not find the receiver with id: ",
          receiverId.toString(),
          "for the given notification!"
        );
        return next(
          new HttpError(
            "Could not find the receiver of this notification!",
            404
          )
        );
      }

      //updating the receiver's notifications array
      const updatedUserNotifications = user.notifications.filter(
        (notifId) => notifId.toString() !== notificationId.toString()
      );
      user.notifications = updatedUserNotifications;

      //saving the changes in the user
      await user.save();
    }

    //updating the school's notifications array
    const updatedSchoolNotifications = school.notifications.filter(
      (notifId) => notifId.toString() !== notificationId.toString()
    );
    school.notifications = updatedSchoolNotifications;

    //saving the changes in school
    await school.save();

    //delete the notification once all the receivers have been updated
    await Notification.findOneAndDelete({ _id: notificationId }).session(
      session
    );

    console.log(
      "Deleted the notification with id: " +
        notificationId +
        " and updated the receivers"
    );

    //committing the transaction
    await session.commitTransaction();
  } catch (error) {
    console.log(error);
    return next(new HttpError("Internal server error", 500));
  }

  //sending the response back to the client
  return res
    .status(200)
    .json({ message: "Successfully deleted the notification!" });
};

//to delete a notification for a particular user
const deleteMyNotification = async (req, res, next) => {
  try {
    //extracting data from request body by destructuring
    const { userId, role } = req.body;
    console.log(req.body);

    //extracting data from params by destructuring
    const { notificationId } = req.params;

    //searching the user
    let user;
    if (role.toLowerCase() === "school") {
      user = await School.findById(userId).select("notifications");
    } else if (role.toLowerCase() === "parent") {
      user = await Parent.findById(userId).select("notifications");
    } else if (role.toLowerCase() === "student") {
      user = await Student.findById(userId).select("notifications");
    } else if (role.toLowerCase() === "teacher") {
      user = await Teacher.findById(userId).select("notifications");
    } else {
      return next(new HttpError("Unknown role was found!", 404));
    }

    if (!user) {
      return next(new HttpError("User not found", 404));
    }

    //find the notification in the user's notification array
    let notification = user.notifications.find(
      (notifId) => notifId?.toString() === notificationId?.toString()
    );

    if (!notification) {
      return next(new HttpError("Notification not found", 404));
    }

    console.log(user.notifications);
    //if we have a valid notification, then remove it from the notifications array
    user.notifications.splice(user.notifications.indexOf(notification), 1);

    await user.save();
    console.log(user.notifications);

    return res
      .status(200)
      .json({ message: "Successfully deleted the notification!" });
  } catch (error) {
    console.log(error);
    return res.status(500).json({ message: "Internal Server Error" });
  }

  return res
    .status(200)
    .json({ message: "Successfully deleted the notification for the user!" });
};

//api to send notification to all
const sendToAll = async (req, res, next) => {
  try {
    const schoolId = req.params.schoolId;
    const role = req.query.role;

    const school = await School.findById(schoolId);

    let teacher;
    if (role == "teacher") {
      teacher = await Teacher.findById(req.body.teacherId).select(
        "firstName lastName"
      );
      if (!teacher) {
        console.log("User not found");
        return res.status(404).send({ message: "User not found" });
      }
    }

    //creating a session
    const session = await mongoose.startSession();
    //starting the transaction
    session.startTransaction();

    const receiverIds = [];

    let sender = "";
    let sender_id = "";

    if (role === "teacher") {
      sender = `${teacher.firstName} ${teacher.lastName}`;
      sender_id = req.body.teacherId;
    } else if (role === "school") {
      sender = `${school.schoolName}`;
      sender_id = schoolId;
    }

    // Get all teachers, students, and parents of the school
    const allTeachers = await Teacher.find({ _id: { $in: school.teachers } });
    const allStudents = await Student.find({ _id: { $in: school.students } });
    const allParents = await Parent.find({
      children: { $in: school.students },
    });

    // Create notification document
    const notification = new Notification({
      sender: sender,
      sender_id: sender_id,
      title: req.body.receiver_info.title,
      text: req.body.receiver_info.text,
      active: true,
      type: ["custom"],
      receiver_id: [],
    });

    school.notifications.push(notification._id);
    await school.save();

    for (const teacher of allTeachers) {
      receiverIds.push(teacher._id);
      teacher.notifications.push(notification._id);
      await teacher.save();
    }

    for (const student of allStudents) {
      receiverIds.push(student._id);
      student.notifications.push(notification._id);
      await student.save();
    }

    for (const parent of allParents) {
      receiverIds.push(parent._id);
      parent.notifications.push(notification._id);
      await parent.save();
    }

    notification.receiver_id = receiverIds;
    await notification.save();

    res.status(201).send({
      message: "Notification sent successfully",
    });
  } catch (err) {
    console.error(err);
    if (!res.headersSent)
      res.status(500).send({ message: "Something went wrong" });
  }
};

module.exports.sendToAll = sendToAll;
module.exports.getAllNotifications = getAllNotifications;
module.exports.deleteNotification = deleteNotification;
module.exports.deleteMyNotification = deleteMyNotification;
