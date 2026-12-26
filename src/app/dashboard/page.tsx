import type { Metadata } from "next";
import { CarFront, CircleDollarSign, Gauge, Users } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export const metadata: Metadata = { title: "Overview" };

export default function DashboardPage() {
  const metrics = [
    {
      label: "Fleet vehicles",
      value: "—",
      detail: "No live fleet connected",
      icon: CarFront,
    },
    {
      label: "Active partners",
      value: "—",
      detail: "No live partners connected",
      icon: Users,
    },
    {
      label: "Utilization",
      value: "—",
      detail: "Awaiting operational data",
      icon: Gauge,
    },
    {
      label: "Financial activity",
      value: "—",
      detail: "Awaiting transaction data",
      icon: CircleDollarSign,
    },
  ];

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight">
            Workspace overview
          </h1>
        </div>
        <Badge variant="outline" className="w-fit bg-white">
          Live database verification pending
        </Badge>
      </div>

      <section
        className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
        aria-label="Fleet summary"
      >
        {metrics.map((metric) => (
          <Card
            key={metric.label}
            className="border-border/80 gap-0 rounded-2xl py-0 shadow-none"
          >
            <CardHeader className="pt-5 pb-3">
              <div className="flex items-center justify-between">
                <CardDescription>{metric.label}</CardDescription>
                <metric.icon className="text-primary size-4" />
              </div>
            </CardHeader>
            <CardContent className="pb-5">
              <p className="text-3xl font-semibold">{metric.value}</p>
              <p className="text-muted-foreground mt-2 text-xs">
                {metric.detail}
              </p>
            </CardContent>
          </Card>
        ))}
      </section>

      <section className="grid gap-4 xl:grid-cols-[1.6fr_.8fr]">
        <Card className="border-border/80 rounded-2xl py-0 shadow-none">
          <CardHeader className="pt-5">
            <CardTitle>Operational overview</CardTitle>
            <CardDescription>
              Production metrics are not displayed until the database is
              verified.
            </CardDescription>
          </CardHeader>
          <CardContent className="pb-5">
            <p className="text-muted-foreground rounded-lg border border-dashed p-6 text-sm">
              Live fleet, utilization and financial records require a verified
              Supabase project and authenticated development account.
            </p>
          </CardContent>
        </Card>
        <Card className="border-border/80 rounded-2xl py-0 shadow-none">
          <CardHeader className="pt-5">
            <CardTitle>Getting ready</CardTitle>
            <CardDescription>Foundation setup status</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 pb-6">
            {[
              ["Application foundation", "Complete"],
              ["Development database", "Pending setup"],
              ["Authentication workflows", "Pending verification"],
              ["Live fleet data", "Pending database verification"],
            ].map(([label, status]) => (
              <div
                key={label}
                className="border-border flex items-center justify-between gap-3 border-b pb-4 last:border-0 last:pb-0"
              >
                <span className="text-sm">{label}</span>
                <span className="text-muted-foreground text-right text-xs">
                  {status}
                </span>
              </div>
            ))}
          </CardContent>
        </Card>
      </section>
    </div>
  );
}
