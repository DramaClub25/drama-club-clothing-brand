
"use client";

import { useEffect, useState } from "react";
import Image from "next/image";

type ProductGalleryProps = {
  images: {
    src: string;
    label: string;
  }[];
};

export default function ProductGallery({
  images,
}: ProductGalleryProps) {
  const [activeImage, setActiveImage] = useState(0);

  useEffect(() => {
    setActiveImage(0);
  }, [images]);

  if (images.length === 0) {
    return (
      <div className="flex aspect-square w-full items-center justify-center bg-white/5 text-sm text-white/40">
        Product images coming soon.
      </div>
    );
  }

  const currentImage = images[activeImage] || images[0];

  return (
    <div className="w-full">
      {/* MAIN IMAGE */}
      <div className="relative aspect-square w-full overflow-hidden bg-white">
        <Image
          src={currentImage.src}
          alt={currentImage.label}
          fill
          priority
          className="object-cover"
          sizes="(max-width: 768px) 100vw, 50vw"
        />
      </div>

      {/* THUMBNAILS */}
      {images.length > 1 && (
        <div className="mt-4 grid grid-cols-4 gap-3">
          {images.map((image, index) => (
            <button
              key={`${image.src}-${index}`}
              type="button"
              onClick={() => setActiveImage(index)}
              className={`relative aspect-square overflow-hidden border transition ${
                activeImage === index
                  ? "border-white"
                  : "border-white/20 opacity-60 hover:opacity-100"
              }`}
              aria-label={`View ${image.label}`}
              aria-pressed={activeImage === index}
            >
              <Image
                src={image.src}
                alt={image.label}
                fill
                className="object-cover"
                sizes="(max-width: 768px) 25vw, 12vw"
              />

              <span className="absolute bottom-2 left-2 bg-black/70 px-2 py-1 text-[9px] uppercase tracking-[0.15em] text-white">
                {image.label}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
