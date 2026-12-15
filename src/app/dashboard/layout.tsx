import Link from "next/link";
import { Menu } from "lucide-react";
import { AppNav } from "@/components/app-nav";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-[#f4f6f2]">
      <aside className="border-border fixed inset-y-0 left-0 hidden w-64 border-r bg-white px-4 py-5 lg:block">
        <Link href="/" className="flex items-center gap-3 px-2">
          <span className="bg-primary text-primary-foreground grid size-9 place-items-center rounded-lg text-xs font-bold">
            DF
          </span>
          <div>
            <p className="text-sm font-semibold">DongaFleet</p>
            <p className="text-muted-foreground text-xs">Founder workspace</p>
          </div>
        </Link>
        <div className="mt-8">
          <AppNav />
        </div>
      </aside>
      <div className="lg:pl-64">
        <header className="border-border sticky top-0 z-20 flex h-16 items-center justify-between border-b bg-white/90 px-4 backdrop-blur sm:px-6 lg:px-8">
          <Sheet>
            <SheetTrigger>
              <Button
                variant="ghost"
                size="icon"
                className="lg:hidden"
                aria-label="Open navigation"
              >
                <Menu className="size-5" />
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="w-72">
              <SheetTitle className="mb-6">DongaFleet</SheetTitle>
              <AppNav />
            </SheetContent>
          </Sheet>
          <p className="hidden text-sm font-medium lg:block">
            Founder dashboard
          </p>
          <div className="flex items-center gap-3">
            <div className="hidden text-right sm:block">
              <p className="text-sm font-medium">Workspace founder</p>
              <p className="text-muted-foreground text-xs">DongaFleet</p>
            </div>
            <Avatar className="size-9">
              <AvatarFallback className="bg-primary text-primary-foreground">
                DF
              </AvatarFallback>
            </Avatar>
          </div>
        </header>
        <main className="p-4 sm:p-6 lg:p-8">{children}</main>
      </div>
    </div>
  );
}
