const { subscribeToQueue } = require('./broker');
const sendEmail = require('../email');
const templates = require('../templates/templates');
const Notification = require('../models/notification.model');
const mongoose = require('mongoose');

const inFlight = new Map();
async function sendNotificationSafely({ eventName, data, rawEnvelope, getTemplate, defaultRecipient }) {
    if (!data || typeof data !== 'object' || Array.isArray(data)) return;
    const recipient = data.email || defaultRecipient;
    if (!recipient) return;
    const eventId = rawEnvelope?.id || rawEnvelope?.eventId ||
        `${eventName}_${data.paymentId || data.transactionId || data.orderId || data.productId || data.id || recipient}_${data.newStatus || data.status || ''}`;
    const deliveryKey = JSON.stringify([eventName, String(eventId), recipient]);
    if (inFlight.has(deliveryKey)) return inFlight.get(deliveryKey);
    const work = (async () => {
        if (mongoose.connection.readyState !== 1) throw new Error('Notification database unavailable');
        const { subject, text, html } = getTemplate(data);
        const record = await Notification.findOneAndUpdate({ deliveryKey }, { $setOnInsert: {
            deliveryKey, eventId, recipient, channel: 'IN_APP', event: eventName,
            subject, body: text, status: 'SKIPPED',
            metadata: { orderId: data.orderId, paymentId: data.paymentId },
        } }, { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true });
        if (record.status === 'SENT') return;
        if (process.env.INBOX_ONLY === 'true') {
            await Notification.updateOne({ _id: record._id }, { $set: { status: 'SENT', error: null } });
            return;
        }
        const result = await sendEmail(recipient, subject, text, html);
        await Notification.updateOne({ _id: record._id }, { $set: {
            channel: 'EMAIL', status: result.success ? 'SENT' : 'FAILED', error: result.error || null,
        } });
        if (!result.success) console.warn('[Notification] Email delivery failed for', eventName);
    })();
    inFlight.set(deliveryKey, work);
    try { await work; } finally { inFlight.delete(deliveryKey); }
}

/**
 * Register all notification event listeners.
 */
module.exports = async function registerListeners() {
    const subscriptions = [];
    const subscribe = (...args) => subscriptions.push(subscribeToQueue(...args));
    // ─── AUTH EVENTS ──────────────────────────────────────────────────────────
    subscribe('AUTH_NOTIFICATION.USER_CREATED', async (data, raw) => {
        await sendNotificationSafely({
            eventName: 'user.created',
            data,
            rawEnvelope: raw,
            getTemplate: (d) => templates.userCreated(d),
            defaultRecipient: data?.email,
        });
    });

    // ─── PAYMENT EVENTS ───────────────────────────────────────────────────────
    subscribe('PAYMENT_NOTIFICATION.PAYMENT_INITIATED', async (data, raw) => {
        await sendNotificationSafely({
            eventName: 'payment.initiated',
            data,
            rawEnvelope: raw,
            getTemplate: (d) => templates.paymentInitiated(d),
            defaultRecipient: data?.email,
        });
    });

    subscribe('PAYMENT_NOTIFICATION.PAYMENT_COMPLETED', async (data, raw) => {
        await sendNotificationSafely({
            eventName: 'payment.completed',
            data,
            rawEnvelope: raw,
            getTemplate: (d) => templates.paymentCompleted(d),
            defaultRecipient: data?.email,
        });
    });

    subscribe('PAYMENT_NOTIFICATION.PAYMENT_FAILED', async (data, raw) => {
        await sendNotificationSafely({
            eventName: 'payment.failed',
            data,
            rawEnvelope: raw,
            getTemplate: (d) => templates.paymentFailed(d),
            defaultRecipient: data?.email,
        });
    });

    subscribe('PAYMENT_NOTIFICATION.PAYMENT_REFUNDED', async (data, raw) => {
        await sendNotificationSafely({
            eventName: 'payment.refunded',
            data,
            rawEnvelope: raw,
            getTemplate: (d) => templates.paymentRefunded(d),
            defaultRecipient: data?.email,
        });
    });

    // ─── PRODUCT EVENTS ───────────────────────────────────────────────────────
    subscribe('PRODUCT_NOTIFICATION.PRODUCT_CREATED', async (data, raw) => {
        await sendNotificationSafely({
            eventName: 'product.created',
            data,
            rawEnvelope: raw,
            getTemplate: (d) => templates.productCreated(d),
            defaultRecipient: data?.email,
        });
    });

    // ─── ORDER EVENTS ─────────────────────────────────────────────────────────
    subscribe('ORDER_NOTIFICATION.ORDER_CREATED', async (data, raw) => {
        await sendNotificationSafely({
            eventName: 'order.created',
            data,
            rawEnvelope: raw,
            getTemplate: (d) => templates.orderCreated(d),
            defaultRecipient: data?.email,
        });
    });

    subscribe('order.cancelled', async (data, raw) => {
        await sendNotificationSafely({
            eventName: 'order.cancelled',
            data,
            rawEnvelope: raw,
            getTemplate: (d) => templates.orderCancelled(d),
            defaultRecipient: data?.email,
        });
    });

    subscribe('ORDER_NOTIFICATION.ORDER_CANCELLED', async (data, raw) => {
        await sendNotificationSafely({
            eventName: 'order.cancelled',
            data,
            rawEnvelope: raw,
            getTemplate: (d) => templates.orderCancelled(d),
            defaultRecipient: data?.email,
        });
    });

    subscribe('order.status_updated', async (data, raw) => {
        const status = data?.newStatus;
        let templateFn = (d) => templates.genericNotification(`Order status updated to ${status}`, d);

        if (status === 'CONFIRMED') templateFn = (d) => templates.orderConfirmed(d);
        else if (status === 'SHIPPED') templateFn = (d) => templates.orderShipped(d);
        else if (status === 'DELIVERED') templateFn = (d) => templates.orderDelivered(d);
        else if (status === 'CANCELLED') templateFn = (d) => templates.orderCancelled(d);

        await sendNotificationSafely({
            eventName: `order.${String(status).toLowerCase()}`,
            data,
            rawEnvelope: raw,
            getTemplate: templateFn,
            defaultRecipient: data?.email,
        });
    });

    await Promise.all(subscriptions);
    console.log('[Notification] All event listeners initialized');
};

module.exports.sendNotificationSafely = sendNotificationSafely;
