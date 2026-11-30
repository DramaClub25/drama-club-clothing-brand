
import Image from "next/image";

export default function HyenaSection() {
  return (
    <section className="border-t border-white/10">
      <div className="grid md:grid-cols-2">
        <div className="relative h-[360px] bg-white sm:h-[450px] md:min-h-[500px] md:h-auto">
          <Image
            src="/images/brand/brandStory.jpg"
            alt="Drama Club Brand Hyena Mascot"
            fill
            className="object-cover object-center"
          />
        </div>

        <div className="flex items-center px-6 py-20 md:px-12 lg:px-20">
          <div className="max-w-xl">
            <p className="text-xs uppercase tracking-[0.35em] text-white/40">
              The Mascot
            </p>

            <h2 className="mt-5 font-serif text-4xl sm:text-5xl">
              The Hyena
            </h2>

            <div className="mt-8 space-y-6 text-sm leading-7 text-white/60">
              <p>
                The hyena is a highly intelligent and socialized pack animal
                that is often mischaracterized and maligned in the animal
                kingdom. Drama Club Brand adopted the hyena as the brand's
                mascot because we admire the characteristics of the hyena
                which include supporting the pack and possessing dogged
                determination; traits we want Drama Club Brand to exemplify.
              </p>
            </div>

            <div className="mt-10 h-px w-16 bg-[#c8a84e]" />

            <p className="mt-6 text-xs uppercase tracking-[0.25em] text-[#c8a84e]">
              Adapt. Perform. Own Your Role.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
