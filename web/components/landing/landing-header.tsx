"use client";

import { useState } from "react";
import Link from "next/link";
import { MenuIcon } from "lucide-react";
import { useScroll } from "motion/react";
import * as m from "motion/react-m";
import { StudyBotMark } from "@/components/global/brand";
import { ThemeToggle } from "@/components/global/theme-toggle";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { navLinks } from "./data";

// Stays on top while scrolling; the line below it fills as the page is read
export function LandingHeader() {
  const { scrollYProgress } = useScroll();

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background/85 backdrop-blur-md">
      <div className="mx-auto flex h-16 w-full max-w-[1320px] items-center justify-between gap-4 px-5 sm:px-8 lg:px-12 xl:px-9">
        <div className="flex items-center gap-9">
          <Link href="/" className="flex items-center gap-[9px]">
            <StudyBotMark />
            <span className="text-base font-semibold tracking-[-0.025em]">
              StudyBot
            </span>
          </Link>
          <nav aria-label="Page sections" className="hidden lg:block">
            <ul className="flex items-center gap-6 text-[13.5px]">
              {navLinks.map(({ href, label }) => (
                <li key={href}>
                  <a
                    href={href}
                    className="rounded-sm transition-colors outline-none hover:text-muted-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
                  >
                    {label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        </div>
        <div className="flex items-center gap-2 sm:gap-2.5">
          <ThemeToggle className="hidden sm:flex" />
          <ThemeToggle variant="icon" className="sm:hidden" />
          <Button
            asChild
            variant="outline"
            className="hidden rounded-full bg-card px-4 sm:inline-flex"
          >
            <Link href="/sign-in">Log in</Link>
          </Button>
          <Button asChild className="rounded-full px-4">
            <Link href="/sign-up">Get started</Link>
          </Button>
          <MobileMenu />
        </div>
      </div>
      <m.div
        aria-hidden
        className="absolute inset-x-0 -bottom-px h-px origin-left bg-foreground"
        style={{ scaleX: scrollYProgress }}
      />
    </header>
  );
}

function MobileMenu() {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Open menu"
          className="lg:hidden"
        >
          <MenuIcon className="size-[18px]" strokeWidth={1.75} />
        </Button>
      </SheetTrigger>
      <SheetContent aria-describedby={undefined}>
        <SheetHeader>
          <SheetTitle>Menu</SheetTitle>
        </SheetHeader>
        <nav aria-label="Page sections" className="px-4">
          <ul className="flex flex-col">
            {navLinks.map(({ href, label }) => (
              <li key={href} className="border-b border-border">
                <a
                  href={href}
                  onClick={close}
                  className="block py-3.5 text-lg tracking-[-0.02em]"
                >
                  {label}
                </a>
              </li>
            ))}
          </ul>
          <Button
            asChild
            variant="outline"
            className="mt-6 h-11 w-full rounded-full"
          >
            <Link href="/sign-in">Log in</Link>
          </Button>
        </nav>
      </SheetContent>
    </Sheet>
  );
}
