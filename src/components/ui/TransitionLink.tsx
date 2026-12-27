"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import type { ComponentProps, MouseEvent } from "react";
import { prefersReducedMotion } from "../motion/gsap";
import { coverPage } from "./RouteCurtain";

type Props = Omit<ComponentProps<typeof Link>, "href"> & { href: string };

/** A normal link that plays the curtain when it leads to another page. */
export function TransitionLink({ href, onClick, ...rest }: Props) {
  const router = useRouter();
  const pathname = usePathname();

  const handle = (e: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(e);
    const modified = e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0;
    const samePage = (href.split("#")[0] || "/") === pathname;
    if (e.defaultPrevented || modified || samePage || prefersReducedMotion()) return;
    e.preventDefault();
    void coverPage().then(() => router.push(href));
  };

  return <Link href={href} onClick={handle} {...rest} />;
}
