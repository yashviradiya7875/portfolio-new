import { SiteShell } from "@/components/SiteShell";
import { TransitionLink } from "@/components/ui/TransitionLink";
import { getContent } from "@/content/store";

export default async function NotFound() {
  const { missing } = await getContent();
  return (
    <SiteShell>
      <main id="content" className="shell flex min-h-svh flex-col justify-end pb-[10vh]">
        <h1 className="max-w-[12ch] text-display uppercase">{missing.title}</h1>
        <p className="mt-6 max-w-[40ch] text-lead text-silver">{missing.text}</p>
        <p className="mt-8">
          <TransitionLink href="/" className="inline-block py-2">
            <span className="line-link">{missing.link}</span>
          </TransitionLink>
        </p>
      </main>
    </SiteShell>
  );
}
