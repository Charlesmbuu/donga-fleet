import type { Metadata } from "next";
import "./globals.css";
import { PwaRegister } from "@/components/pwa-register";

export const metadata: Metadata = {
  title: {
    default: "DongaFleet",
    template: "%s | DongaFleet",
  },
  description: "Intelligent Mobility. Shared Prosperity.",
  manifest: "/manifest.webmanifest",
  applicationName: "DongaFleet",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="flex min-h-full flex-col">
        {children}
        <PwaRegister />
      </body>
    </html>
  );
}
