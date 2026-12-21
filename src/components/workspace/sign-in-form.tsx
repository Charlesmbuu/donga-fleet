"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { FormField, TextInput } from "@/components/workspace/form-fields";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";

const credentialsSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1),
});

export function SignInForm() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    const formData = new FormData(event.currentTarget);
    const credentials = credentialsSchema.safeParse({
      email: formData.get("email"),
      password: formData.get("password"),
    });

    if (!credentials.success) {
      setError("Enter a valid email address and password.");
      return;
    }

    const client = createBrowserSupabaseClient();
    if (!client) {
      setError(
        "Supabase is not configured. Set the required environment variables first.",
      );
      return;
    }

    setPending(true);
    try {
      const { error: signInError } = await client.auth.signInWithPassword(
        credentials.data,
      );
      if (signInError) {
        setError(signInError.message);
        return;
      }

      router.replace("/dashboard/fleet");
      router.refresh();
    } catch (signInError) {
      setError(
        signInError instanceof Error
          ? signInError.message
          : "Could not connect to Supabase.",
      );
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="w-full max-w-md rounded-2xl border bg-white p-6 shadow-sm sm:p-8">
      <Link href="/" className="text-primary text-sm font-semibold">
        DongaFleet
      </Link>
      <h1 className="mt-5 text-2xl font-semibold">Sign in to your workspace</h1>
      <p className="text-muted-foreground mt-2 text-sm">
        Use the account created for your Supabase organization.
      </p>
      <form className="mt-6 space-y-4" onSubmit={submit}>
        <FormField label="Email">
          <TextInput name="email" type="email" autoComplete="email" required />
        </FormField>
        <FormField label="Password">
          <TextInput
            name="password"
            type="password"
            autoComplete="current-password"
            required
          />
        </FormField>
        {error && (
          <p className="text-destructive text-sm" role="alert">
            {error}
          </p>
        )}
        <Button className="w-full" type="submit" disabled={pending}>
          {pending ? "Signing in…" : "Sign in"}
        </Button>
      </form>
    </section>
  );
}
