const Product = require("../models/product.model");

const seller = "0000000000000000000000fe";
let cachedRate;
async function json(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(20000) });
  if (!response.ok)
    throw new Error("Catalog provider returned " + response.status);
  return response.json();
}
async function inrRate() {
  if (cachedRate && cachedRate.until > Date.now()) return cachedRate.value;
  const data = await json("https://open.er-api.com/v6/latest/USD");
  const value = data.rates?.INR;
  if (!(value > 0)) throw new Error("USD to INR exchange rate unavailable");
  cachedRate = {
    value,
    until: Math.max(Date.now() + 60000, data.time_next_update_unix * 1000),
  };
  return value;
}
async function save(records, rate) {
  if (!records.length) return;
  await Product.bulkWrite(
    records.map((p) => {
      const id = Number(p.source.split(":")[1]).toString(16).padStart(24, "0");
      const images = p.images.map((url, i) => ({
        url,
        thumbnail: url,
        id: String(i),
      }));
      return {
        updateOne: {
          filter: { _id: id, seller },
          update: {
            $set: {
              title: p.title,
              description: p.description,
              category: p.category,
              images,
              price: { amount: Math.round(p.usd * rate), currency: "INR" },
              stock: null,
            },
            $setOnInsert: { seller },
          },
          upsert: true,
        },
      };
    }),
  );
}
async function syncDummy(rate) {
  let skip = 0;
  do {
    const page = await json(
      "https://dummyjson.com/products?limit=100&skip=" + skip,
    );
    if (!Array.isArray(page.products) || !page.products.length) break;
    await save(
      page.products.map((p) => ({
        source: "dummyjson:" + p.id,
        title: p.title,
        description: p.description,
        category: p.category
          .split("-")
          .map((s) => s[0].toUpperCase() + s.slice(1))
          .join(" "),
        usd: p.price,
        images: p.images,
      })),
      rate,
    );
    skip += page.products.length;
    if (skip >= page.total) break;
  } while (true);
}
async function syncCameras(rate) {
  const page = await json(
    "https://prophotosupply.com/collections/mirrorless-cameras/products.json?limit=12",
  );
  await save(
    page.products
      .filter((p) => p.variants.length)
      .map((p) => ({
        source: "prophotosupply:" + p.id,
        title: p.title,
        description:
          p.variants[0].title === "Default Title" ? "" : p.variants[0].title,
        category: "Cameras",
        usd: Number(p.variants[0].price),
        images: p.images.slice(0, 5).map((i) => i.src),
      })),
    rate,
  );
}
async function migrateDollarPrices() {
  if (!(await Product.exists({ "price.currency": "USD" }))) return;
  const rate = await inrRate();
  const { publishToQueue } = require("../broker/broker");
  for await (const legacy of Product.find({
    "price.currency": "USD",
  }).cursor()) {
    const product = await Product.findOneAndUpdate(
      {
        _id: legacy._id,
        "price.currency": "USD",
        "price.amount": legacy.price.amount,
      },
      {
        $set: {
          price: {
            currency: "INR",
            amount: Math.round(legacy.price.amount * rate),
          },
        },
      },
      { returnDocument: "after" },
    );
    if (product)
      await publishToQueue("product.updated", {
        data: { productId: product._id, price: product.price },
      });
  }
}
async function startFeed() {
  let busy = false;
  async function refresh() {
    if (busy) return;
    busy = true;
    try {
      const rate = await inrRate();
      const results = await Promise.allSettled([
        syncDummy(rate),
        syncCameras(rate),
      ]);
      for (const result of results)
        if (result.status === "rejected")
          console.warn("Catalog refresh:", result.reason.message);
    } catch (e) {
      console.warn("Catalog refresh:", e.message);
    } finally {
      busy = false;
    }
  }
  await refresh();
  setInterval(refresh, 15 * 60 * 1000).unref();
}
module.exports = { startFeed, migrateDollarPrices };
