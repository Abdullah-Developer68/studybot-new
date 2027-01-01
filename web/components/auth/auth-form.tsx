"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function AuthTitle({ title, hint }: { title: string; hint: string }) {
  return (
    <div className="mb-6 text-center">
      <h1 className="text-xl font-medium tracking-[-0.02em]">{title}</h1>
      <p className="mt-1.5 text-sm text-balance text-muted-foreground">
        {hint}
      </p>
    </div>
  );
}

export function AuthField({
  label,
  name,
  ...input
}: { label: string; name: string } & React.ComponentProps<typeof Input>) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={name} className="text-[13px]">
        {label}
      </Label>
      <Input id={name} name={name} required className="h-10" {...input} />
    </div>
  );
}

export function AuthError({ children }: { children: React.ReactNode }) {
  return (
    <div
      role="alert"
      className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-[13px] text-destructive"
    >
      {children}
    </div>
  );
}

export function AuthSubmit({
  isPending,
  children,
}: {
  isPending: boolean;
  children: React.ReactNode;
}) {
  return (
    <Button
      type="submit"
      disabled={isPending}
      className="mt-1 h-10 w-full rounded-full text-sm"
    >
      {children}
    </Button>
  );
}

export function AuthSwitch({
  question,
  href,
  action,
}: {
  question: string;
  href: string;
  action: string;
}) {
  return (
    <p className="mt-5 text-center text-[13px] text-muted-foreground">
      {question}{" "}
      <Link
        href={href}
        className="rounded-sm font-medium text-foreground underline underline-offset-2 outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        {action}
      </Link>
    </p>
  );
}
