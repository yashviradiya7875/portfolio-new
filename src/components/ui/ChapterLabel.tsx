import { CHAPTERS, type ChapterId } from "@/content/types";

export function ChapterLabel({ id, label }: { id: ChapterId; label: string }) {
  return (
    <p className="label text-ash" data-reveal>
      {CHAPTERS.find((c) => c.id === id)!.number} / {label}
    </p>
  );
}
