
import Link from "next/link";
import Header from "@/components/layout/Header";
import Footer from "@/components/layout/Footer";
import ProductGrid from "@/components/products/ProductGrid";
import { createClient } from "@/lib/supabase/server";
import type { MerchProduct } from "@/data/merch/types";

const categories = [
  { name: "Knit Sweaters", href: "/collections/knit-sweaters" },
  { name: "T-Shirts", href: "/collections/t-shirts" },
  { name: "Hoodies", href: "/collections/hoodies" },
  { name: "Jackets", href: "/collections/jackets" },
  { name: "Joe Gans", href: "/collections/joe-gans" },
  { name: "Bottoms", href: "/collections/bottoms" },
  { name: "Shirts", href: "/collections/shirts" },
  { name: "Femme", href: "/collections/femme" },
  { name: "Kids", href: "/collections/kids" },
  { name: "Accessories", href: "/collections/accessories" },
];

function dailyHash(value: string) {
  let hash = 0;

  for (let i = 0; i < value.length; i++) {
    hash = (hash * 31 + value.charCodeAt(i)) | 0;
  }

  return Math.abs(hash);
}

export default async function ShopPage() {
  const supabase = await createClient();

  const { data: databaseProducts, error } = await supabase
    .from("products")
    .select(
      "id, name, slug, description, price, image, images, category, sizes"
    )
    .eq("is_active", true)
    .not("image", "is", null);

  if (error) {
    console.error("Featured products error:", error);
    throw new Error("Unable to load featured products.");
  }

  const products: MerchProduct[] = (databaseProducts ?? []).map(
    (product) => ({
      id: product.id,
      name: product.name,
      slug: product.slug,
      description: product.description ?? "",
      price: Number(product.price),
      image: product.image!,
      images: product.images ?? [],
      category: product.category,
      sizes: product.sizes ?? [],
    })
  );

  // Rotate the featured selection daily, while keeping it
  // consistent throughout the day.
  const today = new Date().toISOString().slice(0, 10);

  const featuredProducts = [...products]
    .sort(
      (a, b) =>
        dailyHash(`${today}:${a.id}`) -
        dailyHash(`${today}:${b.id}`)
    )
    .slice(0, 9);

  return (
    <main className="bg-black text-white">
      <Header />

      {/* SHOP HERO */}
      <section className="border-b border-white/10">
        <div className="mx-auto max-w-7xl px-6 py-24 text-center md:py-32">
          <p className="mb-5 text-xs uppercase tracking-[0.35em] text-white/50">
            Drama Club Brand Clothing × Accessories
          </p>

          <h1 className="font-serif text-5xl tracking-tight sm:text-6xl md:text-8xl">
            Shop
          </h1>

          <div className="mx-auto mt-7 h-px w-16 bg-white/70" />

          <p className="mx-auto mt-7 max-w-2xl text-sm leading-7 text-white/60 sm:text-base">
            Clothing, accessories, and statement pieces made for those who
            understand that style is part of the story.
          </p>
        </div>
      </section>

      {/* CATEGORY NAVIGATION */}
      <nav
        aria-label="Shop categories"
        className="border-b border-white/10"
      >
        <div className="mx-auto flex max-w-7xl gap-8 overflow-x-auto px-6 py-6 whitespace-nowrap">
          <Link
            href="/shop"
            aria-current="page"
            className="shrink-0 text-xs uppercase tracking-[0.2em] text-white"
          >
            All
          </Link>

          {categories.map((category) => (
            <Link
              key={category.name}
              href={category.href}
              className="shrink-0 text-xs uppercase tracking-[0.2em] text-white/50 transition hover:text-white"
            >
              {category.name}
            </Link>
          ))}
        </div>
      </nav>

      {/* FEATURED PRODUCTS */}
      <section className="mx-auto max-w-7xl px-6 pb-12 pt-16 md:pt-24">
        <div className="mb-10 flex items-end justify-between gap-4">
          <div>
            <p className="mb-3 text-xs uppercase tracking-[0.3em] text-white/40">
              Handpicked from the collection
            </p>

            <h2 className="font-serif text-4xl sm:text-5xl">
              Discover the Collection
            </h2>
          </div>

          <span className="hidden text-xs uppercase tracking-[0.2em] text-white/40 sm:block">
            Featured Pieces
          </span>
        </div>

        {featuredProducts.length > 0 ? (
          <ProductGrid products={featuredProducts} />
        ) : (
          <p className="py-16 text-center text-white/50">
            Products are coming soon.
          </p>
        )}

        <div className="mt-16 flex justify-center">
          <Link
            href="/shop/all"
            className="border border-white/50 px-10 py-5 text-xs uppercase tracking-[0.25em] transition hover:bg-white hover:text-black"
          >
            Explore the Full Collection
          </Link>
        </div>
      </section>

      <Footer />
    </main>
  );
}
