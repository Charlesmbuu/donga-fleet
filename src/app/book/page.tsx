import type { Metadata } from "next";
import Link from "next/link";
import { PublicMobilityPortal } from "@/components/growth/public-mobility-portal";

export const metadata: Metadata = { title: "Book a service" };

export default function BookingPage() {
  return (
    <>
      <header className="mx-auto flex h-16 max-w-5xl items-center justify-between px-5 sm:px-8">
        <Link href="/" className="font-semibold">
          DongaFleet
        </Link>
        <Link className="text-sm underline underline-offset-4" href="/rider">
          Rider portal
        </Link>
      </header>
      <PublicMobilityPortal />
    </>
  );
}
