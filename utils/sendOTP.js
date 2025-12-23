const nodemailer = require('nodemailer');

const sendLoginOTPByEmail =  async ( email, OTP ) => {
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
            to :   email,
            subject : "Login Request OTP", 
            html : `
            <div style="font-family: Helvetica,Arial,sans-serif;min-width:1000px;overflow:auto;line-height:2">
            <div style="margin:40px auto;width:90%;padding:20px 0">
              <div style="border-bottom:2px solid #eee">
                <a href="" style="font-size:1.4em;color: #00466a;text-decoration:none;font-weight:600">Uno-Guide📚</a>
              </div>
              <p style="font-size:1.1em">Hi,</p>
              <p>The OTP to login into your Uno-Guide account.</p>
              <p style="background: #00466a;margin: 0px; width: max-content;padding: 12px;color: #fff;border-radius: 4px;">${OTP}</p>
              <p>This OTP is valid for 3 minutes.</p>
              <p>If you did not make this request, please ignore.</p>
                <p style="font-size:0.9em;">Regards,<br />Uno-Guide</p>
              <hr style="border:none;border-top:2px solid #eee" />
              <div style="float:right;padding:8px 0;color:#aaa;font-size:0.8em;line-height:1;font-weight:300">
              </div>
            </div>
          </div>
            `
        });
        console.log("OTP sent successfully");
        return 1;
    } catch (err) {
        console.log("OTP not sent!");
        console.log(err);
        return err;
    }
}

module.exports = { sendLoginOTPByEmail }