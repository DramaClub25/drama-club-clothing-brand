
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import ProductConfigurator from "@/components/products/ProductConfigurator";
import CartLink from "@/components/cart/CartLink";

type ProductImage = {
  src: string;
  label: string;
  color?: string;
};


type UnavailableVariant = {
  variant_id: number;
  status: string;
  reason?: string;
};

type ProductWithPrintfulVariants = {
  printful_variants?: Record<
    string,
    Record<
      string,
      {
        variant_id: number;
        sync_variant_id: number;
      }
    >
  >;
  unavailable_variants?: Record<
    string,
    Record<string, UnavailableVariant>
  >;
};


export default async function ProductPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const supabase = await createClient();

  const { data: product, error } = await supabase
    .from("products")
    .select("*")
    .eq("slug", slug)
    .eq("is_active", true)
    .maybeSingle();

  if (error) {
    console.error("Product fetch error:", error);
  }


  if (!product) {
    return (
      <main className="min-h-screen bg-black text-white">
        <div className="flex min-h-screen flex-col items-center justify-center px-6 text-center">
          <p className="text-xs uppercase tracking-[0.3em] text-white/40">
            Drama Club Brand Clothing x Accessories
          </p>

          <h1 className="mt-5 font-serif text-5xl">
            Product Not Found
          </h1>

          <Link
            href="/shop"
            className="mt-8 border border-white/40 px-7 py-4 text-xs uppercase tracking-[0.2em] transition hover:bg-white hover:text-black"
          >
            Back to Shop
          </Link>
        </div>
      </main>
    );
  }


const productMappings =
  product as unknown as ProductWithPrintfulVariants;

const printfulVariants = productMappings.printful_variants;
const unavailableVariants =
  productMappings.unavailable_variants ?? {};


  const galleryImages: ProductImage[] =
    Array.isArray(product.images) && product.images.length > 0
      ? (product.images as ProductImage[])
      : product.image
        ? [{ src: product.image, label: "Product" }]
        : [];

  const sizes: string[] = Array.isArray(product.sizes)
    ? product.sizes
    : [];

  const colors: string[] = Array.isArray(product.colors)
    ? product.colors
    : [];

  return (
    <main className="bg-black text-white">
      {/* HEADER */}
      <header className="border-b border-white/10">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-5">
          <Link
            href="/shop"
            className="text-xs uppercase tracking-[0.2em] text-white/60 transition hover:text-white"
          >
            ← Back to Shop
          </Link>

          <CartLink />
        </div>
      </header>

      {/* PRODUCT */}
      <section className="mx-auto max-w-7xl px-6 py-12 md:py-20">
        <ProductConfigurator
          product={{
            id: product.id,
            name: product.name,
            price: Number(product.price),
            image: product.image || galleryImages[0]?.src || "",
            printful_variants: printfulVariants,
            unavailable_variants: unavailableVariants,
          }}
          category={product.category}
          description={
            product.description ||
            "Drama Club Brand Clothing and Accessories."
          }
          images={galleryImages}
          colors={colors}
          sizes={sizes}
        />
      </section>

      {/* STATEMENT */}
      <section className="border-y border-white/10 bg-white/[0.03]">
        <div className="mx-auto max-w-4xl px-6 py-24 text-center">
          <p className="text-xs uppercase tracking-[0.35em] text-white/40">
            Drama Club Brand Clothing x Accessories
          </p>

          <h2 className="mt-6 font-serif text-4xl leading-tight sm:text-5xl md:text-6xl">
            Drama Club Plays on the Stage of Life.
          </h2>

          <Link
            href="/shop"
            className="mt-9 inline-flex border border-white/40 px-7 py-4 text-xs uppercase tracking-[0.2em] transition hover:bg-white hover:text-black"
          >
            Continue Shopping
          </Link>
        </div>
      </section>
    </main>
  );
}
