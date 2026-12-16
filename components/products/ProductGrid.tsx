
"use client";

import { useState } from "react";
import Link from "next/link";
import type { MerchProduct } from "@/data/merch/types";

type ProductGridProps = {
  products: MerchProduct[];
};

export default function ProductGrid({
  products,
}: ProductGridProps) {
  const PRODUCTS_PER_PAGE = 12;

  const [currentPage, setCurrentPage] = useState(1);
  const [loadedExtra, setLoadedExtra] = useState(0);
  const [sortBy, setSortBy] = useState("featured");
  const [searchQuery, setSearchQuery] = useState("");

  // FILTER PRODUCTS
  const filteredProducts = products.filter((product) => {
    const query = searchQuery.trim().toLowerCase();

    if (!query) return true;

    return (
      product.name.toLowerCase().includes(query) ||
      product.category.toLowerCase().includes(query) ||
      product.description.toLowerCase().includes(query)
    );
  });

  // SORT PRODUCTS
  const sortedProducts = [...filteredProducts].sort((a, b) => {
    switch (sortBy) {
      case "price-low":
        return a.price - b.price;

      case "price-high":
        return b.price - a.price;

      case "az":
        return a.name.localeCompare(b.name);

      case "featured":
      case "newest":
      default:
        return 0;
    }
  });

  // PAGINATION
  const totalPages = Math.ceil(
    sortedProducts.length / PRODUCTS_PER_PAGE
  );

  const startIndex =
    (currentPage - 1) * PRODUCTS_PER_PAGE;

  const endIndex =
    startIndex + PRODUCTS_PER_PAGE + loadedExtra;

  const visibleProducts = sortedProducts.slice(
    startIndex,
    endIndex
  );

  const hasMoreProducts =
    endIndex < sortedProducts.length;

  const goToPage = (page: number) => {
    setCurrentPage(page);
    setLoadedExtra(0);

    window.scrollTo({
      top: 0,
      behavior: "smooth",
    });
  };

  return (
    <>
      {/* SEARCH + SORT */}
      <div className="mb-10 flex flex-col gap-5 border-b border-white/10 pb-6 md:flex-row md:items-center md:justify-between">
        {/* SEARCH */}
        <div className="relative w-full md:max-w-md">
          <svg
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-white/40"
          >
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-4-4" />
          </svg>

          <input
            type="search"
            value={searchQuery}
            onChange={(event) => {
              setSearchQuery(event.target.value);
              setCurrentPage(1);
              setLoadedExtra(0);
            }}
            placeholder="Search products..."
            aria-label="Search products"
            className="w-full border border-white/20 bg-black py-4 pl-12 pr-4 text-sm text-white placeholder:text-white/35 outline-none transition focus:border-white"
          />
        </div>

        {/* SORT */}
        <label className="flex shrink-0 items-center gap-3">
          <span className="text-xs uppercase tracking-[0.2em] text-white/40">
            Sort By
          </span>

          <select
            value={sortBy}
            onChange={(event) => {
              setSortBy(event.target.value);
              setCurrentPage(1);
              setLoadedExtra(0);
            }}
            className="cursor-pointer border border-white/20 bg-black px-4 py-3 text-xs uppercase tracking-[0.15em] text-white outline-none transition hover:border-white"
          >
            <option value="featured">Featured</option>
            <option value="newest">Newest</option>
            <option value="price-low">Price: Low → High</option>
            <option value="price-high">Price: High → Low</option>
            <option value="az">A → Z</option>
          </select>
        </label>
      </div>

      {/* SEARCH RESULTS COUNT */}
      {searchQuery.trim() && (
        <p className="mb-8 text-xs uppercase tracking-[0.15em] text-white/50">
          {sortedProducts.length}{" "}
          {sortedProducts.length === 1 ? "product" : "products"} found
          {" "}for "{searchQuery}"
        </p>
      )}

      {/* PRODUCT GRID */}
      {visibleProducts.length > 0 ? (
        <div className="grid grid-cols-1 gap-x-5 gap-y-14 sm:grid-cols-2 lg:grid-cols-3">
          {visibleProducts.map((product) => (
            <article key={product.slug} className="group">
              <Link href={`/products/${product.slug}`}>
                {/* IMAGE */}
                <div className="relative aspect-[4/5] overflow-hidden bg-white/5">
                  <img
                    src={product.image}
                    alt={product.name}
                    loading="lazy"
                    decoding="async"
                    className="h-full w-full object-cover transition duration-700 group-hover:scale-[1.03]"
                  />

                  {/* HOVER OVERLAY */}
                  <div className="absolute inset-0 flex items-end bg-black/0 p-5 transition duration-500 group-hover:bg-black/20">
                    <span className="translate-y-3 border border-white bg-white px-5 py-3 text-xs uppercase tracking-[0.2em] text-black opacity-0 transition duration-500 group-hover:translate-y-0 group-hover:opacity-100">
                      View Product
                    </span>
                  </div>
                </div>
              </Link>

              {/* PRODUCT INFO */}
              <div className="pt-5">
                <Link href={`/products/${product.slug}`}>
                  <h3 className="font-serif text-xl leading-tight transition hover:text-white/60">
                    {product.name}
                  </h3>
                </Link>

                <p className="mt-3 text-sm text-white/60">
                  ${product.price.toFixed(2)}
                </p>

                <Link
                  href={`/products/${product.slug}`}
                  className="mt-5 inline-block border-b border-white/40 pb-1 text-xs uppercase tracking-[0.2em] text-white/70 transition hover:border-white hover:text-white"
                >
                  Shop Product
                </Link>
              </div>
            </article>
          ))}
        </div>
      ) : (
        /* NO RESULTS */
        <div className="py-20 text-center">
          <h3 className="font-serif text-2xl text-white">
            No products found
          </h3>
          <p className="mt-3 text-sm text-white/50">
            Try another product name or category.
          </p>
          <button
            type="button"
            onClick={() => setSearchQuery("")}
            className="mt-6 border-b border-white/40 pb-1 text-xs uppercase tracking-[0.2em] text-white/70 transition hover:border-white hover:text-white"
          >
            Clear Search
          </button>
        </div>
      )}

      {/* PAGINATION */}
      {totalPages > 1 && (
        <div className="mt-16 flex items-center justify-center gap-2">
          <button
            type="button"
            onClick={() => goToPage(currentPage - 1)}
            disabled={currentPage === 1}
            className="px-4 py-3 text-xs uppercase tracking-[0.15em] text-white/50 transition hover:text-white disabled:cursor-not-allowed disabled:opacity-20"
          >
            ←
          </button>

          {Array.from(
            { length: totalPages },
            (_, index) => {
              const page = index + 1;

              return (
                <button
                  key={page}
                  type="button"
                  onClick={() => goToPage(page)}
                  className={`min-w-10 px-3 py-3 text-xs transition ${
                    currentPage === page
                      ? "bg-white text-black"
                      : "text-white/50 hover:text-white"
                  }`}
                >
                  {page}
                </button>
              );
            }
          )}

          <button
            type="button"
            onClick={() => goToPage(currentPage + 1)}
            disabled={currentPage === totalPages}
            className="px-4 py-3 text-xs uppercase tracking-[0.15em] text-white/50 transition hover:text-white disabled:cursor-not-allowed disabled:opacity-20"
          >
            →
          </button>
        </div>
      )}

      {/* LOAD MORE */}
      {hasMoreProducts && (
        <div className="mt-12 flex justify-center">
          <button
            type="button"
            onClick={() =>
              setLoadedExtra(
                (current) => current + PRODUCTS_PER_PAGE
              )
            }
            className="border border-white/30 px-8 py-4 text-xs uppercase tracking-[0.2em] text-white transition hover:border-white hover:bg-white hover:text-black"
          >
            Load More
          </button>
        </div>
      )}
    </>
  );
}
