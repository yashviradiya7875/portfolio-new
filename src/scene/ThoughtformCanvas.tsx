"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { SceneHandle } from "./createScene";
import { markSceneFailed, markSceneReady } from "./signals";
import { warmUpGraphics } from "./warmup";

/**
 * Lives in the root layout, so the WebGL context survives navigation. It only
 * draws on the home page. If anything here fails the still image stays put.
 */
export function ThoughtformCanvas() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const handle = useRef<SceneHandle | null>(null);
  const [live, setLive] = useState(false);
  const home = usePathname() === "/";
  const homeRef = useRef(home);
  const mounted = useRef(false);
  const started = useRef(false);
  const build = useRef<(() => Promise<void>) | null>(null);

  useEffect(() => {
    homeRef.current = home;
    handle.current?.setActive(home);
  }, [home]);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      started.current = false;
      handle.current?.dispose();
      handle.current = null;
    };
  }, []);

  useEffect(() => {
    const element = canvas.current;
    if (!home || !element || started.current) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      markSceneReady();
      return;
    }
    started.current = true;

    const start = async () => {
      try {
        const [{ createScene }] = await Promise.all([import("./createScene"), warmUpGraphics()]);
        if (!mounted.current || handle.current) return;
        const scene = await createScene(element);
        if (!mounted.current || handle.current) {
          scene.dispose();
          return;
        }
        handle.current = scene;
        await scene.compile();
        await new Promise((resolve) => requestAnimationFrame(resolve));
        if (!mounted.current || handle.current !== scene) return;
        scene.renderOnce();
        scene.setActive(homeRef.current);
        setLive(true);
      } catch (error) {
        // No usable WebGL: the poster is the experience.
        markSceneFailed();
        if (process.env.NODE_ENV !== "production")
          console.warn("Thoughtform fell back to the still image:", error);
      } finally {
        markSceneReady();
      }
    };
    build.current = start;
    // Someone who has scrolled before the page could listen is interested already.
    if (!window.matchMedia("(max-width: 1023px)").matches || window.scrollY > 0) {
      void start();
      return;
    }
    // Phones and tablets open on the still render. WebGL starts with the first
    // sign of interest, so a quick visit costs no battery and little data.
    markSceneReady();
    const events = ["touchstart", "pointerdown", "scroll", "keydown"] as const;
    const wake = () => {
      events.forEach((name) => window.removeEventListener(name, wake));
      void start();
    };
    events.forEach((name) => window.addEventListener(name, wake, { passive: true }));
    return () => {
      events.forEach((name) => window.removeEventListener(name, wake));
      // Not woken yet: allow the next visit to the home page to try again.
      if (!handle.current) started.current = false;
    };
  }, [home]);

  useEffect(() => {
    const element = canvas.current;
    let patience = 0;
    // Phones drop the context when memory is short. Textures and reflections are
    // gone by then, so the scene is let go and built again from scratch.
    const onLost = (e: Event) => {
      e.preventDefault();
      handle.current?.setActive(false);
      handle.current?.dispose();
      handle.current = null;
      setLive(false);
      // Not every device hands it back. The page then continues without it.
      window.clearTimeout(patience);
      patience = window.setTimeout(markSceneFailed, 4000);
    };
    const onRestored = () => {
      window.clearTimeout(patience);
      handle.current?.dispose();
      handle.current = null;
      void build.current?.();
    };
    element?.addEventListener("webglcontextlost", onLost);
    element?.addEventListener("webglcontextrestored", onRestored);
    return () => {
      window.clearTimeout(patience);
      element?.removeEventListener("webglcontextlost", onLost);
      element?.removeEventListener("webglcontextrestored", onRestored);
    };
  }, []);

  useEffect(() => {
    document.documentElement.toggleAttribute("data-scene-live", live);
  }, [live]);

  return <canvas ref={canvas} aria-hidden="true" data-live={live && home} className="thoughtform-canvas" />;
}
