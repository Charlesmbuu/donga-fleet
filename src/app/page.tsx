import Link from "next/link";
import { ArrowRight, BarChart3, Leaf, Route, ShieldCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { PublicGrowthSection } from "@/components/growth/public-growth-section";

export default function Home() {
  return (
    <main className="relative overflow-hidden">
      <header className="mx-auto flex h-20 max-w-7xl items-center justify-between px-5 sm:px-8">
        <Link
          href="/"
          className="flex items-center gap-3"
          aria-label="DongaFleet home"
        >
          <span className="bg-primary text-primary-foreground grid size-10 place-items-center rounded-xl text-sm font-bold">
            DF
          </span>
          <span className="text-lg font-semibold tracking-tight">
            DongaFleet
          </span>
        </Link>
        <nav
          className="text-muted-foreground hidden items-center gap-8 text-sm font-medium md:flex"
          aria-label="Primary navigation"
        >
          <a
            href="#platform"
            className="hover:text-foreground transition-colors"
          >
            Platform
          </a>
          <a
            href="#approach"
            className="hover:text-foreground transition-colors"
          >
            Approach
          </a>
          <a
            href="#services"
            className="hover:text-foreground transition-colors"
          >
            Services
          </a>
          <Link href="/dashboard" className="text-foreground">
            Founder portal
          </Link>
        </nav>
        <Link
          href="/book"
          className={cn(
            "bg-primary text-primary-foreground inline-flex h-7 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium",
          )}
        >
          Request a service <ArrowRight className="size-3.5" />
        </Link>
      </header>

      <section className="mx-auto grid max-w-7xl items-center gap-14 px-5 py-16 sm:px-8 lg:grid-cols-[1.05fr_.95fr] lg:py-24">
        <div>
          <Badge
            variant="secondary"
            className="text-primary mb-6 rounded-full px-3 py-1.5"
          >
            Mobility intelligence platform
          </Badge>
          <h1 className="max-w-3xl text-5xl leading-[0.98] font-semibold tracking-[-0.055em] text-balance sm:text-6xl lg:text-7xl">
            Intelligent mobility.
            <span className="text-primary block">Shared prosperity.</span>
          </h1>
          <p className="text-muted-foreground mt-7 max-w-xl text-lg leading-8">
            Your Convenience, Our Priority. Request a currently listed
            motorcycle transport or delivery service, with fleet operations and
            business records connected behind the scenes.
          </p>
          <div className="mt-9 flex flex-col gap-3 sm:flex-row">
            <Link
              href="/book"
              className={cn(
                "bg-primary text-primary-foreground inline-flex h-9 items-center justify-center gap-1.5 rounded-full px-6 text-sm font-medium",
              )}
            >
              Request a service <ArrowRight className="size-4" />
            </Link>
            <a
              href="#platform"
              className={cn(
                "border-border bg-background inline-flex h-9 items-center justify-center rounded-full border px-6 text-sm font-medium",
              )}
            >
              Discover DongaFleet
            </a>
          </div>
        </div>

        <div className="bg-primary text-primary-foreground relative min-h-[390px] overflow-hidden rounded-[2rem] p-6 sm:p-8">
          <div className="absolute -top-20 -right-20 size-64 rounded-full border border-white/10" />
          <div className="absolute top-16 -right-8 size-40 rounded-full border border-white/10" />
          <div className="relative flex h-full flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-white/70">
                Network overview
              </span>
              <Route className="size-5 text-white/60" />
            </div>
            <div className="my-8 grid grid-cols-2 gap-3">
              {[
                ["Fleet visibility", "Live operations"],
                ["Stakeholder records", "Agreement-based governance"],
                ["Asset health", "Maintenance history"],
                ["Shared growth", "Clear governance"],
              ].map(([title, detail]) => (
                <div
                  key={title}
                  className="rounded-2xl border border-white/10 bg-white/[0.07] p-4 backdrop-blur"
                >
                  <p className="text-sm font-semibold">{title}</p>
                  <p className="mt-1 text-xs text-white/60">{detail}</p>
                </div>
              ))}
            </div>
            <div className="flex items-end justify-between border-t border-white/10 pt-5">
              <div>
                <p className="text-xs text-white/60">Operating principle</p>
                <p className="mt-1 font-medium">One trusted system</p>
              </div>
              <Leaf className="size-8 text-white/50" />
            </div>
          </div>
        </div>
      </section>

      <section id="platform" className="border-border border-y bg-white/70">
        <div className="mx-auto max-w-7xl px-5 py-20 sm:px-8">
          <div className="max-w-2xl">
            <p className="text-primary text-sm font-semibold tracking-[0.18em] uppercase">
              Built for clarity
            </p>
            <h2 className="mt-4 text-3xl font-semibold tracking-tight sm:text-4xl">
              Every decision, grounded in one view.
            </h2>
          </div>
          <div id="approach" className="mt-10 grid gap-4 md:grid-cols-3">
            {[
              [
                Route,
                "Coordinate",
                "Bring vehicles, operators, and ownership activity into a coherent operating model.",
              ],
              [
                BarChart3,
                "Understand",
                "Turn mobility activity into practical operational and financial insight.",
              ],
              [
                ShieldCheck,
                "Govern",
                "Keep records, responsibilities, and shared value visible to every stakeholder.",
              ],
            ].map(([Icon, title, text]) => {
              const FeatureIcon = Icon as typeof Route;
              return (
                <article
                  key={title as string}
                  className="border-border bg-background rounded-2xl border p-6"
                >
                  <FeatureIcon className="text-primary size-5" />
                  <h3 className="mt-8 text-xl font-semibold">
                    {title as string}
                  </h3>
                  <p className="text-muted-foreground mt-3 leading-7">
                    {text as string}
                  </p>
                </article>
              );
            })}
          </div>
        </div>
      </section>
      <PublicGrowthSection />
    </main>
  );
}
