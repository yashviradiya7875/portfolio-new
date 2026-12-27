import Image from "next/image";
import type { ReactNode } from "react";
import design from "@/assets/anatomy-design.webp";
import engineering from "@/assets/anatomy-engineering.webp";
import open from "@/assets/anatomy-open.webp";
import product from "@/assets/anatomy-product.webp";

const stills = { story: [open], craft: [design, engineering, product] };

/**
 * Room for the screen in layers. On wide screens it stays in view while its
 * column scrolls by. The scene measures it, so nothing else is ever in the way.
 */
export function Stage({
  name,
  act = 0,
  className = "",
  children,
}: {
  name: keyof typeof stills;
  /** Which arrangement to show, for the craft. */
  act?: number;
  className?: string;
  children?: ReactNode;
}) {
  return (
    <div className={`max-lg:my-[5vh] ${className}`}>
      <div className="relative h-[42svh] lg:sticky lg:top-0 lg:ml-[3vw] lg:mr-[1vw] lg:h-svh">
        {/* Whatever comes with the stage gets its own strip below the object. */}
        <div
          data-stage={name}
          data-act={act}
          className={`absolute inset-x-0 top-0 ${children ? "bottom-[13svh]" : "bottom-0"}`}
        >
          <Image
            src={stills[name][act]}
            alt="A web page taken apart into four layers: idea, structure, code and experience"
            sizes="(max-width: 1023px) 100vw, 46vw"
            className="thoughtform-poster inset-0 size-full object-contain"
          />
        </div>
        {children}
      </div>
    </div>
  );
}
