import { cn } from "@/lib/utils";

// Hills drawn on a 1000 x 1000 grid and stretched to fit, back to front
const hills = [
  {
    id: "hill-1",
    from: "var(--mn-hill-1)",
    to: "var(--mn-hill-2)",
    d: "M0 589C12 593 48 608 72 614C95 620 119 623 143 625C167 627 191 625 214 625C238 625 262 625 286 625C310 624 333 624 357 623C381 623 405 620 429 619C452 619 476 618 500 619C524 620 548 625 572 627C595 629 619 633 643 632C667 630 691 625 714 617C738 610 762 597 786 589C810 581 833 572 857 568C881 564 905 565 929 565C952 566 988 570 1000 571V1000H0Z",
  },
  {
    id: "hill-2",
    from: "var(--mn-hill-2)",
    to: "var(--mn-hill-2)",
    d: "M0 630C12 630 48 629 72 632C95 635 119 642 143 646C167 650 191 653 214 657C238 660 262 662 286 665C310 669 333 674 357 677C381 680 405 683 429 684C452 685 476 683 500 684C524 684 548 683 572 685C595 687 619 693 643 696C667 699 691 705 714 704C738 704 762 699 786 692C810 686 833 673 857 665C881 656 905 647 929 642C952 636 988 633 1000 632V1000H0Z",
  },
  {
    id: "hill-3",
    from: "var(--mn-hill-3)",
    to: "var(--mn-hill-3b)",
    d: "M0 749C12 744 48 730 72 718C95 706 119 689 143 678C167 668 191 658 214 655C238 652 262 655 286 659C310 663 333 673 357 679C381 686 405 693 429 701C452 708 476 715 500 724C524 732 548 743 572 752C595 760 619 771 643 774C667 778 691 778 714 774C738 771 762 760 786 753C810 745 833 736 857 730C881 725 905 722 929 719C952 716 988 712 1000 711V1000H0Z",
  },
  {
    id: "hill-4",
    from: "var(--mn-hill-4)",
    to: "var(--mn-hill-4b)",
    d: "M0 912C12 912 48 912 72 910C95 909 119 906 143 904C167 901 191 900 214 896C238 892 262 887 286 880C310 874 333 864 357 858C381 851 405 843 429 840C452 836 476 836 500 837C524 838 548 843 572 845C595 847 619 850 643 851C667 852 691 851 714 851C738 851 762 850 786 851C810 852 833 855 857 857C881 858 905 861 929 861C952 862 988 861 1000 861V1000H0Z",
  },
];

// Sky, stars, sun and hills. It is a sunset in light mode and a moonlit night
// in dark mode. sunClassName places the centre of the sun.
export function Landscape({
  id,
  sunClassName,
}: {
  // Keeps the gradient ids apart when the page shows more than one
  id: string;
  sunClassName?: string;
}) {
  return (
    <div aria-hidden className="mn-sky absolute inset-0 overflow-hidden">
      <div className="mn-stars absolute inset-x-0 top-0 h-[350px]" />
      <div
        className={cn(
          "absolute size-24 -translate-1/2 rounded-full bg-(--mn-sun)",
          "before:absolute before:top-1/2 before:left-1/2 before:size-[450%] before:-translate-1/2 before:rounded-full before:bg-[radial-gradient(closest-side,var(--mn-halo),transparent)]",
          sunClassName,
        )}
      />
      <svg
        viewBox="0 0 1000 1000"
        preserveAspectRatio="none"
        className="absolute inset-0 size-full"
      >
        <defs>
          {hills.map((hill) => (
            <linearGradient key={hill.id} id={`${id}-${hill.id}`} x2="0" y2="1">
              <stop stopColor={hill.from} />
              <stop offset="1" stopColor={hill.to} />
            </linearGradient>
          ))}
        </defs>
        {hills.map((hill) => (
          <path key={hill.id} fill={`url(#${id}-${hill.id})`} d={hill.d} />
        ))}
      </svg>
    </div>
  );
}
