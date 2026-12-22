import Link from "next/link";
import { StudyBotMark } from "@/components/global/brand";
import { navLinks } from "./data";

const groups = [
  {
    title: "Product",
    links: [
      { href: "/chat", label: "Study chat" },
      { href: "/assignments", label: "Assignments" },
      { href: "/templates", label: "Templates" },
    ],
  },
  { title: "On this page", links: navLinks.slice(0, 4) },
  {
    title: "Account",
    links: [
      { href: "/sign-up", label: "Create account" },
      { href: "/sign-in", label: "Log in" },
      { href: "/pricing", label: "Plans and pricing" },
    ],
  },
];

export function LandingFooter() {
  return (
    <footer className="mx-auto w-full max-w-[1320px] px-5 pt-14 pb-10 sm:px-8 lg:px-12 xl:px-9">
      <div className="grid gap-10 sm:grid-cols-[1.6fr_1fr_1fr_1fr] sm:gap-8">
        <div>
          <Link href="/" className="inline-flex items-center gap-[9px]">
            <StudyBotMark className="bg-faint text-background" />
            <span className="text-lg font-semibold tracking-[-0.025em] text-faint">
              StudyBot
            </span>
          </Link>
          <p className="mt-4 max-w-[260px] text-[13px] leading-relaxed text-muted-foreground">
            StudyBot can make mistakes. Check important facts against your
            course materials.
          </p>
        </div>
        <div className="contents max-sm:grid max-sm:grid-cols-2 max-sm:gap-8">
          {groups.map(({ title, links }) => (
            <nav key={title} aria-label={title}>
              <h2 className="text-[13px] font-medium">{title}</h2>
              <ul className="mt-3 space-y-2.5 text-[13px] text-muted-foreground">
                {links.map(({ href, label }) => (
                  <li key={href}>
                    <Link
                      href={href}
                      className="transition-colors hover:text-foreground"
                    >
                      {label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>
      </div>
      <p className="mt-12 text-xs text-muted-foreground">
        © StudyBot · Made for students
      </p>
    </footer>
  );
}
