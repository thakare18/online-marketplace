const amqplib = require('amqplib');

let channel, connection;

async function connect() {
    if (connection) return connection;
    try {
        connection = await amqplib.connect(process.env.RABBIT_URL);
        console.log('[Notification Broker] Connected to RabbitMQ');
        channel = await connection.createChannel();
        await channel.prefetch(5);
        channel.on('error', () => console.warn('[Notification Broker] Channel failed'));
        const current = connection;
        channel.on('close', () => current.close().catch(() => {}));

        connection.on('close', () => {
            console.warn('[Notification Broker] RabbitMQ connection closed');
            connection = null;
            channel = null;
        });

        connection.on('error', (err) => {
            console.error('[Notification Broker] RabbitMQ connection error:', err.message);
            connection = null;
            channel = null;
        });

        return connection;
    } catch (error) {
        console.error('[Notification Broker] RabbitMQ connection failed:', error.code || 'check RABBIT_URL');
        connection = null;
        channel = null;
    }
}

async function publishToQueue(queueName, data = {}) {
    try {
        if (!channel || !connection) await connect();
        if (!channel) {
            console.warn(`[Notification Broker] Cannot publish to ${queueName}: RabbitMQ not connected`);
            return;
        }
        await channel.assertQueue(queueName, { durable: true });
        channel.sendToQueue(queueName, Buffer.from(JSON.stringify(data)));
        console.log(`[Notification Broker] Message sent to queue: ${queueName}`);
    } catch (error) {
        console.error('[Notification Broker] Error publishing to queue:', error.message);
        channel = null;
    }
}

/**
 * Subscribe to a queue.
 * Defensive: malformed messages are nacked, not requeued — prevents poison pills.
 * The `data` field of a standardized payload is unwrapped for backward compat.
 */
async function subscribeToQueue(queueName, callback) {
    try {
        if (!channel || !connection) await connect();
        if (!channel) {
            console.warn(`[Notification Broker] Cannot subscribe to ${queueName}: RabbitMQ not connected`);
            return;
        }
        await channel.assertQueue(queueName, { durable: true });

        const consumer = channel;
        await consumer.consume(queueName, async (msg) => {
            if (msg === null) return;
            try {
                const raw = JSON.parse(msg.content.toString());
                // Support both standardized {event, version, data} and legacy flat payloads
                const message = (raw && typeof raw === 'object' && raw.data !== undefined)
                    ? raw.data
                    : raw;
                await callback(message, raw);
                consumer.ack(msg);
            } catch (err) {
                console.error(`[Notification Broker] Error processing message from ${queueName}:`, err.message);
                const retry = !(err instanceof SyntaxError) && !['ValidationError', 'CastError', 'TypeError'].includes(err.name);
                if (retry) {
                    await new Promise(resolve => setTimeout(resolve, 2000));
                }
                try { consumer.nack(msg, false, retry); } catch (_) {}
            }
        });
    } catch (error) {
        throw error;
    }
}

module.exports = {
    connect,
    publishToQueue,
    subscribeToQueue,
};
