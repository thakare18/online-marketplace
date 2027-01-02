require('dotenv').config({ path: require('path').join(__dirname, '../.env'), quiet: true });
const email = require('../src/email');
(async () => {
    let transporter;
    try {
        transporter = email.getTransporter();
        await transporter.verify();
        console.log(email.provider() === 'brevo' ? 'Brevo sandbox accepted the request. No email delivered.' : 'SMTP authentication verified. No email sent.');
    } catch (error) {
        console.error(email.provider(), 'verification failed:', error.code || 'CONFIGURATION', error.message.includes('invalid_grant') ? 'invalid_grant - renew Gmail authorization or set EMAIL_APP_PASSWORD' : error.responseCode || '');
        process.exitCode = 1;
    } finally { transporter?.close?.(); }
})();
