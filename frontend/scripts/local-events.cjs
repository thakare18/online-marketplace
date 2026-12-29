// The integrated development runner uses its own Mongo instance as a local event transport.
module.exports = function localEvents(mongoose, service) {
  const events = mongoose.connection
    .getClient()
    .db("marketplace_events")
    .collection("events");
  const handlers = new Map();
  let timer,
    busy = false;
  async function deliver() {
    if (busy) return;
    busy = true;
    try {
      const batch = await events
        .find({
          topic: { $in: [...handlers.keys()] },
          delivered: { $ne: service },
        })
        .sort({ _id: 1 })
        .limit(100)
        .toArray();
      for (const event of batch) {
        await handlers.get(event.topic)(
          event.payload.data ?? event.payload,
          event.payload,
        );
        await events.updateOne(
          { _id: event._id },
          { $addToSet: { delivered: service } },
        );
      }
    } catch (e) {
      console.warn("Local event delivery:", e.message);
    } finally {
      busy = false;
    }
  }
  return {
    connect: async () =>
      events.createIndex({ createdAt: 1 }, { expireAfterSeconds: 86400 }),
    publishToQueue: (topic, payload) =>
      events.insertOne({
        topic,
        payload,
        createdAt: new Date(),
        delivered: [],
      }),
    subscribeToQueue: async (topic, handler) => {
      handlers.set(topic, handler);
      timer ??= setInterval(deliver, 250);
      timer.unref();
    },
  };
};
