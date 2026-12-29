import React, { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api, money } from "./api";
import {
  Trail,
  AddressFields,
  formData,
  addressText,
  useAction,
  useData,
  Status,
  Note,
} from "./shared";
let sdk;
function loadGateway() {
  if (window.Razorpay) return Promise.resolve();
  if (!sdk)
    sdk = new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = "https://checkout.razorpay.com/v1/checkout.js";
      s.onload = resolve;
      s.onerror = () => {
        sdk = null;
        s.remove();
        reject(new Error("Could not load Razorpay. Try again."));
      };
      document.head.append(s);
    });
  return sdk;
}
export function Orders() {
  const [page, setPage] = useState(1),
    r = useData("/orders/me?page=" + page);
  return (
    <>
      <Trail name="Orders" />
      <h1>
        Order history<b>.</b>
      </h1>
      {!r.data ? (
        <Status result={r} />
      ) : (
        <section className="panel">
          {r.data.orders.length ? (
            r.data.orders.map((o) => (
              <Link className="line" key={o._id} to={"/orders/" + o._id}>
                <span>
                  Order #{o._id.slice(-8)}
                  <small>{new Date(o.createdAt).toLocaleDateString()}</small>
                </span>
                <span>{o.status}</span>
                <strong>{money(o.totalPrice)}</strong>
              </Link>
            ))
          ) : (
            <p>
              No orders yet. <Link to="/shop">Browse products</Link>
            </p>
          )}
          {r.data.meta.pages > 1 && (
            <div className="pager">
              <button disabled={page === 1} onClick={() => setPage(page - 1)}>
                Previous
              </button>
              {page} / {r.data.meta.pages}
              <button
                disabled={page >= r.data.meta.pages}
                onClick={() => setPage(page + 1)}
              >
                Next
              </button>
            </div>
          )}
        </section>
      )}
    </>
  );
}
export function Order() {
  const { id } = useParams(),
    [rev, reload] = useState(0),
    r = useData("/orders/" + id, rev),
    o = r.data?.order;
  const payment = useData(o ? "/payments/order/" + id : null, rev),
    p = payment.data?.payment,
    action = useAction();
  const configuration = useData("/payments/configuration", rev);
  const refresh = () => reload((n) => n + 1);
  async function pay() {
    const result = await api("/payments/create/" + id, "POST");
    if (!result.razorpayKeyId)
      throw new Error("Payment gateway key unavailable.");
    await loadGateway();
    const message = await new Promise((resolve, reject) => {
      const gateway = new window.Razorpay({
        key: result.razorpayKeyId,
        order_id: result.razorpayOrderId,
        amount: result.payment.price.amount,
        currency: result.payment.price.currency,
        name: "Online Marketplace",
        modal: {
          ondismiss: () =>
            resolve("Checkout closed. You can resume payment here."),
        },
        handler: async (receipt) => {
          try {
            const verified = await api("/payments/verify", "POST", {
              razorpayOrderId: receipt.razorpay_order_id,
              paymentId: receipt.razorpay_payment_id,
              signature: receipt.razorpay_signature,
            });
            resolve(
              verified.payment.status === "COMPLETED"
                ? "Payment verified."
                : "Payment verification pending.",
            );
          } catch (e) {
            reject(e);
          }
        },
      });
      gateway.on("payment.failed", (event) => {
        resolve(event.error?.description || "Payment failed.");
        gateway.close();
      });
      gateway.open();
    }).finally(refresh);
    action.setMessage(message);
  }
  if (!o) return <Status result={r} />;
  const canPay =
    ["PENDING", "CONFIRMED"].includes(o.status) &&
    !["PAID", "REFUNDED"].includes(o.paymentStatus) &&
    (payment.data || payment.error?.status === 404) &&
    !["COMPLETED", "REFUNDED"].includes(p?.status);
  return (
    <>
      <Trail name="Order details" />
      <h1>
        Order #{id.slice(-8)}
        <b>.</b>
      </h1>
      <div className="columns">
        <section className="panel">
          <h2>Order details</h2>
          <p>
            {o.status} · {o.paymentStatus}
          </p>
          {o.items.map((i) => (
            <div className="line" key={i.product}>
              <span>
                {i.title || i.product} × {i.quantity}
              </span>
              <span>{money(i.price)} each</span>
            </div>
          ))}
          <div className="line">
            <strong>Total</strong>
            <strong>{money(o.totalPrice)}</strong>
          </div>
          <h3>Deliver to</h3>
          <p>{addressText(o.shippingAddress)}</p>
          {o.status === "PENDING" && (
            <details>
              <summary>Edit shipping address</summary>
              <form
                onSubmit={(event) => {
                  event.preventDefault();
                  const shippingAddress = formData(event);
                  action.run(async () => {
                    await api("/orders/" + id + "/address", "PATCH", {
                      shippingAddress,
                    });
                    refresh();
                  });
                }}
              >
                <AddressFields address={o.shippingAddress} />
                <button disabled={action.busy}>Update address</button>
              </form>
            </details>
          )}
        </section>
        <section className="panel">
          <h2>Payment</h2>
          {p && (
            <details>
              <summary>Payment details</summary>
              <p>
                Amount:{" "}
                {money({
                  currency: p.price.currency,
                  amount: p.price.amount / 100,
                })}
              </p>
              <p>Gateway order: {p.razorpayOrderId}</p>
              {p.paymentId && <p>Transaction: {p.paymentId}</p>}
              {p.refundId && <p>Refund: {p.refundId}</p>}
              {p.failureReason && <p>{p.failureReason}</p>}
            </details>
          )}
          <p>
            {p?.status === "CREATED"
              ? "Payment pending"
              : p?.status || o.paymentStatus}
          </p>
          {payment.error && payment.error.status !== 404 && (
            <Note>{payment.error.message}</Note>
          )}
          <div className="stack">
            {canPay && configuration.data?.configured === false && (
              <Note>
                Online payments are awaiting activation. Your order is saved.
              </Note>
            )}
            {configuration.error && <Note>{configuration.error.message}</Note>}
            {canPay && configuration.data?.configured && (
              <button
                className="primary"
                disabled={action.busy}
                onClick={() => action.run(pay)}
              >
                Pay {money(o.totalPrice)} with Razorpay
              </button>
            )}
            {p?.status === "COMPLETED" && (
              <button
                disabled={action.busy}
                onClick={() =>
                  window.confirm("Request a full refund for this payment?") &&
                  action.run(async () => {
                    await api("/payments/refund/" + p._id, "POST", {});
                    refresh();
                  })
                }
              >
                Request full refund
              </button>
            )}
            {["PENDING", "CONFIRMED"].includes(o.status) && (
              <button
                disabled={action.busy}
                onClick={() =>
                  window.confirm("Cancel this order?") &&
                  action.run(async () => {
                    await api("/orders/" + id + "/cancel", "POST");
                    refresh();
                  })
                }
              >
                Cancel order
              </button>
            )}
            <button
              disabled={action.busy}
              onClick={() =>
                action.run(async () => {
                  if (configuration.data?.configured && p?.status === "CREATED")
                    await api("/payments/reconcile/" + id, "POST");
                  refresh();
                })
              }
            >
              Refresh status
            </button>
          </div>
          <Note>{action.message}</Note>
        </section>
      </div>
    </>
  );
}
