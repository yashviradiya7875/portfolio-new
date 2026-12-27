import { getImageProps } from "next/image";
import desktop from "@/assets/portrait-desktop.webp";
import mobile from "@/assets/portrait-mobile.webp";

/**
 * A still of the opening scene. It is the first thing painted, and it stays
 * when WebGL is missing or motion is reduced.
 */
export function Poster({ name, className }: { name: string; className: string }) {
  const alt = `Portrait of ${name} looking up, set in zeros and ones`;
  const shared = { alt, loading: "eager" } as const;
  const wide = getImageProps({ ...shared, src: desktop, sizes: "120vw" }).props;
  const { srcSet, ...rest } = getImageProps({ ...shared, src: mobile, sizes: "100vw" }).props;
  return (
    <picture>
      <source media="(min-width: 1024px)" srcSet={wide.srcSet} sizes="120vw" />
      {/* eslint-disable-next-line jsx-a11y/alt-text -- art direction needs <picture> */}
      <img
        {...rest}
        srcSet={srcSet}
        fetchPriority="high"
        data-poster
        className={`thoughtform-poster ${className}`}
      />
    </picture>
  );
}
