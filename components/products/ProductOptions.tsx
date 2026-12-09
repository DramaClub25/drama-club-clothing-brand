
"use client";

import { useState } from "react";
import { useCart } from "@/components/cart/CartContext";

type PrintfulVariant = {
  variant_id: number;
  sync_variant_id: number;
};

type ProductOptionsProps = {
  product: {
    id: string;
    name: string;
    price: number;
    image: string;
    printful_variants?: Record<string, Record<string, PrintfulVariant>>;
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

  const handleDecrease = () => {
    setQuantity((current) => Math.max(1, current - 1));
  };

  const handleIncrease = () => {
    setQuantity((current) => Math.min(10, current + 1));
  };

  const handleAddToCart = () => {
    if (sizes.length > 0 && !selectedSize) return;
    if (colors.length > 0 && !selectedColor) return;

const variantsByColor = product.printful_variants ?? {};

const selectedColorVariants =
  variantsByColor[selectedColor] ??
  (Object.keys(variantsByColor).length === 1
    ? Object.values(variantsByColor)[0]
    : undefined);

const variantId = selectedSize
  ? selectedColorVariants?.[selectedSize]?.variant_id
  : undefined;

    console.log("Selected color:", selectedColor);
    console.log("Selected size:", selectedSize);
    console.log("Variant mapping:", product.printful_variants);
    console.log("Selected variant ID:", variantId);

    if (
      sizes.length > 0 &&
      colors.length > 0 &&
      (!Number.isInteger(variantId) || Number(variantId) <= 0)
    ) {
      console.error(
        "Missing or invalid Printful variant for selected color and size."
      );
      return;
    }

    addToCart(
      {
        id: product.id,
        name: product.name,
        price: product.price,
        image: product.image,
        ...(variantId ? { variantId: Number(variantId) } : {}),
        ...(selectedSize ? { size: selectedSize } : {}),
        ...(selectedColor ? { color: selectedColor } : {}),
      },
      quantity
    );

    setAdded(true);

    setTimeout(() => {
      setAdded(false);
    }, 2000);
  };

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
              const swatch = colorSwatches[color] || "#808080";

              return (
                <button
                  key={color}
                  type="button"
                  onClick={() => onColorChange(color)}
                  aria-label={`Select ${color}`}
                  aria-pressed={isSelected}
                  className="flex flex-col items-center gap-2"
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
            {sizes.map((size) => (
              <button
                key={size}
                type="button"
                onClick={() => setSelectedSize(size)}
                aria-pressed={selectedSize === size}
                className={`border py-4 text-sm transition ${
                  selectedSize === size
                    ? "border-white bg-white text-black"
                    : "border-white/20 text-white hover:border-white"
                }`}
              >
                {size}
              </button>
            ))}
          </div>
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
            onClick={handleIncrease}
            aria-label="Increase quantity"
            className="px-5 py-3 text-lg text-white/60 transition hover:text-white disabled:opacity-30"
            disabled={quantity >= 10}
          >
            −
          </button>

          <span className="min-w-12 text-center text-sm">
            {quantity}
          </span>

          <button
            type="button"
            onClick={handleDecrease}
            aria-label="Decrease quantity"
            className="px-5 py-3 text-lg text-white/60 transition hover:text-white disabled:opacity-30"
            disabled={quantity <= 1}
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
          (colors.length > 0 && !selectedColor)
        }
          className="mt-8 w-full bg-white px-8 py-5 text-sm font-medium uppercase tracking-[0.2em] text-black transition hover:bg-white/80 disabled:cursor-not-allowed disabled:bg-white/30 disabled:text-white/50"
      >
        {added
          ? "Added to Cart ✓"
          : sizes.length > 0 && !selectedSize
            ? "Select a Size"
            : colors.length > 0 && !selectedColor
              ? "Select a Color"
              : "Add to Cart"}
            </button>
    </>
  );
}
