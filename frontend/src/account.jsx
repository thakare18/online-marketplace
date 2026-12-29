import React, { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { api } from "./api";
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
export const addressesPath = "/auth/users/me/addresses";
export function Auth({ register = false }) {
  const { setUser } = useShop(),
    action = useAction(),
    nav = useNavigate(),
    loc = useLocation();
  return (
    <div className="narrow">
      <Trail name="Account" />
      <h1>
        {register ? "Create an account" : "Welcome back"}
        <b>.</b>
      </h1>
      <form
        className="panel stack"
        onSubmit={(e) => {
          e.preventDefault();
          const data = formData(e);
          if (!register && data.identifier) {
            const value = data.identifier.trim();
            data[value.includes("@") ? "email" : "username"] = value;
            delete data.identifier;
          }
          if (register) {
            data.fullName = {
              firstName: data.firstName,
              lastName: data.lastName,
            };
            delete data.firstName;
            delete data.lastName;
          }
          action.run(async () => {
            const r = await api(
              register ? "/auth/register" : "/auth/login",
              "POST",
              data,
            );
            setUser(r.user);
            nav(
              loc.state?.back ||
                (r.user.role === "seller" ? "/seller" : "/account"),
              { replace: true },
            );
          });
        }}
      >
        {register && (
          <>
            <label>
              Account type
              <select
                name="role"
                defaultValue={
                  new URLSearchParams(loc.search).get("role") === "seller"
                    ? "seller"
                    : "user"
                }
              >
                <option value="user">Customer</option>
                <option value="seller">Seller</option>
              </select>
            </label>
            <Field
              label="First name"
              name="firstName"
              autoComplete="given-name"
            />
            <Field
              label="Last name"
              name="lastName"
              autoComplete="family-name"
            />
            <Field
              label="Username"
              name="username"
              minLength={3}
              autoComplete="username"
            />
          </>
        )}
        {register ? (
          <Field label="Email" type="email" name="email" autoComplete="email" />
        ) : (
          <Field
            label="Email or username"
            name="identifier"
            autoComplete="username"
          />
        )}
        <Field
          label="Password"
          name="password"
          type="password"
          minLength={6}
          autoComplete={register ? "new-password" : "current-password"}
        />
        <button className="primary" disabled={action.busy}>
          {register ? "Create account" : "Sign in"}
        </button>
        <Note>{action.message}</Note>
        <Link to={register ? "/login" : "/register"} state={loc.state}>
          {register
            ? "Already registered? Sign in"
            : "New here? Create an account"}
        </Link>
      </form>
    </div>
  );
}
export function Account() {
  const { user, setUser } = useShop(),
    action = useAction(),
    nav = useNavigate();
  const [revision, refresh] = useState(0),
    r = useData(addressesPath, revision);
  return (
    <>
      <Trail name="Account" />
      <h1>
        My account<b>.</b>
      </h1>
      <div className="columns">
        <section className="panel">
          <h2>{user.username}</h2>
          <p>{user.email}</p>
          {user.role === "seller" ? (
            <Link to="/seller">Seller dashboard</Link>
          ) : user.role === "admin" ? (
            <Link to="/admin">Administration</Link>
          ) : (
            <Link to="/orders">Order history</Link>
          )}
          <hr />
          <button
            disabled={action.busy}
            onClick={() =>
              action.run(async () => {
                await api("/auth/logout", "POST");
                setUser(null);
                nav("/");
              })
            }
          >
            Sign out
          </button>
        </section>
        <section className="panel">
          <h2>Address book</h2>
          {r.data ? (
            r.data.addresses.length ? (
              r.data.addresses.map((a) => (
                <div className="line" key={a._id}>
                  <p>
                    {addressText(a)}
                    {a.isDefault && <small>Default address</small>}
                  </p>
                  <button
                    disabled={action.busy}
                    onClick={() =>
                      action.run(async () => {
                        await api(addressesPath + "/" + a._id, "DELETE");
                        refresh((v) => v + 1);
                      })
                    }
                  >
                    Remove
                  </button>
                </div>
              ))
            ) : (
              <p>No saved addresses.</p>
            )
          ) : (
            <Status result={r} />
          )}
          <h3>Add an address</h3>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const form = e.currentTarget,
                data = formData(e);
              action.run(async () => {
                await api(addressesPath, "POST", {
                  ...data,
                  isDefault: data.isDefault === "on",
                });
                form.reset();
                refresh((v) => v + 1);
              });
            }}
          >
            <AddressFields />
            <label>
              <input type="checkbox" name="isDefault" />
              Use as default shipping address
            </label>
            <button className="primary" disabled={action.busy}>
              Save address
            </button>
          </form>
        </section>
      </div>
      <Note>{action.message}</Note>
    </>
  );
}
