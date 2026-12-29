import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
export async function startLocalAI(env, children) {
  if (env.LOCAL_AI_URL || env.GEMINI_API_KEY || env.GOOGLE_API_KEY) return;
  const root =
    process.env.LOCALAPPDATA &&
    join(process.env.LOCALAPPDATA, "OnlineMarketplace", "ai");
  if (!root) return;
  const exe = join(root, "bin", "llama-server.exe"),
    model = join(root, "qwen2.5-0.5b-instruct-q4_k_m.gguf");
  if (!existsSync(exe) || !existsSync(model)) return;
  const port = Number(process.env.LOCAL_MODEL_PORT || 18785);
  const child = spawn(
    exe,
    [
      "-m",
      model,
      "--host",
      "127.0.0.1",
      "--port",
      String(port),
      "-c",
      "4096",
      "-t",
      "4",
      "--parallel",
      "1",
    ],
    { windowsHide: true, stdio: "ignore" },
  );
  children.push(child);
  let failed = false;
  child.on("error", () => {
    failed = true;
  });
  const url = "http://127.0.0.1:" + port;
  for (let attempt = 0; attempt < 100; attempt++) {
    if (failed || child.exitCode !== null)
      throw new Error("Local model server stopped during startup");
    if (
      await fetch(url + "/health")
        .then((r) => r.ok)
        .catch(() => false)
    ) {
      env.LOCAL_AI_URL = url;
      return;
    }
    await delay(300);
  }
  throw new Error("Local model server startup timed out");
}
