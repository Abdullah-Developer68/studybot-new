import Image from "next/image";
import Link from "next/link";
import { StudyBotMark } from "@/components/global/brand";
import { ThemeToggle } from "@/components/global/theme-toggle";
import { Landscape } from "@/components/landing/shared/landscape";

const columns = [
  {
    title: "Product",
    links: [
      { label: "Study chat", href: "#job-chat" },
      { label: "Quizzes", href: "#quizzes" },
      { label: "Writing", href: "#writing" },
      { label: "Templates", href: "#job-templates" },
    ],
  },
  {
    title: "Account",
    links: [
      { label: "Start free", href: "/sign-up" },
      { label: "Log in", href: "/sign-in" },
      { label: "Pricing", href: "#pricing" },
    ],
  },
];

export function Footer() {
  return (
    <footer className="relative h-[741px] overflow-hidden rounded-t-[28px] text-white md:h-[641px] md:rounded-t-[36px] xl:h-[701px] xl:rounded-t-[44px]">
      <Landscape
        id="footer"
        sunClassName="top-[56%] left-[74%] size-[111px] md:top-[48%] md:left-[22%] md:size-24 xl:top-[42%] xl:left-[30%] xl:size-[105px]"
      />

      <div className="relative mx-auto flex max-w-[1440px] flex-col gap-[22px] px-5 pt-12 md:flex-row md:justify-between md:px-10 md:pt-14 xl:px-15 xl:pt-16">
        <div className="flex flex-col items-start gap-3.5">
          <div className="flex items-center gap-[9px]">
            <StudyBotMark className="bg-white text-[#0f1116]" />
            <span className="text-lg leading-[1.2] font-semibold tracking-[-0.02em]">
              StudyBot
            </span>
          </div>
          <p className="max-w-[220px] text-sm leading-[1.45] text-white/85">
            Study chat, quizzes and writing for students.
          </p>
          <div className="flex items-center gap-3.5 text-sm text-white/85">
            <ThemeToggle />© StudyBot
          </div>
        </div>

        <div className="flex flex-wrap gap-x-3.5 gap-y-6 md:gap-5 xl:gap-7">
          {columns.map(({ title, links }) => (
            <nav
              key={title}
              aria-label={title}
              className="flex w-25 flex-col items-start gap-2.5 text-sm leading-[1.45] md:w-30 xl:w-35"
            >
              <h2 className="font-semibold tracking-[-0.01em]">{title}</h2>
              {links.map(({ label, href }) => (
                <Link
                  key={label}
                  href={href}
                  className="rounded-sm text-white/85 transition-colors outline-none hover:text-white focus-visible:ring-3 focus-visible:ring-white/50"
                >
                  {label}
                </Link>
              ))}
            </nav>
          ))}
        </div>
      </div>

      <Image
        src="/landing/wordmark.svg"
        alt=""
        width={1288}
        height={248}
        unoptimized
        className="absolute bottom-9 left-1/2 w-[calc(100%-40px)] max-w-[1210px] -translate-x-1/2 md:bottom-12 md:w-[86.5%] xl:bottom-14"
      />
    </footer>
  );
}
