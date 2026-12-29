import { BuddyPet } from "./BuddyPet";
import React, { useCallback, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  BrowserRouter,
  Link,
  NavLink,
  Navigate,
  Route,
  Routes,
  useLocation,
} from "react-router-dom";
import {
  Store,
  UserRound,
  ShoppingBag,
  Package,
  Bell,
  LayoutGrid,
  ArrowUp,
  Sun,
  Moon,
} from "lucide-react";
import { api } from "./api";
import { Session, Status, useShop } from "./shared";
import { SearchBar, Catalog, Details } from "./catalog";
import { Auth, Account } from "./account";
import { Cart } from "./cart";
import { Orders, Order } from "./orders";
import { Seller, Inbox, Buddy } from "./services";
import { Admin } from "./operations";
import "./style.css";

function Logo() {
  return (
    <Link className="logo" to="/" aria-label="Online Marketplace home">
      <Store aria-hidden="true" />
      Online Marketplace
    </Link>
  );
}
const departments = [
  "Cameras",
  "Smartphones",
  "Laptops",
  "Beauty",
  "Groceries",
];

function Footer() {
  const { user } = useShop();
  return (
    <footer className="market-footer">
      <button
        className="to-top"
        onClick={() => {
          document.querySelector("header .logo")?.focus();
          window.scrollTo(0, 0);
        }}
      >
        <ArrowUp size={15} /> Back to top
      </button>
      <div className="wrap footer-columns">
        <div>
          <Logo />
        </div>
        <nav aria-label="Footer departments">
          <h3>Shop by department</h3>
          {departments.map((category) => (
            <Link
              key={category}
              to={"/shop?category=" + encodeURIComponent(category)}
            >
              {category}
            </Link>
          ))}
        </nav>
        <nav aria-label="Footer account">
          <h3>Your account</h3>
          <Link to="/account">Account &amp; addresses</Link>
          <Link to="/notifications">Notifications</Link>
          {user?.role === "seller" && (
            <Link to="/seller">Seller dashboard</Link>
          )}
          {user?.role === "admin" && <Link to="/admin">Administration</Link>}
          {!user && <Link to="/register">Create account</Link>}
        </nav>
        <nav aria-label="Footer shopping">
          <h3>Shopping</h3>
          <Link to="/shop">Browse all products</Link>
          {(!user || user.role === "user") && (
            <>
              <Link to="/cart">Shopping cart</Link>
              <Link to="/orders">Track your orders</Link>
            </>
          )}
          <Link to="/buddy">Ask AI Buddy</Link>
        </nav>
      </div>
    </footer>
  );
}
function NotificationBell({ signedIn }) {
  const [count, setCount] = useState(0);
  useEffect(() => {
    if (!signedIn) return;
    let active = true,
      version = 0;
    async function refresh() {
      const current = ++version;
      try {
        const result = await api("/notifications/unread-count");
        if (active && version === current) setCount(result.count);
      } catch {
        /* Keep the last successful count until the next poll. */
      }
    }
    refresh();
    const timer = setInterval(refresh, 5000);
    window.addEventListener("inbox-read", refresh);
    return () => {
      active = false;
      clearInterval(timer);
      window.removeEventListener("inbox-read", refresh);
    };
  }, [signedIn]);
  return (
    <NavLink
      className="notification-bell"
      to="/notifications"
      aria-label={count ? count + " unread notifications" : "Notifications"}
    >
      <Bell size={20} />
      {count > 0 && <b>{count > 99 ? "99+" : count}</b>}
    </NavLink>
  );
}
function ThemeToggle() {
  const [dark, setDark] = useState(
    document.documentElement.dataset.theme === "dark",
  );
  const label = dark ? "Switch to light mode" : "Switch to dark mode";
  function toggle() {
    const next = dark ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    setDark(!dark);
    try {
      localStorage.setItem("marketplace-theme", next);
    } catch {
      // The selected theme still applies for this tab.
    }
  }
  return (
    <button
      className="theme-toggle"
      onClick={toggle}
      title={label}
      aria-label={label}
    >
      {dark ? <Sun size={19} /> : <Moon size={19} />}
    </button>
  );
}
function Header() {
  const { user, cart } = useShop();
  const shopping = !user || user.role === "user";
  return (
    <header>
      <div className="wrap mast">
        <Logo />
        <SearchBar />
        <div className="usernav">
          <ThemeToggle />
          <NotificationBell
            key={user?.email || "guest"}
            signedIn={Boolean(user)}
          />
          <Link
            aria-label={user ? "Your account" : "Sign in"}
            to={user ? "/account" : "/login"}
          >
            <UserRound size={18} />
            <span>{user?.username || "Sign in"}</span>
          </Link>
          {shopping && (
            <Link to="/orders" aria-label="Your orders">
              <Package size={19} />
              <span>Orders</span>
            </Link>
          )}
          {shopping && (
            <Link
              to="/cart"
              aria-label={
                "Cart" +
                (cart ? " with " + cart.totals.totalQuantity + " items" : "")
              }
            >
              <ShoppingBag size={18} />
              <span>Cart</span>
              {cart && <strong>{cart.totals.totalQuantity}</strong>}
            </Link>
          )}
        </div>
      </div>
      <nav className="wrap service-nav" aria-label="Marketplace services">
        <Link to="/shop">
          <LayoutGrid size={16} /> All departments
        </Link>
        {departments.map((category) => (
          <Link
            key={category}
            to={"/shop?category=" + encodeURIComponent(category)}
          >
            {category}
          </Link>
        ))}
        {user?.role === "seller" && (
          <NavLink to="/seller">Seller dashboard</NavLink>
        )}
        {user?.role === "admin" && (
          <NavLink to="/admin">Administration</NavLink>
        )}
      </nav>
    </header>
  );
}
function Guard({ children, buyer = false }) {
  const { user, ready, sessionError } = useShop(),
    loc = useLocation();
  if (!ready || sessionError)
    return <Status result={{ error: sessionError }} />;
  if (!user)
    return (
      <Navigate
        to="/login"
        replace
        state={{ back: loc.pathname + loc.search }}
      />
    );
  if (buyer && user.role !== "user")
    return (
      <p className="notice">Shopping is available with a customer account.</p>
    );
  return children;
}
function App() {
  const [footerVisible, setFooterVisible] = useState(false);
  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) =>
      setFooterVisible(entry.isIntersecting),
    );
    observer.observe(document.querySelector(".footer-columns"));
    return () => observer.disconnect();
  }, []);
  const loc = useLocation(),
    [user, setUser] = useState(null),
    [ready, setReady] = useState(false),
    [sessionError, setSessionError] = useState(null);
  const [cart, setCart] = useState(null),
    [cartError, setCartError] = useState(null),
    [revision, bump] = useState(0);
  const reloadCart = useCallback(() => bump((n) => n + 1), []);
  useEffect(() => {
    let active = true;
    const end = () => {
      setUser(null);
      setCart(null);
    };
    window.addEventListener("session-ended", end);
    api("/auth/me")
      .then((r) => active && setUser(r.user))
      .catch((e) => {
        if (active && ![401, 403].includes(e.status)) setSessionError(e);
      })
      .finally(() => active && setReady(true));
    return () => {
      active = false;
      window.removeEventListener("session-ended", end);
    };
  }, []);
  useEffect(() => {
    let active = true;
    setCart(null);
    setCartError(null);
    if (user?.role === "user")
      api("/cards")
        .then((r) => active && setCart(r.cart))
        .catch((e) => active && setCartError(e));
    return () => {
      active = false;
    };
  }, [user, revision]);
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [loc.pathname, loc.search]);
  function changeUser(u) {
    setSessionError(null);
    setReady(true);
    setUser(u);
  }
  return (
    <Session.Provider
      value={{
        user,
        setUser: changeUser,
        cart,
        setCart,
        reloadCart,
        cartError,
        ready,
        sessionError,
      }}
    >
      <a className="skip" href="#content">
        Skip to content
      </a>
      <Header />
      <main id="content" className="wrap">
        <Routes>
          <Route path="/" element={<Catalog home />} />
          <Route path="/shop" element={<Catalog />} />
          <Route path="/product/:id" element={<Details key={loc.pathname} />} />
          <Route
            path="/admin"
            element={
              <Guard>
                <Admin />
              </Guard>
            }
          />
          <Route path="/seller" element={<Seller />} />
          <Route path="/buddy" element={<Buddy />} />
          <Route
            path="/notifications"
            element={
              <Guard>
                <Inbox />
              </Guard>
            }
          />
          <Route path="/login" element={<Auth />} />
          <Route path="/register" element={<Auth register />} />
          <Route
            path="/account"
            element={
              <Guard>
                <Account />
              </Guard>
            }
          />
          <Route
            path="/cart"
            element={
              <Guard buyer>
                <Cart />
              </Guard>
            }
          />
          <Route
            path="/checkout"
            element={
              <Guard buyer>
                <Cart checkout />
              </Guard>
            }
          />
          <Route
            path="/orders"
            element={
              <Guard buyer>
                <Orders />
              </Guard>
            }
          />
          <Route
            path="/orders/:id"
            element={
              <Guard buyer>
                <Order />
              </Guard>
            }
          />
          <Route
            path="*"
            element={
              <section>
                <h1>Page not found.</h1>
                <Link to="/">Return home</Link>
              </section>
            }
          />
        </Routes>
      </main>
      <Footer />
      {loc.pathname !== "/buddy" && !footerVisible && (
        <Link
          className="buddy-launcher"
          to="/buddy"
          aria-label="Open AI Buddy shopping assistant"
        >
          <span className="pet-greeting">Need shopping help?</span>
          <BuddyPet />
          <span>AI Buddy</span>
        </Link>
      )}
    </Session.Provider>
  );
}
createRoot(document.getElementById("root")).render(
  <BrowserRouter>
    <App />
  </BrowserRouter>,
);
