
import Link from "next/link";

export default function TrendingBanner() {
  return (
    <section className="relative overflow-hidden bg-black px-5 py-14 text-white sm:px-6 sm:py-20 md:py-28">
      {/* Subtle top divider */}
      <div className="absolute left-1/2 top-0 h-px w-24 -translate-x-1/2 bg-white/30" />

      <div className="mx-auto max-w-7xl">

        {/* Section Label */}
        <div className="mb-6 flex items-center justify-center gap-3 sm:mb-8 sm:gap-4">
          <span className="h-px w-6 bg-white/30 sm:w-10" />

          <p className="text-[9px] uppercase tracking-[0.25em] text-white/60 sm:text-[10px] sm:tracking-[0.4em] md:text-xs">
            Drama Club Brand x Accessories
          </p>

          <span className="h-px w-6 bg-white/30 sm:w-10" />
        </div>

        {/* Main Heading */}
        <div className="mx-auto max-w-4xl text-center">
          <h2 className="font-serif text-4xl leading-[1.05] tracking-tight sm:text-5xl md:text-7xl lg:text-8xl">
            What&apos;s
            <br />
            Making Noise
          </h2>

          <p className="mx-auto mt-5 max-w-xl text-[10px] uppercase leading-6 tracking-[0.2em] text-white/60 sm:mt-8 sm:text-xs sm:leading-7 sm:tracking-[0.25em] md:text-sm">
            New pieces. Signature styles.
            <br />
            Drama Club favorites.
          </p>
        </div>

        {/* Collection Links */}
        <div className="mx-auto mt-9 grid max-w-5xl grid-cols-1 gap-3 sm:mt-12 sm:gap-4 md:grid-cols-3 md:gap-px md:border md:border-white/20 md:bg-white/20">

          <Link
            href="/shop"
            className="group border border-white/15 bg-black px-5 py-6 text-center transition-colors duration-300 hover:bg-white hover:text-black sm:px-6 sm:py-7 md:border-0 md:py-8"
          >
            <span className="block text-[9px] uppercase tracking-[0.3em] text-white/50 transition-colors group-hover:text-black/50">
              Explore
            </span>

            <span className="mt-2 block font-serif text-2xl">
              New Arrivals
            </span>

            <span className="mt-3 block text-sm transition-transform duration-300 group-hover:translate-x-1">
              →
            </span>
          </Link>

          <Link
            href="/shop"
            className="group border border-white/15 bg-black px-5 py-6 text-center transition-colors duration-300 hover:bg-white hover:text-black sm:px-6 sm:py-7 md:border-0 md:py-8"
          >
            <span className="block text-[9px] uppercase tracking-[0.3em] text-white/50 transition-colors group-hover:text-black/50">
              The Favorites
            </span>

            <span className="mt-2 block font-serif text-2xl">
              Bestsellers
            </span>

            <span className="mt-3 block text-sm transition-transform duration-300 group-hover:translate-x-1">
              →
            </span>
          </Link>

          <Link
            href="/shop"
            className="group border border-white/15 bg-black px-5 py-6 text-center transition-colors duration-300 hover:bg-white hover:text-black sm:px-6 sm:py-7 md:border-0 md:py-8"
          >
            <span className="block text-[9px] uppercase tracking-[0.3em] text-white/50 transition-colors group-hover:text-black/50">
              Curated
            </span>

            <span className="mt-2 block font-serif text-2xl">
              Drama Club Picks
            </span>

            <span className="mt-3 block text-sm transition-transform duration-300 group-hover:translate-x-1">
              →
            </span>
          </Link>
        </div>

        {/* Bottom Brand Statement */}
        <div className="mt-10 text-center sm:mt-16 md:mt-20">
          <p className="text-[8px] uppercase tracking-[0.35em] text-white/40 sm:text-[9px] sm:tracking-[0.5em] md:text-[10px]">
            Drama Club Plays on the Stage of Life
          </p>
        </div>

      </div>
    </section>
  );
}
