import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api, money } from "./api";
import {
  Trail,
  Field,
  AddressFields,
  addressText,
  formData,
  useShop,
  useAction,
  useData,
  Status,
  Note,
} from "./shared";
import { addressesPath } from "./account";
function CartItem({ item, action }) {
  const { setCart } = useShop(),
    r = useData("/products/" + item.productId),
    p = r.data?.product;
  const path = "/cards/items/" + item.productId;
  async function change(method, body) {
    setCart((await api(path, method, body)).cart);
  }
  return (
    <article className="cart-item">
      <div>
        <Link to={"/product/" + item.productId}>
          <h3>{item.title || item.productId}</h3>
        </Link>
        <p>{money(item.price)} each</p>
        {p && p.stock != null && item.quantity > p.stock && (
          <Note>Only {p.stock} available</Note>
        )}
        {r.error && <Note>{r.error.message}</Note>}
      </div>
      <form
        className="inline"
        onSubmit={(e) => {
          e.preventDefault();
          const qty = Number(formData(e).qty);
          action.run(() => change("PATCH", { qty }));
        }}
      >
        <Field
          key={item.quantity}
          label="Quantity"
          name="qty"
          type="number"
          min={1}
          max={p?.stock ?? undefined}
          defaultValue={item.quantity}
        />
        <button disabled={action.busy}>Update</button>
      </form>
      <strong>
        {money({ amount: item.subtotal, currency: item.price.currency })}
      </strong>
      <button
        disabled={action.busy}
        onClick={() => action.run(() => change("DELETE"))}
      >
        Remove
      </button>
    </article>
  );
}
function Summary({ cart }) {
  if (new Set(cart.items.map((item) => item.price.currency)).size > 1) {
    return (
      <Note>
        Check out items in one currency at a time. Remove other items from your
        cart to continue.
      </Note>
    );
  }
  return (
    <div className="line">
      <strong>Subtotal · {cart.totals.totalQuantity} items</strong>
      <strong>
        {money({
          amount: cart.totals.subtotal,
          currency: cart.totals.currency,
        })}
      </strong>
    </div>
  );
}
export function Cart({ checkout = false }) {
  const { cart, cartError, reloadCart, setCart } = useShop(),
    action = useAction(),
    nav = useNavigate(),
    [choice, select] = useState(null);
  const addresses = useData(checkout ? addressesPath : null);
  const selected =
    choice ?? addresses.data?.addresses.find((a) => a.isDefault)?._id ?? "";
  if (!cart)
    return (
      <>
        <Status result={{ error: cartError }} />
        {cartError && <button onClick={reloadCart}>Retry</button>}
      </>
    );
  return (
    <>
      <Trail name={checkout ? "Checkout" : "Cart"} />
      <h1>
        {checkout ? "Checkout" : "Shopping cart"}
        <b>.</b>
      </h1>
      {!cart.items.length ? (
        <div className="panel">
          <p>Your cart is empty.</p>
          <Link to="/shop">Explore products</Link>
        </div>
      ) : checkout ? (
        <div className="columns">
          <section className="panel">
            <h2>Shipping address</h2>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                let shippingAddress = formData(e);
                if (selected) {
                  const a = addresses.data.addresses.find(
                    (a) => a._id === selected,
                  );
                  shippingAddress = {
                    street: a.street,
                    city: a.city,
                    state: a.state,
                    country: a.country,
                    pincode: a.zip,
                  };
                }
                action.run(async () => {
                  const { order } = await api("/orders", "POST", {
                    shippingAddress,
                  });
                  reloadCart();
                  nav("/orders/" + order._id, { replace: true });
                });
              }}
            >
              {addresses.data?.addresses.length > 0 && (
                <label>
                  Use an address
                  <select
                    value={selected}
                    onChange={(e) => select(e.target.value)}
                  >
                    <option value="">Enter a new address</option>
                    {addresses.data.addresses.map((a) => (
                      <option key={a._id} value={a._id}>
                        {addressText(a)}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {addresses.error && <Note>{addresses.error.message}</Note>}
              {!selected && <AddressFields />}
              <button className="primary" disabled={action.busy}>
                Place order
              </button>
            </form>
          </section>
          <section className="panel">
            <h2>Order summary</h2>
            {cart.items.map((i) => (
              <p key={i.productId}>
                {i.title} × {i.quantity}
              </p>
            ))}
            <Summary cart={cart} />
            <p>Payment follows order creation.</p>
          </section>
        </div>
      ) : (
        <div className="panel">
          {cart.items.map((i) => (
            <CartItem key={i.productId} item={i} action={action} />
          ))}
          <button
            disabled={action.busy}
            onClick={() =>
              window.confirm("Remove all items from your cart?") &&
              action.run(async () => {
                const r = await api("/cards", "DELETE");
                if (r.cart) setCart(r.cart);
                else reloadCart();
              })
            }
          >
            Empty cart
          </button>
          <Summary cart={cart} />
          <Link className="primary" to="/checkout">
            Continue to checkout
          </Link>
        </div>
      )}
      <Note>{action.message}</Note>
    </>
  );
}
