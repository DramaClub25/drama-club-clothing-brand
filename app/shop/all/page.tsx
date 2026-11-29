
import Header from "@/components/layout/Header";
import Footer from "@/components/layout/Footer";
import ProductGrid from "@/components/products/ProductGrid";
import { createClient } from "@/lib/supabase/server";
import type { MerchProduct } from "@/data/merch/types";

export default async function ShopAllPage() {
  const supabase = await createClient();

  const { data: databaseProducts, error } = await supabase
    .from("products")
    .select(
      "id, name, slug, description, price, image, images, category, sizes"
    )
    .eq("is_active", true)
    .not("image", "is", null)
    .order("created_at", { ascending: false });

  if (error) {
    console.error("Shop All products error:", error);
    throw new Error("Unable to load shop products.");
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

  return (
    <main className="bg-black text-white">
      <Header />

      <section className="border-b border-white/10">
        <div className="mx-auto max-w-7xl px-6 py-20 text-center md:py-28">
          <p className="mb-5 text-xs uppercase tracking-[0.35em] text-white/50">
            Drama Club Brand Clothing × Accessories
          </p>
          <h1 className="font-serif text-5xl sm:text-6xl md:text-8xl">
            Shop All
          </h1>
          <p className="mx-auto mt-7 max-w-2xl text-sm leading-7 text-white/60">
            Explore the complete Drama Club collection.
            Find your next statement piece.
          </p>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-6 pb-8 pt-16">
        <p className="mb-2 text-xs uppercase tracking-[0.3em] text-white/40">
          The Complete Collection
        </p>
        <h2 className="font-serif text-4xl sm:text-5xl">
          All Products
        </h2>
        <p className="mt-3 text-xs uppercase tracking-[0.2em] text-white/40">
          {products.length} Pieces
        </p>
      </section>

      <section className="mx-auto max-w-7xl px-6 pb-24">
        <ProductGrid products={products} />
      </section>

      <Footer />
    </main>
  );
}
