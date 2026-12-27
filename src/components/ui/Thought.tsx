import Image from "next/image";
import build from "@/assets/thought-build.webp";
import experiment from "@/assets/thought-experiment.webp";
import observe from "@/assets/thought-observe.webp";
import question from "@/assets/thought-question.webp";

const stills = {
  observe: { src: observe, alt: "A magnifier finds a pattern in a field of zeros and ones" },
  question: { src: question, alt: "A question mark made of zeros and ones" },
  experiment: { src: experiment, alt: "A cube made of zeros and ones" },
  build: { src: build, alt: "A glowing light bulb made of zeros and ones" },
};

/** Room for one form of the swarm. The scene measures it, see thought.ts. */
export function Thought({ name, className }: { name: keyof typeof stills; className: string }) {
  return (
    <div data-thought={name} className={`relative ${className}`}>
      <Image
        {...stills[name]}
        alt={stills[name].alt}
        sizes="(max-width: 1023px) 100vw, 45vw"
        className="thoughtform-poster inset-0 size-full object-contain"
      />
    </div>
  );
}
