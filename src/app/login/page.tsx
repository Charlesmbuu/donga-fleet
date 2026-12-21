import type { Metadata } from "next";
import { SignInForm } from "@/components/workspace/sign-in-form";

export const metadata: Metadata = { title: "Sign in" };

export default function LoginPage() {
  return (
    <main className="grid min-h-screen place-items-center bg-[#f4f6f2] p-4">
      <SignInForm />
    </main>
  );
}
