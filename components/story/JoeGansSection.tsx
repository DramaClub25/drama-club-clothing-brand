
import Image from "next/image";
import Link from "next/link";

export default function JoeGansSection() {
  return (
    <section className="border-t border-white/10">
      <div className="grid md:grid-cols-2">
        <div className="order-2 flex items-center px-6 py-20 md:order-1 md:px-12 lg:px-20">
          <div className="max-w-xl">
            <p className="text-xs uppercase tracking-[0.35em] text-white/40">
              Legacy
            </p>

            <h2 className="mt-5 font-serif text-4xl sm:text-5xl">
              Joe Gans
            </h2>

            <div className="mt-8 space-y-6 text-sm leading-7 text-white/60">
              <p>
                Joe Gans was the first Black champion of any sport in America.
                He was the lightweight champ of the world and revolutionized
                boxing in the early 1900s.
              </p>

              <p>
                He broke records in the ring and broke down barriers outside
                the ring!
              </p>

              <p>
                Joe Gans isn't as celebrated as other Black history figures,
                so Drama Club Brand decided to dedicate a line just to him!
              </p>
            </div>

            {/* JOE GANS COLLECTION BUTTON */}
            <Link
              href="/collections/joe-gans"
              className="mt-10 inline-flex items-center justify-center border border-white/40 px-8 py-4 text-xs uppercase tracking-[0.2em] text-white transition hover:bg-white hover:text-black"
            >
              Shop the Joe Gans Collection
            </Link>

            <div className="mt-10 h-px w-16 bg-[#c8a84e]" />

            <p className="mt-6 text-xs uppercase tracking-[0.25em] text-[#c8a84e]">
              Respect the Legacy.
            </p>
          </div>
        </div>

        {/* JOE GANS IMAGE */}
        <div className="relative order-1 min-h-[500px] bg-black md:order-2">
          <Image
            src="/images/collections/joe-gans.jpg"
            alt="Joe Gans collection"
            fill
            className="object-contain"
          />
        </div>
      </div>
    </section>
  );
}
