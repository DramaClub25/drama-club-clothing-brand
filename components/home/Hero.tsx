import Image from "next/image";
import Link from "next/link";
import ShippingAnnouncement from "./ShippingAnnouncement";

export default function Hero() {
  return (
    <section className="relative min-h-screen overflow-hidden bg-black text-white">

      {/* Hero Background Image */}
      <Image
        src="/images/brand/drama-club-stamp.png"
        alt="Drama Club's original stamp and printed emblem"
        fill
        priority
        sizes="100vw"
        className="object-contain object-center md:object-cover md:object-center"
      />

      {/* Dark Cinematic Overlay */}
      <div className="absolute inset-0 bg-black/35" />
      {/* Shipping Marquee - Under Header */}
      <div className="absolute inset-x-0 top-10 z-20 flex justify-center px-5 pt-8">
        <div className="w-full max-w-5xl">
          <ShippingAnnouncement />
        </div>
      </div>

      {/* Bottom Fade */}
      <div className="absolute inset-x-0 bottom-0 h-56 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
             
      

      {/* Hero Content */}
      <div className="relative z-10 flex min-h-screen items-end justify-center px-5 pb-24 pt-24 text-center sm:pb-28 md:items-end md:pb-20">
        <div className="flex w-full max-w-5xl flex-col items-center">
          
          {/* Headline */}
          <h1 className="font-serif text-5xl leading-none tracking-tight sm:text-6xl md:text-7xl lg:text-8xl">
            DRAMA CLUB
          </h1>

          {/* Clothing and Accessories */}
          <p className="mt-5 text-xs uppercase tracking-[0.3em] text-white sm:text-sm md:text-base md:tracking-[0.4em]">
            Clothing × Accessories
          </p>

          {/* Shop Button */}
          <Link
            href="/shop"
            className="mt-8 inline-flex bg-white px-10 py-4 font-serif text-sm uppercase tracking-wide text-black transition hover:bg-neutral-200"
          >
            Shop Now
          </Link>

        </div>
      </div>
    </section>
  );
}
