const nodemailer = require('nodemailer');

const sendResetPasswordByEmail =  async ( email, link ) => {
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
            subject : "Reset Password", 
            html : `
            <div style="font-family: Helvetica,Arial,sans-serif;min-width:1000px;overflow:auto;line-height:2">
            <div style="margin:40px auto;width:90%;padding:20px 0">
              <div style="border-bottom:2px solid #eee">
                <a href="" style="font-size:1.4em;color: #00466a;text-decoration:none;font-weight:600">Uno-Guide📚</a>
              </div>
              <p style="font-size:1.1em">Hi,</p>
              <p>You received this E-mail in response to your request to reset your password.</p>
              <p>Click the button below to reset your password.</p>
              <a style="background: #00466a;margin: 0 auto;width: max-content;padding: 12px;color: #fff;border-radius: 4px; text-decoration: none;" target="_" href="${link}">Reset Password</a>
              <p>If the above button doesn't work, you can reset your password by clicking the following link : <a target="_" href="${link}">Reset Password</a></p>
              <p>If you did not make this request, please ignore.</p>
                <p style="font-size:0.9em;">Regards,<br />Uno-Guide</p>
              <hr style="border:none;border-top:2px solid #eee" />
              <div style="float:right;padding:8px 0;color:#aaa;font-size:0.8em;line-height:1;font-weight:300">
              </div>
            </div>
          </div>
            `
        });
        console.log("Reset password link sent successfully");
        return 1;
    } catch (err) {
        console.log("Reset password link not sent!");
        console.log(err);
        return err;
    }
}

module.exports = { sendResetPasswordByEmail }
  