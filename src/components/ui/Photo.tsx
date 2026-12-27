"use client";

import Image, { type ImageProps } from "next/image";
import { useRef } from "react";
import { sized } from "@/content/widths";

/** A picture from the admin panel, in the size the screen needs. A broken download is tried again. */
export function Photo({ alt, ...props }: Omit<ImageProps, "loader" | "onError">) {
  const tries = useRef(0);
  return (
    <Image
      {...props}
      alt={alt}
      loader={sized}
      onError={({ currentTarget: image }) => {
        if (tries.current >= 5) return;
        window.setTimeout(
          () => {
            if (!image.isConnected || image.naturalWidth) return;
            // Safari only asks again for an address it has not tried yet.
            image.srcset = image.srcset.replace(/(\.\w+)(\?again=\d)?(?= )/g, `$1?again=${tries.current}`);
          },
          600 * 2 ** tries.current++,
        );
      }}
    />
  );
}
