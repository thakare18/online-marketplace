const nodemailer = require('nodemailer');
let customTransporter;
let defaultTransporter;
function provider() {
    return process.env.MAIL_PROVIDER || (process.env.BREVO_API_KEY ? 'brevo' : 'smtp');
}

function brevoTransport() {
    async function sendMail({ to, subject, text, html }, sandbox = false) {
        const response = await fetch('https://api.brevo.com/v3/smtp/email', {
            method: 'POST',
            redirect: 'error',
            signal: AbortSignal.timeout(15000),
            headers: {
                'api-key': process.env.BREVO_API_KEY,
                'Content-Type': 'application/json',
                Accept: 'application/json',
            },
            body: JSON.stringify({
                sender: { name: 'Marketplace Notifications', email: process.env.BREVO_SENDER_EMAIL },
                to: [{ email: to }], subject, textContent: text, htmlContent: html,
                ...(sandbox && { headers: { 'X-Sib-Sandbox': 'drop' } }),
            }),
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok || !data.messageId) {
            const error = new Error('Brevo request failed (' + response.status + ')');
            error.code = 'BREVO_' + response.status;
            throw error;
        }
        return { messageId: data.messageId };
    }
    return {
        sendMail,
        verify: () => sendMail({
            to: process.env.BREVO_SENDER_EMAIL, subject: 'Marketplace sandbox', text: 'Configuration check',
        }, true),
    };
}

function isConfigured() {
    if (customTransporter) return true;
    if (provider() === 'brevo') return Boolean(process.env.BREVO_API_KEY && process.env.BREVO_SENDER_EMAIL);
    if (provider() !== 'smtp') return false;
    if (process.env.SMTP_HOST) return Boolean(process.env.EMAIL_FROM || process.env.EMAIL_USER || process.env.SMTP_USER)
        && (!process.env.SMTP_USER || Boolean(process.env.SMTP_PASS));
    return Boolean(process.env.EMAIL_USER && (process.env.EMAIL_APP_PASSWORD ||
        (process.env.CLIENT_ID && process.env.CLIENT_SECRET && process.env.REFRESH_TOKEN)));
}
function getTransporter() {
    if (customTransporter) return customTransporter;
    if (!isConfigured()) throw new Error('Missing email provider settings');
    if (defaultTransporter) return defaultTransporter;
    if (provider() === 'brevo') return brevoTransport();
    const options = { connectionTimeout: 10000, greetingTimeout: 10000, socketTimeout: 20000 };
    if (process.env.SMTP_HOST) {
        options.host = process.env.SMTP_HOST;
        options.port = Number(process.env.SMTP_PORT || 587);
        options.secure = process.env.SMTP_SECURE === 'true' || options.port === 465;
        if (process.env.SMTP_USER) options.auth = { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS };
    } else {
        options.service = 'gmail';
        options.auth = process.env.EMAIL_APP_PASSWORD
            ? { user: process.env.EMAIL_USER, pass: process.env.EMAIL_APP_PASSWORD }
            : { type: 'OAuth2', user: process.env.EMAIL_USER, clientId: process.env.CLIENT_ID,
                clientSecret: process.env.CLIENT_SECRET, refreshToken: process.env.REFRESH_TOKEN };
    }
    defaultTransporter = nodemailer.createTransport(options);
    return defaultTransporter;
}
async function sendEmail(to, subject, text, html) {
    try {
        if (!to) throw new Error('Recipient email is required');
        const info = await getTransporter().sendMail({
            from: process.env.EMAIL_FROM || `"Marketplace Notifications" <${process.env.EMAIL_USER || process.env.SMTP_USER}>`,
            to, subject, text, html,
        });
        if (info.rejected?.length && !info.accepted?.length) throw new Error('SMTP rejected the recipient');
        return { success: true, messageId: info.messageId };
    } catch (error) { return { success: false, error: error.message }; }
}
module.exports = sendEmail;
module.exports.sendEmail = sendEmail;
module.exports.isConfigured = isConfigured;
module.exports.provider = provider;
module.exports.getTransporter = getTransporter;
module.exports.setTransporter = (value) => { customTransporter = value; defaultTransporter?.close(); defaultTransporter = null; };
