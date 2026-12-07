import Link from "next/link";
import { StudyBotMark } from "@/components/global/brand";
import { Button } from "@/components/ui/button";

// 404 for unknown URLs, using the app's theme instead of Next's default colors
export default function NotFound() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-3 bg-background px-6 text-center text-foreground">
      <StudyBotMark className="mb-2" />
      <h1 className="text-xl font-semibold tracking-[-0.02em]">
        Page not found
      </h1>
      <p className="max-w-xs text-sm text-muted-foreground">
        The page you are looking for doesn&apos;t exist or has moved.
      </p>
      <Button asChild className="mt-2 h-9 rounded-full px-4 text-sm">
        <Link href="/">Go home</Link>
      </Button>
    </div>
  );
}
