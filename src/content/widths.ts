/** Widths a photograph can be asked for. The same steps that next/image uses. */
export const WIDTHS = [48, 64, 96, 128, 256, 384, 640, 750, 828, 1080, 1200, 1920, 2048, 3840];
/** What most phones ask for. These are made while building, the others on first use. */
export const PHONE_WIDTHS = [1080, 1200];

/** Where a picture from the panel lives in this width. Every other file keeps its own way. */
export const sized = ({ src, width }: { src: string; width: number }) =>
  src.replace(/^\/media\//, `/photo/${width}/`);
