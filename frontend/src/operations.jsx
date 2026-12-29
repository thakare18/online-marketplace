import React, { useState } from "react";

import { api, money } from "./api";
import {
  useShop,
  useData,
  useAction,
  Note,
  Status,
  Field,
  Trail,
  formData,
} from "./shared";

export function Inventory({ revision, refresh }) {
  const [low, setLow] = useState(false),
    [threshold, setThreshold] = useState(5),
    action = useAction();
  const r = useData(
    "/seller/dashboard/inventory?threshold=" + threshold + "&lowStock=" + low,
    revision,
  );
  return (
    <section className="panel order-list">
      <h2>Inventory</h2>
      <div className="inline">
        <label>
          Low-stock threshold
          <input
            type="number"
            min="1"
            value={threshold}
            onChange={(e) => setThreshold(Math.max(1, Number(e.target.value)))}
          />
        </label>
        <label>
          <input
            type="checkbox"
            checked={low}
            onChange={(e) => setLow(e.target.checked)}
          />
          Low stock only
        </label>
      </div>
      {!r.data ? (
        <Status result={r} />
      ) : (
        <>
          {!r.data.items.length && <p>No matching inventory.</p>}
          {r.data.items.map((i) => (
            <form
              key={i.id}
              className="line"
              onSubmit={(e) => {
                e.preventDefault();
                const d = formData(e);
                action.run(async () => {
                  await api("/seller/dashboard/inventory/" + i.id, "PATCH", {
                    action: d.operation,
                    quantity: Number(d.quantity),
                  });
                  refresh();
                  action.setMessage("Stock updated.");
                });
              }}
            >
              <span>
                {i.title}
                <small>{i.stock} available</small>
              </span>
              <label>
                Adjustment
                <select name="operation">
                  <option value="increment">Add units</option>
                  <option value="decrement">Remove units</option>
                  <option value="set">Set quantity</option>
                </select>
              </label>
              <Field
                label="Units"
                name="quantity"
                type="number"
                min="0"
                defaultValue="1"
              />
              <button disabled={action.busy}>Update inventory</button>
            </form>
          ))}
        </>
      )}
      <Note>{action.message}</Note>
    </section>
  );
}
const nextStatus = {
  PENDING: "CONFIRMED",
  CONFIRMED: "SHIPPED",
  SHIPPED: "DELIVERED",
};
export function Admin() {
  const { user } = useShop();
  return user?.role === "admin" ? (
    <OrderManagement />
  ) : (
    <Note>Administrator access is required.</Note>
  );
}
function OrderManagement() {
  const [id, setId] = useState(""),
    [rev, bump] = useState(0),
    action = useAction(),
    r = useData(id ? "/orders/" + id : null, rev),
    o = r.data?.order;
  const [page, setPage] = useState(1),
    users = useData("/auth/admin/users?page=" + page);
  async function update(cancel) {
    await api(
      "/orders/" + id + (cancel ? "/cancel" : "/status"),
      cancel ? "POST" : "PATCH",
      cancel ? undefined : { status: nextStatus[o.status] },
    );
    bump((n) => n + 1);
  }
  return (
    <>
      <Trail name="Administration" />
      <h1>Administration</h1>
      <div className="columns">
        <section className="panel">
          <h2>Manage order</h2>
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault();
              setId(formData(e).id.trim());
              bump((n) => n + 1);
            }}
          >
            <Field name="id" label="Order ID" pattern="[0-9a-fA-F]{24}" />
            <button>Find order</button>
          </form>
          {id &&
            (!o ? (
              <Status result={r} />
            ) : (
              <>
                <p>
                  {o.status} · {o.paymentStatus} · {money(o.totalPrice)}
                </p>
                {o.items.map((i) => (
                  <p key={i.product}>
                    {i.title} × {i.quantity}
                  </p>
                ))}
                {nextStatus[o.status] && (
                  <button
                    disabled={action.busy}
                    onClick={() => action.run(() => update(false))}
                  >
                    Mark {nextStatus[o.status].toLowerCase()}
                  </button>
                )}{" "}
                {["PENDING", "CONFIRMED"].includes(o.status) && (
                  <button
                    disabled={action.busy}
                    onClick={() =>
                      window.confirm("Cancel this order?") &&
                      action.run(() => update(true))
                    }
                  >
                    Cancel order
                  </button>
                )}
              </>
            ))}
          <Note>{action.message}</Note>
        </section>
        <section className="panel">
          <h2>Accounts</h2>
          {!users.data ? (
            <Status result={users} />
          ) : (
            <>
              {users.data.users.map((u) => (
                <div className="line" key={u._id}>
                  <span>
                    {u.username}
                    <small>{u.email}</small>
                  </span>
                  {u.role}
                </div>
              ))}
              <div className="inline">
                <button disabled={page === 1} onClick={() => setPage(page - 1)}>
                  Previous
                </button>
                <button
                  disabled={!users.data.hasMore}
                  onClick={() => setPage(page + 1)}
                >
                  Next
                </button>
              </div>
            </>
          )}
        </section>
      </div>
    </>
  );
}
