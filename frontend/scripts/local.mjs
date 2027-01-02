import { fork } from "node:child_process";
import { randomBytes } from "node:crypto";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { readFile, mkdir } from "node:fs/promises";
import { startLocalAI } from "./local-ai.mjs";

const script = fileURLToPath(import.meta.url);
const frontend = resolve(dirname(script), "..");
const services = {
  auth: "AUTH",
  product: "PRODUCT",
  card: "CART",
  order: "ORDER",
  payment: "PAYMENT",
  "seller-dashboard": "SELLER",
  notification: "NOTIFICATION",
  "ai-buddy": "AI",
};
function serviceRequire(name) {
  return createRequire(resolve(frontend, "..", name, "package.json"));
}
async function serve(name) {
  const require = serviceRequire(name);
  if (name === "notification") {
    require("dotenv").config({
      path: resolve(frontend, "../notification/.env"),
      quiet: true,
    });
    process.env.INBOX_ONLY ??= "true";
  }
  const mongoose = require("mongoose");
  await mongoose.connect(process.env.MONGO_URL);
  const brokerPaths = {
    auth: "brocker/brocker",
    product: "broker/broker",
    order: "brocker/brocker",
    payment: "broker/broker",
    notification: "broker/broker",
    "seller-dashboard": "broker/broker",
  };
  if (name === "auth") {
    const entry = require.resolve("./src/db/redis");
    require(entry);
    const revoked = mongoose.connection.collection("revoked_sessions");
    await revoked.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
    const digest = (key) =>
      require("node:crypto").createHash("sha256").update(key).digest("hex");
    require.cache[entry].exports = {
      get: (key) =>
        revoked.findOne({ _id: digest(key), expiresAt: { $gt: new Date() } }),
      set: (key, value, mode, ttl) =>
        revoked.updateOne(
          { _id: digest(key) },
          { $set: { expiresAt: new Date(Date.now() + ttl * 1000) } },
          { upsert: true },
        ),
    };
  }
  if (brokerPaths[name]) {
    const entry = require.resolve("./src/" + brokerPaths[name]);
    const broker = require(resolve(frontend, "scripts/local-events.cjs"))(
      mongoose,
      name,
    );
    require(entry);
    require.cache[entry].exports = broker;
    await broker.connect();
  }
  if (name === "product") {
    const feed = require("./src/catalog/feed");
    await feed.startFeed();
    await feed.migrateDollarPrices();
  }
  if (name === "seller-dashboard") await require("./src/broker/listener")();
  const server = require("node:http").createServer(require("./src/app"));
  if (name === "ai-buddy") require("./src/sockets/socket.server")(server);
  server.listen(0, "127.0.0.1", () =>
    process.send({ port: server.address().port }),
  );
  process.on("disconnect", () => process.exit());
}
async function launch() {
  const { MongoMemoryServer } = serviceRequire("order")(
    "mongodb-memory-server",
  );
  const dbPath = resolve(frontend, ".local/mongo");
  await mkdir(dbPath, { recursive: true });
  const mongo = await MongoMemoryServer.create({
    instance: { dbPath },
    binary: {
      downloadDir: resolve(
        frontend,
        "../order/node_modules/.cache/mongodb-memory-server",
      ),
    },
  });
  const children = [];
  let vite,
    closing = false;
  async function stop(code = 0) {
    if (closing) return;
    closing = true;
    await vite?.close();
    children.forEach((child) => child.kill());
    await mongo.stop({ doCleanup: false });
    process.exit(code);
  }
  process.on("SIGINT", () => stop());
  process.on("SIGTERM", () => stop());
  const env = {
    ...process.env,
    NODE_ENV: "development",
    ALLOWED_ORIGINS: "http://127.0.0.1:5173,http://localhost:5173",
    JWT_SECRET: randomBytes(32).toString("hex"),
    REFRESH_TOKEN_SECRET: randomBytes(32).toString("hex"),

    REDIS_HOST: "127.0.0.1",
    REDIS_PORT: "1",
    REDIS_PASSWORD: "",
    RAZORPAY_KEY_ID: "",
    RAZORPAY_KEY_SECRET: "",
  };
  delete env.LOCAL_PRODUCT_MEDIA;
  const productConfig = serviceRequire("product")("dotenv").parse(
    await readFile(resolve(frontend, "../product/.env"), "utf8").catch((err) => {
      if (err.code === "ENOENT") return "";
      throw err;
    }),
  );
  const productEnv = {};
  for (const key of ["IMAGEKIT_PUBLIC_KEY", "IMAGEKIT_PRIVATE_KEY", "IMAGEKIT_URL_ENDPOINT"]) {
    productEnv[key] = process.env[key] || productConfig[key];
    if (!productEnv[key]) {
      console.error(`Missing ${key}: configure it in product/.env`);
      await stop(1);
      return;
    }
  }
  const file = await readFile(
    resolve(frontend, "../payment/.env"),
    "utf8",
  ).catch((err) => {
    if (err.code === "ENOENT") return "";
    throw err;
  });
  const saved = serviceRequire("payment")("dotenv").parse(file);
  const keys = process.env.RAZORPAY_KEY_ID ? process.env : saved;
  const paymentEnv =
    keys.RAZORPAY_KEY_ID?.startsWith("rzp_test_") && keys.RAZORPAY_KEY_SECRET
      ? {
          RAZORPAY_KEY_ID: keys.RAZORPAY_KEY_ID,
          RAZORPAY_KEY_SECRET: keys.RAZORPAY_KEY_SECRET,
        }
      : {};
  try {
    await startLocalAI(env, children);
    for (const [name, prefix] of Object.entries(services)) {
      const child = fork(script, [name], {
        cwd: frontend,
        env: {
          ...env,
          ...(name === "payment" ? paymentEnv : {}),
          ...(name === "product" ? productEnv : {}),
          MONGO_URL: mongo.getUri(name),
          MONGO_URI: mongo.getUri(name),
        },
      });
      children.push(child);
      const ready = new Promise((ok, fail) => {
        child.once("message", ok);
        child.once("error", fail);
        child.once("exit", () =>
          fail(new Error(name + " stopped before startup")),
        );
      });
      const { port } = await ready;
      child.once("exit", () => stop(1));
      const url = "http://127.0.0.1:" + port;
      process.env[prefix + "_URL"] = url;
      env[prefix + "_SERVICE_URL"] = url;
    }

    process.env.VITE_API_BASE_URL = "/api";
    const { createServer } = await import("vite");
    vite = await createServer({
      root: frontend,
      server: { host: "127.0.0.1", port: 5173, strictPort: true },
    });
    await vite.listen();
    vite.printUrls();
  } catch (e) {
    console.error(e.message);
    await stop(1);
  }
}
if (process.argv[2]) await serve(process.argv[2]);
else await launch();
