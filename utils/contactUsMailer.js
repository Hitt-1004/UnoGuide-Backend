const nodemailer = require("nodemailer");

const sendContactDetailsByEmail = async ({fName, lName, message, email, phone}) => {
  try {

    const transporter = nodemailer.createTransport({
      host: 'smtp.zoho.in',
      port: 465,
      secure: true,
      tls: {
          rejectUnauthorized: false,
        },
      auth : {
          user : process.env.USER,
          pass : process.env.PASS,
      },
    });

    await transporter.sendMail({
      from :`"Uno-Guide📚" <${process.env.SENDER}>` ,
      to: process.env.USER, 
      subject: "Contact Form Submission",
      html: `
            <div style="max-width: 80%; margin: auto; padding-top: 20px">
                <h4>First Name : ${fName} </h4>
                <h4>Last Name : ${lName} </h4>
                <h4> Email : ${email} </h4> 
                <h4> Phone : ${phone} </h4>
                <p> <span><b>Message : </b></span>${message}</p>
            </div>
            `,
    });
    console.log("Contact details sent successfully");
    return 1;
  } catch (err) {
    console.log("Email not sent!");
    console.log(err);
    return err;
  }
};

module.exports = { sendContactDetailsByEmail };
