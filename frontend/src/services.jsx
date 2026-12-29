import { BuddyPet } from "./BuddyPet";
import React, { useState, useEffect } from "react";
import { Link, Navigate } from "react-router-dom";
import { Inventory } from "./operations";
import { api, money } from "./api";
import {
  useShop,
  useAction,
  useData,
  Status,
  Note,
  Field,
  formData,
  Trail,
} from "./shared";

function Pages({ page, setPage, more }) {
  if (page === 1 && !more) return null;
  return (
    <div className="pager">
      <button disabled={page === 1} onClick={() => setPage(page - 1)}>
        Previous
      </button>{" "}
      Page {page}{" "}
      <button disabled={!more} onClick={() => setPage(page + 1)}>
        Next
      </button>
    </div>
  );
}
function SellerProduct({ p: listing, refresh, action }) {
  const [editing, setEditing] = useState(false);
  const [revision, setRevision] = useState(0);
  const detail = useData(
    editing ? "/seller/dashboard/products/" + listing._id : null,
    revision,
  );
  const p = editing && detail.data ? detail.data : listing;
  return (
    <article className="seller-item">
      <div className="line">
        <div>
          <Link to={"/product/" + p._id}>
            <strong>{p.title}</strong>
          </Link>
          <small>
            {money(p.price)} · {p.stock} in stock
          </small>
        </div>
        <button
          aria-expanded={editing}
          onClick={() => {
            setRevision((n) => n + 1);
            setEditing(!editing);
          }}
        >
          {editing ? "Close" : "Manage"}
        </button>
      </div>
      {editing && !detail.data && <Status result={detail} />}
      {editing && detail.data && (
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault();
            const d = formData(e);
            action.run(async () => {
              await api("/seller/dashboard/products/" + p._id, "PATCH", {
                title: d.title,
                description: d.description,
                stock: Number(d.stock),
                category: d.category,
                price: { amount: Number(d.amount), currency: "INR" },
              });
              refresh();
              setEditing(false);
            });
          }}
        >
          <Field label="Product name" name="title" defaultValue={p.title} />
          <Field
            label="Category"
            name="category"
            defaultValue={p.category}
            required={false}
          />
          <Field
            label="Description"
            name="description"
            defaultValue={p.description}
            required={false}
          />
          <Field
            label="Price (₹)"
            type="number"
            min=".01"
            step=".01"
            name="amount"
            defaultValue={p.price.amount}
          />
          <Field
            label="Stock"
            type="number"
            min="0"
            name="stock"
            defaultValue={p.stock}
          />
          <div className="inline">
            <button disabled={action.busy}>Save changes</button>
            <button
              type="button"
              disabled={action.busy}
              onClick={() =>
                window.confirm("Delete this product?") &&
                action.run(async () => {
                  await api("/seller/dashboard/products/" + p._id, "DELETE");
                  refresh();
                })
              }
            >
              Delete product
            </button>
          </div>
        </form>
      )}
    </article>
  );
}
export function Seller() {
  const { user, ready } = useShop();
  if (!ready) return <Status result={{}} />;
  if (!user)
    return <Navigate to="/login" replace state={{ back: "/seller" }} />;
  if (user.role !== "seller") return <Navigate to="/shop" replace />;
  return <Dashboard />;
}
function Dashboard() {
  const [rev, bump] = useState(0),
    [page, setPage] = useState(1),
    [orderPage, setOrderPage] = useState(1);
  const refresh = () => bump((n) => n + 1),
    action = useAction(),
    base = "/seller/dashboard";
  const [search, setSearch] = useState(""),
    [status, setStatus] = useState("");
  const metrics = useData(base + "/metrics", rev),
    products = useData(
      base +
        "/products?paginated=true&search=" +
        encodeURIComponent(search) +
        "&page=" +
        page,
      rev,
    ),
    orders = useData(
      base + "/orders?paginated=true&status=" + status + "&page=" + orderPage,
      rev,
    );
  return (
    <>
      <Trail name="Seller dashboard" />
      <div className="between">
        <h1>Seller dashboard</h1>
        <button onClick={refresh}>Refresh</button>
      </div>
      {metrics.data ? (
        <p>
          {metrics.data.products.total} products ·{" "}
          {metrics.data.products.totalInventoryUnits} units ·{" "}
          {metrics.data.orders.total} orders · {metrics.data.sales} units sold ·{" "}
          {money({ currency: "INR", amount: metrics.data.revenue })} revenue ·{" "}
          {metrics.data.payments.completedCount} completed payments ·{" "}
          {metrics.data.payments.refundedCount} refunds
        </p>
      ) : (
        <Status result={metrics} />
      )}
      {metrics.data?.topProducts?.length > 0 && (
        <section className="panel">
          <h2>Top products</h2>
          {metrics.data.topProducts.map((p) => (
            <Link className="line" to={"/product/" + p.id} key={p.id}>
              {p.title}
              <span>{p.sold} sold</span>
            </Link>
          ))}
        </section>
      )}
      <div className="columns">
        <section className="panel">
          <h2>My products</h2>
          <form
            className="inline"
            onSubmit={(e) => {
              e.preventDefault();
              setSearch(formData(e).q);
              setPage(1);
            }}
          >
            <Field label="Search your listings" name="q" required={false} />
            <button>Search listings</button>
          </form>
          {products.data ? (
            <>
              {products.data.products.length === 0 && (
                <p>Your first listing will appear here.</p>
              )}
              {products.data.products.map((p) => (
                <SellerProduct
                  key={p._id}
                  p={p}
                  action={action}
                  refresh={refresh}
                />
              ))}
              <Pages
                page={page}
                setPage={setPage}
                more={page < products.data.meta.pages}
              />
            </>
          ) : (
            <Status result={products} />
          )}
        </section>
        <section className="panel">
          <h2>Create product</h2>
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault();
              const form = e.currentTarget,
                d = formData(e);
              action.run(async () => {
                const photos = Array.from(form.elements.photos.files);
                delete d.photos;
                if (photos.some((photo) => photo.size > 5 * 1024 * 1024))
                  throw new Error("Each photo must be 5 MB or smaller.");
                if (photos.length > 5)
                  throw new Error("Choose up to five photos.");
                if (photos.length) {
                  const payload = new FormData(form);
                  payload.delete("photos");
                  photos.forEach((f) => payload.append("images", f));
                  payload.set("priceCurrency", "INR");
                  await api(base + "/products", "POST", payload);
                } else
                  await api(base + "/products", "POST", {
                    ...d,
                    priceCurrency: "INR",
                    priceAmount: Number(d.priceAmount),
                    stock: Number(d.stock),
                  });
                form.reset();
                setPage(1);
                refresh();
                action.setMessage("Product published.");
              });
            }}
          >
            <Field label="Product name" name="title" />
            <Field
              label="Description"
              name="description"
              maxLength="500"
              required={false}
            />
            <Field label="Category" name="category" />
            <Field
              label="Price (₹)"
              name="priceAmount"
              type="number"
              step=".01"
              min=".01"
            />
            <Field label="Stock" name="stock" type="number" min="0" />
            <Field
              label="Product photo URL"
              type="url"
              pattern="https://.*"
              name="imageUrl"
              required={false}
            />
            <Field
              label="Upload product photos"
              name="photos"
              type="file"
              multiple
              accept="image/png,image/jpeg,image/webp"
              required={false}
            />
            <button className="primary" disabled={action.busy}>
              Publish product
            </button>
          </form>
        </section>
      </div>
      <Note>{action.message}</Note>
      <Inventory revision={rev} refresh={refresh} />
      <section className="panel order-list">
        <h2>Seller orders</h2>
        <label>
          Order status
          <select
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setOrderPage(1);
            }}
          >
            <option value="">All statuses</option>
            {["PENDING", "CONFIRMED", "SHIPPED", "DELIVERED", "CANCELLED"].map(
              (s) => (
                <option key={s}>{s}</option>
              ),
            )}
          </select>
        </label>
        {orders.data ? (
          <>
            {orders.data.orders.length === 0 && <p>No orders yet.</p>}
            {orders.data.orders.map((o) => (
              <div key={o._id} className="line">
                <span>Order #{o._id.slice(-8)}</span>
                <span>{o.status}</span>
                <strong>{money(o.sellerSubtotal)}</strong>
              </div>
            ))}
            <Pages
              page={orderPage}
              setPage={setOrderPage}
              more={orderPage < orders.data.meta.pages}
            />
          </>
        ) : (
          <Status result={orders} />
        )}
      </section>
    </>
  );
}
export function Inbox() {
  const [rev, bump] = useState(0),
    [page, setPage] = useState(1);
  const action = useAction();
  const data = useData("/notifications?page=" + page, rev);
  useEffect(() => {
    const timer = setInterval(() => bump((n) => n + 1), 5000);
    return () => clearInterval(timer);
  }, []);
  return (
    <>
      <Trail name="Notifications" />
      <div className="between">
        <h1>Notifications</h1>
        <button onClick={() => bump((n) => n + 1)}>Refresh</button>
      </div>
      <section className="panel">
        {data.data ? (
          <>
            {data.data.notifications.length === 0 && (
              <p>No notifications yet.</p>
            )}
            {data.data.notifications.map((n) => (
              <article className="inbox-item" key={n._id}>
                <small>{new Date(n.createdAt).toLocaleString("en-IN")}</small>
                <h3>{n.subject}</h3>
                <p>{n.body}</p>
                {!n.readAt && (
                  <button
                    disabled={action.busy}
                    onClick={() =>
                      action.run(async () => {
                        await api("/notifications/" + n._id + "/read", "PATCH");
                        bump((v) => v + 1);
                        window.dispatchEvent(new Event("inbox-read"));
                      })
                    }
                  >
                    Mark as read
                  </button>
                )}
              </article>
            ))}
            <Note>{action.message}</Note>
            <Pages page={page} setPage={setPage} more={data.data.hasMore} />
          </>
        ) : (
          <Status result={data} />
        )}
      </section>
    </>
  );
}
export function Buddy() {
  const [messages, setMessages] = useState([
      {
        role: "AI Buddy",
        text: "Hi! I can help you shop. Tell me what you're looking for and your budget, and I'll help you find products. What are you shopping for today?",
      },
    ]),
    [draft, setDraft] = useState(""),
    action = useAction();
  const { user, setCart, reloadCart } = useShop();
  function send(message, label = message) {
    if (!message || action.busy) return;
    setMessages((v) => [...v, { role: "You", text: label }]);
    setDraft("");
    action.run(async () => {
      const result = await api("/chat", "POST", { message });
      if (result.cart) setCart(result.cart);
      else if (user?.role === "user" && /add.*cart/i.test(message))
        reloadCart();
      setMessages((v) => [
        ...v,
        {
          role: "AI Buddy",
          text: result.reply,
          products: result.products,
          orders: result.orders,
        },
      ]);
    });
  }
  return (
    <div className="buddy">
      <Trail name="AI Buddy" />
      <div className="buddy-intro">
        <BuddyPet thinking={action.busy} />
        <div>
          <h1>AI Buddy</h1>
          <p>Search products, ask about your cart or check your orders.</p>
        </div>
      </div>
      <section className="panel">
        <div className="chips">
          {[
            "Find headphones",
            ...(user?.role === "user"
              ? ["Show my cart", "Show my orders"]
              : []),
          ].map((q) => (
            <button key={q} disabled={action.busy} onClick={() => send(q)}>
              {q}
            </button>
          ))}
        </div>
        <div aria-live="polite">
          {messages.map((m, i) => (
            <article key={i} className="inbox-item">
              <small>{m.role}</small>
              <p>{m.text}</p>
              {m.products?.map((p) => (
                <div key={p.id} className="line">
                  <Link to={"/product/" + p.id}>
                    {p.title}
                    <strong>
                      {p.price?.replace(/^([0-9.]+) INR$/, (_, amount) =>
                        money({ amount: Number(amount), currency: "INR" }),
                      )}
                    </strong>
                  </Link>
                  <button
                    disabled={action.busy}
                    onClick={() =>
                      send("Details for " + p.id, "Tell me about " + p.title)
                    }
                  >
                    Ask about product
                  </button>
                  {user?.role === "user" && (
                    <button
                      disabled={action.busy || p.stock === 0}
                      onClick={() =>
                        send(
                          "Add " + p.id + " to cart qty 1",
                          "Add " + p.title + " to my cart",
                        )
                      }
                    >
                      Add to cart
                    </button>
                  )}
                </div>
              ))}
              {m.orders?.map((o) => (
                <div className="line" key={o.orderId}>
                  <Link to={"/orders/" + o.orderId}>
                    Order #{o.orderId.slice(-8)}
                  </Link>
                  <button
                    disabled={action.busy}
                    onClick={() => send("Show order " + o.orderId)}
                  >
                    Ask about order
                  </button>
                </div>
              ))}
            </article>
          ))}
        </div>
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault();
            send(draft.trim());
          }}
        >
          <Field
            label="Message"
            placeholder="Find wireless headphones"
            maxLength={1500}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
          />
          <button className="primary" disabled={action.busy || !draft.trim()}>
            {action.busy ? "Thinking…" : "Send"}
          </button>
        </form>
        <Note>{action.message}</Note>
      </section>
    </div>
  );
}
