require('dotenv').config({ path: require('path').join(__dirname, '.env') });
const app = require('./src/app');

const PORT = process.env.PORT || 3006;

const uri = process.env.MONGO_URL || process.env.MONGO_URI;
if (!uri || !process.env.JWT_SECRET || !process.env.RABBIT_URL) {
    throw new Error('Set MONGO_URL, JWT_SECRET and RABBIT_URL in notification/.env');
}
async function connectDatabase() {
    try {
        await require('mongoose').connect(uri);
    } catch {
        console.error('Notification database unavailable, retrying in 5 seconds');
        setTimeout(connectDatabase, 5000).unref();
    }
}
connectDatabase();
const server = app.listen(PORT, () => {
    console.log(`Notification service is running on port ${PORT}`);
});

// ─── Graceful Shutdown ───────────────────────────────────────────────────────
const shutdown = async () => {
    console.log('[Notification] Shutting down gracefully...');
    server.close(() => {
        process.exit(0);
    });
    setTimeout(() => process.exit(1), 10000).unref();
};

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

process.on('unhandledRejection', (reason) => {
    console.error('[Notification] Unhandled Promise Rejection:', reason);
});

process.on('uncaughtException', (err) => {
    console.error('[Notification] Uncaught Exception:', err.message);
});

module.exports = { app, server };