
"use client";

import { useState } from "react";
import ProductGallery from "@/components/products/ProductGallery";
import ProductOptions from "@/components/products/ProductOptions";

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

type ProductConfiguratorProps = {
  product: {
    id: string;
    name: string;
    price: number;
    image: string;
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
  category: string;
  description: string;
  images: ProductImage[];
  colors: string[];
  sizes: string[];
};

function formatDescription(description: string) {
  return description
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>\s*<p[^>]*>/gi, "\n\n")
    .replace(/<\/?p[^>]*>/gi, "")
    .replace(/&nbsp;/gi, " ")
    .trim();
}

export default function ProductConfigurator({
  product,
  category,
  description,
  images,
  colors,
  sizes,
}: ProductConfiguratorProps) {
  const [selectedColor, setSelectedColor] = useState(
    colors[0] || ""
  );

  const filteredImages = selectedColor
    ? images.filter(
        (image) =>
          image.color?.toLowerCase() === selectedColor.toLowerCase()
      )
    : images;

  const unassignedImages = images.filter(
    (image) => !image.color
  );

  const visibleImages =
    filteredImages.length > 0
      ? filteredImages
      : unassignedImages.length > 0
        ? unassignedImages
        : images;

  const cartImage = visibleImages[0]?.src || product.image;

  return (
    <div className="grid grid-cols-1 gap-12 md:grid-cols-2 md:gap-16 lg:gap-24">
      {/* IMAGE */}
      <div>
        <ProductGallery images={visibleImages} />

        <p className="mt-4 text-xs uppercase tracking-[0.2em] text-white/30">
          Drama Club Brand Clothing x Accessories
        </p>
      </div>

      {/* PRODUCT INFORMATION */}
      <div className="flex flex-col justify-center">
        <p className="text-xs uppercase tracking-[0.3em] text-white/40">
          {category}
        </p>

        <h1 className="mt-5 font-serif text-4xl leading-tight sm:text-5xl lg:text-6xl">
          {product.name}
        </h1>

        <p className="mt-7 text-2xl text-white/90">
          ${product.price.toFixed(2)}
        </p>

        <div className="mt-8 max-w-xl whitespace-pre-line text-sm leading-7 text-white/60">
          {formatDescription(description)}
        </div>

        <ProductOptions
          product={{
            ...product,
            image: cartImage,
          }}
          sizes={sizes}
          colors={colors}
          selectedColor={selectedColor}
          onColorChange={setSelectedColor}
        />

        {/* DETAILS */}
        <div className="mt-10 border-t border-white/10">
          <div className="border-b border-white/10 py-5">
            <p className="text-xs uppercase tracking-[0.2em]">
              Product Details
            </p>

            <p className="mt-3 text-sm leading-6 text-white/50">
              Authentic Drama Club Brand merchandise. Product
              availability, materials, sizing, and care information
              will be managed through the store.
            </p>
          </div>

          <div className="py-5">
            <p className="text-xs uppercase tracking-[0.2em]">
              Shipping & Returns
            </p>

            <p className="mt-3 text-sm leading-6 text-white/50">
              Please review our shipping and return policies before
              completing your purchase.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
