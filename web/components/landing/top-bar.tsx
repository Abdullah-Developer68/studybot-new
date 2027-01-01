"use client";

import { MenuIcon, XIcon } from "lucide-react";
import Link from "next/link";
import { StudyBotMark } from "@/components/global/brand";
import { ThemeToggle } from "@/components/global/theme-toggle";
import { NAV_LINKS } from "@/components/landing/data";
import { StartFree } from "@/components/landing/shared/start-free";
import { cn } from "@/lib/utils";
import {
  useIsLandingMenuOpen,
  useLandingActions,
} from "@/zustand/stores/landing-store";

const linkStyles =
  "rounded-md text-[15px] font-medium tracking-[-0.01em] text-mn-z-body transition-colors outline-none hover:text-white focus-visible:ring-3 focus-visible:ring-white/40";

// Black tab that hangs from the top of the screen. On phones and tablets it
// grows downwards to show the menu.
export function TopBar() {
  const isOpen = useIsLandingMenuOpen();
  const { menuToggled, menuClosed } = useLandingActions();

  return (
    <header
      className="pointer-events-none fixed inset-x-0 top-0 z-50 flex justify-center px-4"
      onKeyDown={(event) => {
        if (event.key === "Escape") menuClosed();
      }}
    >
      {/* Click anywhere outside to close the menu */}
      {isOpen && (
        <div
          aria-hidden
          className="pointer-events-auto fixed inset-0 xl:hidden"
          onClick={menuClosed}
        />
      )}

      <div
        className={cn(
          "pointer-events-auto relative w-full max-w-[318px] rounded-b-[22px] bg-mn-nav shadow-mn-float md:max-w-[420px] xl:max-w-[760px]",
          // Small curves that join the tab to the top edge
          "before:absolute before:top-0 before:right-full before:size-4 before:bg-[radial-gradient(circle_at_0%_100%,transparent_15.5px,var(--mn-nav)_16px)]",
          "after:absolute after:top-0 after:left-full after:size-4 after:bg-[radial-gradient(circle_at_100%_100%,transparent_15.5px,var(--mn-nav)_16px)]",
        )}
      >
        <div className="flex h-[58px] items-center justify-between pr-3 pl-3.5 md:h-[62px] xl:h-16 xl:pl-5">
          <Link
            href="/"
            className="flex items-center gap-[9px] rounded-md outline-none focus-visible:ring-3 focus-visible:ring-white/40"
          >
            <StudyBotMark className="bg-white text-[#0f1116]" />
            <span className="text-lg leading-[1.2] font-semibold tracking-[-0.02em] text-white">
              StudyBot
            </span>
          </Link>

          <nav aria-label="Main" className="hidden gap-[26px] xl:flex">
            {NAV_LINKS.map(({ label, href }) => (
              <a key={href} href={href} className={linkStyles}>
                {label}
              </a>
            ))}
          </nav>

          <div className="flex items-center gap-2 md:gap-3.5 xl:gap-[18px]">
            <Link href="/sign-in" className={cn(linkStyles, "max-md:hidden")}>
              Log in
            </Link>
            <StartFree className="h-10 bg-white px-[18px] text-[15px] font-medium text-[#0f1116] hover:bg-white/85 max-[350px]:px-3" />
            <button
              type="button"
              aria-label={isOpen ? "Close menu" : "Open menu"}
              aria-expanded={isOpen}
              aria-controls="landing-menu"
              onClick={menuToggled}
              className="flex size-10 items-center justify-center rounded-full bg-white/10 text-white transition-colors outline-none hover:bg-white/20 focus-visible:ring-3 focus-visible:ring-white/40 xl:hidden"
            >
              {isOpen ? (
                <XIcon className="size-[18px]" />
              ) : (
                <MenuIcon className="size-[18px]" />
              )}
            </button>
          </div>
        </div>

        <div
          id="landing-menu"
          inert={!isOpen}
          className={cn(
            "grid transition-[grid-template-rows] duration-300 ease-out motion-reduce:transition-none xl:hidden",
            isOpen ? "grid-rows-[1fr]" : "grid-rows-[0fr]",
          )}
        >
          <div className="overflow-hidden">
            <nav
              aria-label="Menu"
              className="mx-3.5 flex flex-col border-t border-white/10 pt-2 pb-3"
            >
              {NAV_LINKS.map(({ label, href }) => (
                <a
                  key={href}
                  href={href}
                  onClick={menuClosed}
                  className={cn(linkStyles, "py-2.5 text-base")}
                >
                  {label}
                </a>
              ))}
              <Link
                href="/sign-in"
                className={cn(linkStyles, "py-2.5 text-base md:hidden")}
              >
                Log in
              </Link>
              <div className="mt-2 flex items-center justify-between border-t border-white/10 pt-3 text-base font-medium text-mn-z-body">
                Theme
                <ThemeToggle />
              </div>
            </nav>
          </div>
        </div>
      </div>
    </header>
  );
}
