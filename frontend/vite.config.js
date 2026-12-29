import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const services = [
    ["auth", "AUTH"],
    ["products", "PRODUCT"],
    ["cards", "CART"],
    ["orders", "ORDER"],
    ["payments", "PAYMENT"],
    ["chat", "AI"],
    ["notifications", "NOTIFICATION"],
    ["seller", "SELLER"],
  ];
  const proxy = Object.fromEntries(
    services.map(([path, name], index) => [
      "/api/" + path,
      env[name + "_URL"] || "http://127.0.0.1:" + (3000 + index),
    ]),
  );
  proxy["/socket.io"] = {
    target: env.AI_URL || "http://127.0.0.1:3005",
    ws: true,
  };
  return { plugins: [react()], server: { proxy }, preview: { proxy } };
});
