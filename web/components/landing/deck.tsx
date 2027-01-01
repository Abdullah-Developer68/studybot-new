"use client";

import {
  type CSSProperties,
  type PointerEvent,
  useEffect,
  useRef,
} from "react";
import { HandNote } from "@/components/landing/shared/section-heading";
import { cn } from "@/lib/utils";

const CARD_COUNT = 24;
// Card 8 is the white one that slides up
const ANSWER_INDEX = 7;
// How far the touched card and the ones next to it lift, nearest first
const LIFTS = [54, 28, 11];

// Far cards come first, so near cards are painted over them
const cards = Array.from(
  { length: CARD_COUNT },
  (_, index) => CARD_COUNT - 1 - index,
);

// The deck of cards. --rise goes from 0 to 1 while the section scrolls into
// view, and the styles in midnight.css turn it into movement. It stays at 1
// without JavaScript or with reduced motion, so the answer is always readable.
export function Deck() {
  const deckRef = useRef<HTMLDivElement>(null);
  const answerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const deck = deckRef.current;
    const answer = answerRef.current;
    if (!deck || !answer) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    let frame = 0;
    const update = () => {
      frame = 0;
      // The slot does not move with its card, so it is a steady point to measure
      const top = answer.getBoundingClientRect().top / window.innerHeight;
      const rise = Math.min(1, Math.max(0, (0.94 - top) / 0.28));
      deck.style.setProperty("--rise", rise.toFixed(3));
    };
    const requestUpdate = () => {
      frame ||= requestAnimationFrame(update);
    };

    update();
    window.addEventListener("scroll", requestUpdate, { passive: true });
    window.addEventListener("resize", requestUpdate);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", requestUpdate);
      window.removeEventListener("resize", requestUpdate);
    };
  }, []);

  // Lift one card and its neighbours. Without an index they all drop back.
  const liftAround = (index?: number) => {
    for (const card of deckRef.current?.querySelectorAll<HTMLElement>(
      "[data-card]",
    ) ?? []) {
      const distance = Math.abs(Number(card.dataset.card) - (index ?? NaN));
      card.style.setProperty("--lift", String(LIFTS[distance] ?? 0));
    }
  };

  // A finger keeps its first target while it moves, so look up the card under it
  const followPointer = (event: PointerEvent) => {
    const card = document
      .elementFromPoint(event.clientX, event.clientY)
      ?.closest<HTMLElement>("[data-card]");
    liftAround(card ? Number(card.dataset.card) : undefined);
  };
  const dropCards = () => liftAround();

  return (
    <div className="@container relative -mx-5 -mb-8 md:absolute md:top-[-60px] md:left-1/2 md:m-0 md:w-[834px] md:-translate-x-1/2 xl:w-[1440px]">
      <div
        ref={deckRef}
        className="mn-deck touch-pan-y select-none"
        onPointerDown={followPointer}
        onPointerMove={followPointer}
        onPointerUp={(event) => {
          if (event.pointerType !== "mouse") dropCards();
        }}
        onPointerLeave={dropCards}
        onPointerCancel={dropCards}
      >
        {cards.map((index) => {
          const isAnswer = index === ANSWER_INDEX;
          const isCover = index === 0;
          return (
            <div
              key={index}
              ref={isAnswer ? answerRef : undefined}
              data-card={index}
              className="mn-deck-slot"
              style={{ "--i": index } as CSSProperties}
            >
              <div className={cn("mn-deck-card", isAnswer && "mn-deck-answer")}>
                <span
                  aria-hidden
                  className={cn(
                    "mn-deck-number",
                    !isAnswer && !isCover && "max-md:hidden",
                  )}
                >
                  {index + 1}
                </span>
                {isCover && (
                  <p className="mn-deck-text">
                    <span className="mn-deck-title">StudyBot</span>
                    Your best friend
                  </p>
                )}
                {isAnswer && (
                  <p className="mn-deck-text">
                    <span className="mn-deck-title">Found it.</span>
                    Your answer is on{" "}
                    <span className="mn-deck-mark">page 8</span>.
                  </p>
                )}
              </div>
            </div>
          );
        })}

        {/* Hand-drawn pointer, shown once the white card is up */}
        <div aria-hidden className="mn-deck-pointer text-mn-amber">
          <HandNote className="absolute top-[calc(93*var(--u))] left-3 rotate-6 text-[min(6.4vw,25px)] leading-[1.05] whitespace-nowrap md:top-[59px] md:left-[calc(50%+260px)] md:rotate-4 md:text-[27px] xl:top-[83px] xl:left-[calc(50%+279px)]">
            right here
          </HandNote>
          <svg
            viewBox="-1 -1 46 34"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="absolute top-[calc(128*var(--u))] left-[calc(20px+min(10.2vw,40px))] w-[min(11.5vw,46px)] md:hidden"
          >
            <path d="M0 0C4 18 22 30 44 26M35.5 23.2 44 26 37 31.7" />
          </svg>
          <svg
            viewBox="-1 -1 52 26"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="absolute top-[84px] left-[calc(50%+212px)] hidden w-[41px] md:block xl:top-[108px] xl:left-[calc(50%+220px)] xl:w-[52px]"
          >
            <path d="M50 0C26 2 8 10 0 24M7.7 19.3 0 24 .2 15" />
          </svg>
        </div>
      </div>
    </div>
  );
}
