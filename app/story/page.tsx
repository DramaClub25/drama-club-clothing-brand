import Header from "@/components/layout/Header";
import Footer from "@/components/layout/Footer";
import BrandValues from "@/components/story/BrandValues";
import HyenaSection from "@/components/story/HyenaSection";
import JoeGansSection from "@/components/story/JoeGansSection";
import Image from "next/image";

export default function StoryPage() {
  return (
    <main className="bg-black text-white">
      <Header />

      {/* HERO */}
      <section className="relative flex min-h-[75vh] items-center justify-center overflow-hidden px-6 pt-32 text-center">
        <div className="relative z-10 max-w-5xl">
          <p className="mb-6 text-xs uppercase tracking-[0.45em] text-white/50">
            The Story
          </p>

          <h1 className="font-serif text-6xl leading-none sm:text-7xl md:text-8xl lg:text-9xl">
            DRAMA CLUB BRAND
          </h1>

          <div className="mx-auto mt-8 h-px w-20 bg-white/40" />
        </div>
      </section>


      {/* STORY INTRO */}
      <section className="border-t border-white/10 px-6 py-24 md:py-32">
        <div className="mx-auto max-w-4xl">
          <p className="mb-8 text-xs uppercase tracking-[0.35em] text-white/40">
            More Than Clothing
          </p>

          <h2 className="font-serif text-4xl leading-tight sm:text-5xl md:text-6xl">
            Every life has a story.
            <br />
            <span className="text-white/50">We wear ours.</span>
          </h2>

          <div className="mt-10 max-w-2xl space-y-6 text-base leading-8 text-white/65">
            {/* BRAND HISTORY */}
            <p>
              Drama Club Brand was created in 1997 as a response to a need
              to fill a void. It's not about being a tough guy or a
              troublemaker. It's a play on words as the brand promotes
              managing drama rather than running from it, because drama
              is a natural part of life!
            </p>

            <p>
              The name "Drama Club" also refers to the dramatic nature
              of some of our clothing, which features the likes of
              anti-gun violence messaging, many depictions of hyenas,
              elements of classic hip hop culture, and a women's line
              called Drama Club "FEMME".
            </p>

            {/* EXISTING BRAND NARRATIVE */}
            <p>
              Drama Club Brand is built around the idea that life is a stage.
              Every day brings a new role, a new scene, and a new opportunity
              to make an entrance.
            </p>

            <p>
              Our clothing and accessories are designed for people who
              understand that style is more than appearance. It is expression,
              attitude, culture, and confidence.
            </p>
          </div>
        </div>
      </section>


      {/* BRAND VALUES */}
      <BrandValues />

      {/* THE MOTTO */}
      <section className="border-t border-white/10 px-6 py-24 md:py-32">
        <div className="mx-auto max-w-4xl text-center">
          <p className="text-xs uppercase tracking-[0.4em] text-white/40">
            The Motto
          </p>

          <h2 className="mt-8 font-serif text-4xl leading-tight sm:text-5xl md:text-6xl">
            Drama Club Plays on the Stage of Life!
          </h2>

          <div className="mx-auto mt-8 h-px w-20 bg-[#c8a84e]" />

          <p className="mt-10 font-serif text-2xl italic text-white/80 sm:text-3xl">
            "It's a statement....An Assertion!"
          </p>

          <p className="mx-auto mt-8 max-w-3xl text-sm leading-8 text-white/60 sm:text-base">
            This phrase has been uttered by the founder of Drama Club
            Brand and some of his closest friends for 30 years! It
            succinctly describes the brand's limitless boundaries and
            captures the essence of the mission!
          </p>
        </div>
      </section>

            {/* FAMILY CREST */}
      <section className="border-t border-white/10 px-6 py-24 md:py-32">
        <div className="mx-auto max-w-7xl">
          {/* Section Heading */}
          <div className="mb-16 max-w-4xl">
            <p className="mb-6 text-xs uppercase tracking-[0.4em] text-white/40">
              The Family Crest
            </p>

            <h2 className="font-serif text-4xl leading-tight sm:text-5xl md:text-6xl">
              The symbols.
              <br />
              <span className="text-white/50">The meaning.</span>
              <br />
              The legacy.
            </h2>

            <div className="mt-8 h-px w-20 bg-[#c8a84e]" />

            <p className="mt-8 max-w-2xl text-base leading-8 text-white/65">
              Every family should have a family crest. This is ours.
              Also known as a Coat of Arms, the Drama Club Brand Family
              Crest is a symbol that distinguishes the brand from all others.
              Each section communicates to the world what the family is about.
            </p>
          </div>

          {/* Family Crest Image */}
          <div className="relative mx-auto aspect-[3/2] w-full max-w-5xl bg-white lg:aspect-[4/3] lg:min-h-[560px]">
            <Image
              src="/images/story/Drama Club Brand Family Crest Breakdown 2.0.png"
              alt="Drama Club Brand family crest with labeled symbols and their meanings"
              fill
              sizes="(max-width: 1024px) 100vw, 80vw"
              className="object-contain"
            />
          </div>

          {/* Family Crest Description */}
          <div className="mx-auto mt-16 grid max-w-5xl gap-10 md:grid-cols-2 md:gap-16">
            <div>
              <p className="mb-4 text-xs uppercase tracking-[0.3em] text-white/40">
                The Shield
              </p>

              <h3 className="font-serif text-3xl leading-tight sm:text-4xl">
                A symbol of culture and conviction.
              </h3>
            </div>

            <div className="space-y-6 text-base leading-8 text-white/65">
              <p>
                The shield features a broken gun, standing for anti-gun
                violence; a turntable and crossed microphones for classic
                hip hop culture; and, of course, the club symbol.
              </p>

              <p>
                Other sections of the family crest feature the supporters
                on each side. In our case, they are two hyenas,
                representing ferocity and loyalty.
              </p>

              <p>
                The banner features the brand's motto:
                <span className="text-white">
                  {" "}Drama Club Plays on the Stage of Life!
                </span>
              </p>

              <p>
                The Drama Club Brand Family Crest is featured on several
                items in the store. Check it out, join the club, and
                represent the family!
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* THE MASCOT */}
      <HyenaSection />

      {/* LEGACY: JOE GANS */}
      <JoeGansSection />

      {/* SHOP CTA */}
      <section className="border-t border-white/10 px-6 py-20 text-center">
        <p className="text-xs uppercase tracking-[0.35em] text-white/40">
          The Collection
        </p>

        <h2 className="mt-5 font-serif text-4xl sm:text-5xl">
          Wear the story.
        </h2>

        <a
          href="/shop"
          className="mt-10 inline-block border border-white/30 px-8 py-4 text-xs uppercase tracking-[0.25em] transition hover:bg-white hover:text-black"
        >
          Shop Drama Club
        </a>
      </section>

      <Footer />
    </main>
  );
}
