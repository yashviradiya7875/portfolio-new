/**
 * The first WebGL context of a visit can block for hundreds of milliseconds
 * while the browser starts its graphics process. A worker asks first, so that
 * wait never happens on the page's own thread. Any failure simply resolves.
 */
export function warmUpGraphics() {
  return new Promise<void>((resolve) => {
    if (typeof OffscreenCanvas === "undefined" || typeof Worker === "undefined") return resolve();
    const code = `
      try {
        const gl = new OffscreenCanvas(1, 1).getContext("webgl2");
        if (gl) { gl.getParameter(gl.VERSION); gl.getExtension("WEBGL_lose_context")?.loseContext(); }
      } catch {}
      postMessage(0);`;
    const url = URL.createObjectURL(new Blob([code], { type: "text/javascript" }));
    let worker: Worker | undefined;
    const done = () => {
      clearTimeout(limit);
      worker?.terminate();
      URL.revokeObjectURL(url);
      resolve();
    };
    const limit = setTimeout(done, 1500);
    try {
      worker = new Worker(url);
      worker.onmessage = worker.onerror = done;
    } catch {
      done();
    }
  });
}
