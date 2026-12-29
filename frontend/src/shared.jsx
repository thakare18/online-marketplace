import catalogImages from "./catalog-images.json";
import React, { useEffect, useState, useContext, createContext } from "react";
import { Link } from "react-router-dom";
import { Image as ImageIcon } from "lucide-react";
import { api } from "./api";
export const Session = createContext(null);
export const useShop = () => useContext(Session);
export function useData(path, revision = 0) {
  const key = path + " " + revision;
  const [result, set] = useState({});
  useEffect(() => {
    let live = true;
    if (path)
      api(path)
        .then((data) => live && set({ key, path, data }))
        .catch((error) => live && set({ key, error }));
    return () => {
      live = false;
    };
  }, [path, key]);
  return result.key === key || (result.path === path && result.data)
    ? result
    : {};
}
export function Status({ result }) {
  if (result.error)
    return (
      <p className="notice" role="alert">
        {result.error.message}
      </p>
    );
  return (
    <p role="status" className="notice">
      Loading…
    </p>
  );
}
export function useAction() {
  const [busy, setBusy] = useState(false),
    [message, setMessage] = useState("");
  async function run(fn) {
    if (busy) return;
    setBusy(true);
    setMessage("");
    try {
      await fn();
    } catch (e) {
      setMessage(e.message);
    } finally {
      setBusy(false);
    }
  }
  return { busy, message, run, setMessage };
}
export function Note({ children }) {
  return (
    children && (
      <p role="status" className="notice">
        {children}
      </p>
    )
  );
}
export function Photo({
  src,
  alt,
  alternatives = [],
  loading = "lazy",
  fetchPriority,
}) {
  const [failed, setFailed] = useState([]);
  const sources = [src, ...alternatives]
    .filter(Boolean)
    .flatMap((url) => [catalogImages[url], url]);
  const source = sources.find((url) => url && !failed.includes(url));
  return source ? (
    <img
      src={source}
      alt={alt}
      loading={loading}
      fetchPriority={fetchPriority}
      decoding="async"
      onError={() => setFailed((previous) => [...previous, source])}
    />
  ) : (
    <span className="missing">
      <ImageIcon /> Image unavailable
    </span>
  );
}
export function Field({ label, ...props }) {
  return (
    <label>
      {label}
      <input required {...props} />
    </label>
  );
}
export function AddressFields({ address = {} }) {
  return (
    <div className="fields">
      {["street", "city", "state", "pincode", "country"].map((key) => (
        <Field
          key={key}
          name={key}
          defaultValue={
            address[key] || (key === "pincode" ? address.zip : "") || ""
          }
          label={
            key === "pincode"
              ? "Postal code"
              : key[0].toUpperCase() + key.slice(1)
          }
          {...(key === "pincode"
            ? { pattern: "[0-9]{4,}", inputMode: "numeric" }
            : {})}
        />
      ))}
    </div>
  );
}
export const formData = (e) =>
  Object.fromEntries(new FormData(e.currentTarget));
export const addressText = (a) =>
  [a.street, a.city, a.state, a.zip || a.pincode, a.country]
    .filter(Boolean)
    .join(", ");
export function Trail({ name }) {
  return (
    <nav className="trail" aria-label="Breadcrumb">
      <Link to="/">Home</Link> / <span>{name}</span>
    </nav>
  );
}
