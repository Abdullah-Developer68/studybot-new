import Link from "next/link";
import { StudyBotMark } from "@/components/global/brand";

// Centered card shared by the sign-in and sign-up pages
export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-background px-4 py-10 text-foreground">
      <main className="w-full max-w-[400px] rounded-lg border border-border bg-card p-6 sm:p-7">
        <Link
          href="/"
          aria-label="StudyBot home"
          className="mx-auto mb-4 block w-fit rounded-xl outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          <StudyBotMark className="size-10 rounded-xl" iconClassName="size-5" />
        </Link>
        {children}
      </main>
    </div>
  );
}
