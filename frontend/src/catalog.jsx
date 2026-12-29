import React, { useEffect, useState } from "react";
import {
  Link,
  useParams,
  useSearchParams,
  useNavigate,
  useLocation,
} from "react-router-dom";
import {
  ArrowUpRight,
  ArrowRight,
  Search,
  SlidersHorizontal,
  ShoppingBag,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import previewProducts from "./catalog-preview.json";
import { api, money } from "./api";
import {
  useData,
  useAction,
  useShop,
  Trail,
  Photo,
  Status,
  Note,
  Field,
} from "./shared";

function Hero() {
  return (
    <div className="store-promos">
      <section className="hero">
        <div className="hero-photo" />
        <div className="hero-copy">
          <span className="eyebrow">
            <i /> THE CAMERA EDIT
          </span>
          <h1>
            Focus on
            <br />
            <em>the details.</em>
          </h1>
          <Link className="primary" to="/shop?q=camera">
            Explore cameras <ArrowUpRight size={17} />
          </Link>
        </div>
      </section>
      <Link className="audio-feature" to="/shop?category=Mobile+Accessories">
        <span className="eyebrow">Mobile accessories</span>
        <strong>
          Plug in.
          <br />
          Tune out.
        </strong>
        <span className="feature-link">
          Shop accessories <ArrowRight size={16} />
        </span>
      </Link>
    </div>
  );
}
function useCatalogData(path) {
  const [revision, setRevision] = useState(0);
  const result = useData(path, revision);
  const status = result.error?.status;
  const unavailable = Boolean(
    result.error &&
    (!status || status >= 500 || status === 408 || status === 429),
  );
  function retry() {
    setRevision((value) => value + 1);
  }
  useEffect(() => {
    if (!unavailable) return;
    const timer = setTimeout(retry, 6000);
    return () => clearTimeout(timer);
  }, [unavailable, path]);
  return { ...result, unavailable, retry };
}

function CatalogProgress({ result, preview }) {
  return (
    <div className="catalog-progress" role="status">
      <span>
        {preview && "Preview · "}
        {result.unavailable
          ? "Reconnecting to the store…"
          : "Updating prices and availability…"}
      </span>
      {result.unavailable && <button onClick={result.retry}>Retry now</button>}
    </div>
  );
}

function ProductCard({ p, priority, preview }) {
  const { user, setCart } = useShop();
  const navigate = useNavigate();
  const action = useAction();
  function addItem() {
    if (!user)
      return navigate("/login", { state: { back: "/product/" + p._id } });
    action.run(async () => {
      const result = await api("/cards/items", "POST", {
        productId: p._id,
        qty: 1,
      });
      setCart(result.cart);
      action.setMessage("Added to cart.");
    });
  }
  return (
    <article className="store-card">
      <Link className="product" to={"/product/" + p._id}>
        <div className="product-photo">
          <Photo
            loading={priority ? "eager" : "lazy"}
            fetchPriority={priority ? "high" : undefined}
            src={p.images?.[0]?.thumbnail || p.images?.[0]?.url}
            alternatives={p.images?.map((image) => image.url)}
            alt={p.title}
          />
        </div>
        <div className="product-copy">
          <small>{p.category}</small>
          <h3>{p.title}</h3>
          <div className="between">
            <strong>{money(p.price)}</strong>
            <span className="round">
              <ArrowUpRight size={16} />
            </span>
          </div>
        </div>
      </Link>
      {(!user || user.role === "user") && (
        <div className="card-actions">
          <button
            onClick={addItem}
            disabled={preview || action.busy || p.stock === 0}
          >
            <ShoppingBag size={15} />
            {preview
              ? "Checking stock…"
              : p.stock === 0
                ? "Out of stock"
                : "Add to cart"}
          </button>
          <Note>{action.message}</Note>
        </div>
      )}
    </article>
  );
}
export function Catalog({ home = false }) {
  const [query, setQuery] = useSearchParams(),
    nav = useNavigate();
  const [open, setOpen] = useState(false);
  const page = Math.max(0, parseInt(query.get("page")) || 0),
    size = 8;
  const params = new URLSearchParams(query);
  params.delete("page");
  params.set("skip", page * size);
  params.set("limit", size + 1);
  const result = useCatalogData("/products?" + params);
  const pending = !result.data && (!result.error || result.unavailable);
  const preview =
    pending &&
    page === 0 &&
    !["category", "q", "minprice", "maxprice"].some((key) => query.get(key));
  const items = preview ? previewProducts : result.data?.data;
  const categoryList = useData(open ? "/products/categories" : null);
  const [categories, setCategories] = useState([]);
  useEffect(() => {
    if (items)
      setCategories((prev) => [
        ...new Set([...prev, ...items.map((p) => p.category).filter(Boolean)]),
      ]);
  }, [items]);
  function update(changes) {
    const next = new URLSearchParams(query);
    next.delete("page");
    for (const [k, v] of Object.entries(changes))
      v ? next.set(k, v) : next.delete(k);
    if (home) nav("/shop?" + next);
    else setQuery(next);
  }
  return (
    <>
      {home ? <Hero /> : <Trail name="Shop" />}
      <nav className="departments" aria-label="Shop by department">
        {[
          ["Cameras", "camera"],
          ["Smartphones", "phone"],
          ["Laptops", "laptop"],
          ["Mens Shoes", "shoes"],
          ["Mens Watches", "watch"],
          ["Womens Bags", "bag"],
        ].map(([category, image]) => (
          <Link
            key={category}
            to={"/shop?category=" + encodeURIComponent(category)}
            aria-current={
              query.get("category") === category ? "page" : undefined
            }
          >
            <img src={"/media/" + image + ".jpg"} alt="" />
            {category.replace("Mens ", "Men?s ").replace("Womens ", "Women?s ")}
          </Link>
        ))}
      </nav>
      <section className="collection">
        <div className="between title-row">
          <div>
            <span className="eyebrow">
              <i /> THE MARKETPLACE
            </span>
            <h2>
              {home
                ? "Featured products"
                : query.get("q")
                  ? "Search results"
                  : "Shop all products"}
              <b>.</b>
            </h2>
          </div>
          <button
            className="soft"
            onClick={() => setOpen(!open)}
            aria-expanded={open}
          >
            <SlidersHorizontal size={16} /> Filters
          </button>
        </div>
        <div className="tools">
          <div className="chips">
            <button
              className={!query.get("category") ? "chosen" : ""}
              onClick={() => update({ category: "" })}
            >
              All products
            </button>
            {categories.map((c) => (
              <button
                key={c}
                className={query.get("category") === c ? "chosen" : ""}
                onClick={() => update({ category: c })}
              >
                {c}
              </button>
            ))}
          </div>
        </div>
        {open && (
          <form
            className="filters"
            key={query.toString()}
            onSubmit={(e) => {
              e.preventDefault();
              update(Object.fromEntries(new FormData(e.currentTarget)));
            }}
          >
            <label>
              Category
              <select
                name="category"
                defaultValue={query.get("category") || ""}
              >
                <option value="">All categories</option>
                {(categoryList.data?.categories || categories).map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </label>
            {["minprice", "maxprice"].map((key, i) => (
              <Field
                key={key}
                label={i ? "Maximum price (₹)" : "Minimum price (₹)"}
                type="number"
                min="0"
                step="any"
                name={key}
                required={false}
                defaultValue={query.get(key) || ""}
              />
            ))}
            <button>Apply filters</button>
            <Link to="/shop">Clear filters</Link>
          </form>
        )}
        {query.get("q") && (
          <p>
            Results for “{query.get("q")}” ·{" "}
            <Link to="/shop">Clear search</Link>
          </p>
        )}
        {pending && <CatalogProgress result={result} preview={preview} />}
        {pending && !preview ? null : !items ? (
          <Status result={result} />
        ) : items.length ? (
          <div className="grid">
            {items.slice(0, size).map((p, index) => (
              <ProductCard
                preview={preview}
                key={p._id}
                p={p}
                priority={!home && index === 0}
              />
            ))}
          </div>
        ) : (
          <p className="notice">
            No products found. <Link to="/shop">Browse all products</Link>
          </p>
        )}
        {(page > 0 || items?.length > size) && (
          <div className="pager">
            <button disabled={!page} onClick={() => update({ page: page - 1 })}>
              <ChevronLeft /> Previous
            </button>
            Page {page + 1}
            <button
              disabled={!items || items.length <= size}
              onClick={() => update({ page: page + 1 })}
            >
              Next <ChevronRight />
            </button>
          </div>
        )}
      </section>
    </>
  );
}
export function SearchBar() {
  const nav = useNavigate(),
    loc = useLocation();
  return (
    <form
      key={loc.search}
      className="search"
      role="search"
      onSubmit={(e) => {
        e.preventDefault();
        nav(
          "/shop?q=" +
            encodeURIComponent(new FormData(e.currentTarget).get("q").trim()),
        );
      }}
    >
      <button aria-label="Search">
        <Search size={17} />
      </button>
      <input
        aria-label="Search products"
        type="search"
        name="q"
        defaultValue={new URLSearchParams(loc.search).get("q") || ""}
        placeholder="Search products"
      />
    </form>
  );
}
export function Details() {
  const { id } = useParams(),
    result = useCatalogData("/products/" + id);
  const preview = !result.data && (!result.error || result.unavailable);
  const p = preview
    ? previewProducts.find((item) => item._id === id)
    : result.data?.product;
  const [index, setIndex] = useState(0),
    [qty, setQty] = useState(1);
  const { user, setCart, ready } = useShop(),
    action = useAction(),
    nav = useNavigate();
  if (!p)
    return preview ? (
      <CatalogProgress result={result} />
    ) : (
      <Status result={result} />
    );
  return (
    <>
      <Trail name={p.title} />
      <div className="detail">
        <div>
          <div className="gallery">
            <Photo
              loading="eager"
              fetchPriority="high"
              src={p.images?.[index]?.url}
              alternatives={[
                p.images?.[index]?.thumbnail,
                ...(p.images || []).map((image) => image.url),
              ]}
              alt={p.title}
            />
          </div>
          {p.images?.length > 1 && (
            <div className="thumbs">
              {p.images.map((img, i) => (
                <button
                  key={i}
                  aria-label={"View image " + (i + 1)}
                  aria-pressed={i === index}
                  onClick={() => setIndex(i)}
                >
                  <Photo src={img.thumbnail || img.url} alt={p.title} />
                </button>
              ))}
            </div>
          )}
        </div>
        <section>
          <span className="eyebrow">{p.category}</span>
          <h1>{p.title}</h1>
          <h2>{money(p.price)}</h2>
          <p>{p.description}</p>
          <hr />
          {preview ? (
            <CatalogProgress preview result={result} />
          ) : (
            <p>
              {p.stock === null
                ? "Available on demand"
                : p.stock > 0
                  ? p.stock + " in stock"
                  : "Out of stock"}
            </p>
          )}
          {!preview && (
            <form
              className="inline"
              onSubmit={(e) => {
                e.preventDefault();
                if (!user)
                  return nav("/login", { state: { back: "/product/" + id } });
                action.run(async () => {
                  setCart(
                    (await api("/cards/items", "POST", { productId: id, qty }))
                      .cart,
                  );
                  action.setMessage("Added to your cart.");
                });
              }}
            >
              <Field
                label="Quantity"
                type="number"
                min="1"
                max={p.stock ?? undefined}
                value={qty}
                onChange={(e) => setQty(Number(e.target.value))}
              />
              <button
                className="primary"
                disabled={
                  !ready ||
                  action.busy ||
                  p.stock === 0 ||
                  (user && user.role !== "user")
                }
              >
                <ShoppingBag size={18} /> Add to cart
              </button>
            </form>
          )}
          <Note>{action.message}</Note>
          <Link to="/cart">
            View cart <ArrowRight size={14} />
          </Link>
        </section>
      </div>
    </>
  );
}
