"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  CarFront,
  Bike,
  Leaf,
  ClipboardList,
  LayoutDashboard,
  ReceiptText,
  Settings,
  Sparkles,
  TrendingUp,
  Users,
} from "lucide-react";
import { cn } from "@/lib/utils";

const items = [
  { title: "Overview", href: "/dashboard", icon: LayoutDashboard },
  { title: "Fleet", href: "/dashboard/fleet", icon: CarFront },
  { title: "Riders", href: "/dashboard/riders", icon: Bike },
  {
    title: "Daily Operations",
    href: "/dashboard/operations",
    icon: ClipboardList,
  },
  { title: "Stakeholders", href: "/dashboard/partners", icon: Users },
  { title: "Transactions", href: "/dashboard/transactions", icon: ReceiptText },
  { title: "Intelligence", href: "/dashboard/intelligence", icon: Sparkles },
  { title: "Sustainability", href: "/dashboard/sustainability", icon: Leaf },
  { title: "Customer & Growth", href: "/dashboard/growth", icon: TrendingUp },
  { title: "Settings", href: "/dashboard/settings", icon: Settings },
];

export function AppNav({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();

  return (
    <nav className="space-y-1" aria-label="Dashboard navigation">
      {items.map((item) => {
        const active = pathname === item.href;
        const Icon = item.icon;
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={onNavigate}
            className={cn(
              "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors",
              active
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:bg-muted hover:text-foreground",
            )}
          >
            <Icon className="size-4" />
            {item.title}
          </Link>
        );
      })}
    </nav>
  );
}
