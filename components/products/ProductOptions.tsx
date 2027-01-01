"use client";

import { useState } from "react";
import { useCart } from "@/components/cart/CartContext";

type PrintfulVariant = {
  variant_id: number;
  sync_variant_id: number;
};

type UnavailableVariant = {
  variant_id?: number;
  status?: string;
  reason?: string;
};

type ProductOptionsProps = {
  product: {
    id: string;
    name: string;
    price: number;
    image: string;
    printful_variants?: Record<
      string,
      Record<string, PrintfulVariant>
    >;
    unavailable_variants?: Record<
      string,
      Record<string, UnavailableVariant>
    >;
  };
  sizes: string[];
  colors: string[];
  selectedColor: string;
  onColorChange: (color: string) => void;
};

const colorSwatches: Record<string, string> = {
  Black: "#171717",
  White: "#FFFFFF",
  "Forest Green": "#31543B",
  Navy: "#172B4D",
  Red: "#B3262D",
  Pink: "#E8A4B8",
  Gray: "#808080",
  "Royal Blue": "#2455A4",
  "Black Heather": "#171717",
};

export default function ProductOptions({
  product,
  sizes,
  colors,
  selectedColor,
  onColorChange,
}: ProductOptionsProps) {
  const { addToCart } = useCart();

  const [selectedSize, setSelectedSize] = useState("");
  const [quantity, setQuantity] = useState(1);
  const [added, setAdded] = useState(false);

  const variantsByColor = product.printful_variants ?? {};
  const unavailableByColor = product.unavailable_variants ?? {};

  const selectedColorVariants =
    variantsByColor[selectedColor] ??
    (Object.keys(variantsByColor).length === 1
      ? Object.values(variantsByColor)[0]
      : undefined);

  const selectedColorUnavailable =
    unavailableByColor[selectedColor] ??
    ((colors.length === 1 && selectedColor === colors[0]) ||
    (colors.length === 0 &&
      Object.keys(unavailableByColor).length === 1)
      ? Object.values(unavailableByColor)[0]
      : undefined);

  const isSizeUnavailable = (size: string) => {
    const variant = selectedColorVariants?.[size];
    const unavailable = selectedColorUnavailable?.[size];

    const variantId = Number(variant?.variant_id);

    const missingMapping =
      !Number.isInteger(variantId) || variantId <= 0;

    const markedUnavailable =
      unavailable && unavailable.status !== "available";

    return missingMapping || Boolean(markedUnavailable);
  };

  const isColorUnavailable = (color: string) => {
    if (sizes.length === 0) return false;

  const unavailable =
    unavailableByColor[color] ??
    ((colors.length === 1 && color === colors[0]) ||
    (colors.length === 0 &&
      Object.keys(unavailableByColor).length === 1)
      ? Object.values(unavailableByColor)[0]
      : undefined);

    return sizes.every((size) => {
      const entry = unavailable?.[size];

      return Boolean(
        entry && entry.status !== "available"
      );
    });
  };

  const handleColorChange = (color: string) => {
    setSelectedSize("");
    onColorChange(color);
  };

  const handleDecrease = () => {
    setQuantity((current) => Math.max(1, current - 1));
  };

  const handleIncrease = () => {
    setQuantity((current) => Math.min(10, current + 1));
  };


  const handleAddToCart = () => {
    if (sizes.length > 0 && !selectedSize) return;
    if (colors.length > 0 && !selectedColor) return;

    const colorKey =
      selectedColor ||
      (Object.keys(variantsByColor).length === 1
        ? Object.keys(variantsByColor)[0]
        : "");

    const colorVariants = variantsByColor[colorKey];

    const sizeKey =
      selectedSize ||
      (colorVariants && Object.keys(colorVariants).length === 1
        ? Object.keys(colorVariants)[0]
        : "");

    const variant = colorVariants?.[sizeKey];

    const unavailable =
      unavailableByColor[colorKey]?.[sizeKey];

    if (
      unavailable &&
      unavailable.status !== "available"
    ) {
      console.error("This variant is currently unavailable.");
      return;
    }

    const variantId = Number(variant?.variant_id);

    if (!Number.isInteger(variantId) || variantId <= 0) {
      console.error(
        `Missing or invalid Printful mapping for ${product.name}.`
      );
      return;
    }

    addToCart(
      {
        id: product.id,
        name: product.name,
        price: product.price,
        image: product.image,
        variantId,
        ...(sizeKey ? { size: sizeKey } : {}),
        ...(colorKey ? { color: colorKey } : {}),
      },
      quantity
    );

    setAdded(true);

    setTimeout(() => {
      setAdded(false);
    }, 2000);
  };


  
const selectedUnavailable =
  Boolean(selectedSize) && isSizeUnavailable(selectedSize);

  return (
    <>
      {/* COLOR */}
      {colors.length > 0 && (
        <div className="mt-10">
          <div className="mb-4 flex items-center justify-between">
            <p className="text-xs uppercase tracking-[0.2em]">
              Select Color
            </p>

            <p className="text-xs text-white/50">
              {selectedColor}
            </p>
          </div>

          <div className="flex flex-wrap gap-5">
            {colors.map((color) => {
              const isSelected = selectedColor === color;
              const isUnavailable = isColorUnavailable(color);
              const swatch = colorSwatches[color] || "#808080";

              return (
                <button
                  key={color}
                  type="button"
                  onClick={() => handleColorChange(color)}
                  disabled={isUnavailable}
                  aria-label={`Select ${color}`}
                  aria-pressed={isSelected}
                  className="flex flex-col items-center gap-2 disabled:cursor-not-allowed disabled:opacity-30"
                >
                  <span
                    className={`flex h-10 w-10 items-center justify-center rounded-full border-2 transition ${
                      isSelected
                        ? "border-white ring-2 ring-white/40 ring-offset-2 ring-offset-black"
                        : "border-white/20 hover:border-white/60"
                    }`}
                    style={{ backgroundColor: swatch }}
                  >
                    {isSelected && (
                      <span
                        className={
                          color === "White" || color === "Pink"
                            ? "text-black"
                            : "text-white"
                        }
                      >
                        ✓
                      </span>
                    )}
                  </span>

                  <span className="text-xs text-white/60">
                    {color}
                    {isUnavailable ? " (Sold Out)" : ""}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* SIZE */}
      {sizes.length > 0 && (
        <div className="mt-10">
          <div className="mb-4 flex items-center justify-between">
            <p className="text-xs uppercase tracking-[0.2em]">
              Select Size
            </p>

            <button
              type="button"
              className="text-xs text-white/40 underline underline-offset-4"
            >
              Size Guide
            </button>
          </div>

          <div className="grid grid-cols-4 gap-2">
            {sizes.map((size) => {
              const unavailable = isSizeUnavailable(size);
              const isSelected = selectedSize === size;

              return (
                <button
                  key={size}
                  type="button"
                  onClick={() => setSelectedSize(size)}
                  disabled={unavailable}
                  aria-pressed={isSelected}
                  aria-label={
                    unavailable
                      ? `${size}, currently unavailable`
                      : `Select size ${size}`
                  }
                  className={`border py-4 text-sm transition disabled:cursor-not-allowed disabled:border-white/10 disabled:bg-white/5 disabled:text-white/25 disabled:line-through ${
                    isSelected
                      ? "border-white bg-white text-black"
                      : "border-white/20 text-white hover:border-white"
                  }`}
                >
                  {size}
                </button>
              );
            })}
          </div>

          {sizes.some(isSizeUnavailable) && (
            <p className="mt-3 text-xs text-white/50">
              Some sizes are currently unavailable.
            </p>
          )}
        </div>
      )}

      {/* QUANTITY */}
      <div className="mt-8">
        <p className="mb-4 text-xs uppercase tracking-[0.2em]">
          Quantity
        </p>

        <div className="flex w-fit items-center border border-white/20">
          <button
            type="button"
            onClick={handleDecrease}
            aria-label="Decrease quantity"
            className="px-5 py-3 text-lg text-white/60 transition hover:text-white disabled:opacity-30"
            disabled={quantity <= 1}
          >
            −
          </button>

          <span className="min-w-12 text-center text-sm">
            {quantity}
          </span>

          <button
            type="button"
            onClick={handleIncrease}
            aria-label="Increase quantity"
            className="px-5 py-3 text-lg text-white/60 transition hover:text-white disabled:opacity-30"
            disabled={quantity >= 10}
          >
            +
          </button>
        </div>
      </div>

      {/* ADD TO CART */}
      <button
        type="button"
        onClick={handleAddToCart}
        disabled={
          (sizes.length > 0 && !selectedSize) ||
          (colors.length > 0 && !selectedColor) ||
          selectedUnavailable
        }
        className="mt-8 w-full bg-white px-8 py-5 text-sm font-medium uppercase tracking-[0.2em] text-black transition hover:bg-white/80 disabled:cursor-not-allowed disabled:bg-white/30 disabled:text-white/50"
      >
        {added
          ? "Added to Cart ✓"
          : selectedUnavailable
            ? "Currently Unavailable"
            : sizes.length > 0 && !selectedSize
              ? "Select a Size"
              : colors.length > 0 && !selectedColor
                ? "Select a Color"
                : "Add to Cart"}
      </button>
    </>
  );
}
