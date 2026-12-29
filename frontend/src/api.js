const base = (import.meta.env.VITE_API_BASE_URL || "/api").replace(/\/$/, "");
let refresh;
async function request(path, method, body) {
  const response = await fetch(base + path, {
    method,
    credentials: "include",
    headers:
      body && !(body instanceof FormData)
        ? { "Content-Type": "application/json" }
        : undefined,
    body: body instanceof FormData ? body : body && JSON.stringify(body),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const issues = data.errors
      ?.map((e) => e.message || e.msg)
      .filter(Boolean)
      .join(" · ");
    const error = new Error(
      issues || data.message || "Service unavailable. Please try again.",
    );
    error.status = response.status;
    throw error;
  }
  return data;
}
export async function api(path, method = "GET", body) {
  try {
    return await request(path, method, body);
  } catch (error) {
    if (
      error.status !== 401 ||
      ["/auth/login", "/auth/register"].includes(path)
    )
      throw error;
    refresh ??= request("/auth/refresh", "POST").finally(() => {
      refresh = null;
    });
    try {
      await refresh;
    } catch (err) {
      if (err.status === 401 || err.status === 403)
        window.dispatchEvent(new Event("session-ended"));
      throw err;
    }
    return request(path, method, body);
  }
}
export const money = (price) =>
  price &&
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: price.currency,
    maximumFractionDigits: 2,
    minimumFractionDigits: 0,
  }).format(price.amount);
