import {
  Arimo,
  Caladea,
  Carlito,
  Cousine,
  Gelasio,
  Source_Serif_4,
  Tinos,
} from "next/font/google";

// Stand-ins with the same letter widths as the common Word fonts, for devices without them.
// The PDF export uses the same ones, so lines break at the same words.

const tinos = Tinos({
  variable: "--font-tinos",
  weight: ["400", "700"],
  style: ["normal", "italic"],
  subsets: ["latin"],
  preload: false,
});

const arimo = Arimo({
  variable: "--font-arimo",
  style: ["normal", "italic"],
  subsets: ["latin"],
  preload: false,
});

const cousine = Cousine({
  variable: "--font-cousine",
  weight: ["400", "700"],
  style: ["normal", "italic"],
  subsets: ["latin"],
  preload: false,
});

const carlito = Carlito({
  variable: "--font-carlito",
  weight: ["400", "700"],
  style: ["normal", "italic"],
  subsets: ["latin"],
  preload: false,
});

const caladea = Caladea({
  variable: "--font-caladea",
  weight: ["400", "700"],
  style: ["normal", "italic"],
  subsets: ["latin"],
  preload: false,
});

const gelasio = Gelasio({
  variable: "--font-gelasio",
  style: ["normal", "italic"],
  subsets: ["latin"],
  preload: false,
});

const sourceSerif = Source_Serif_4({
  variable: "--font-source-serif",
  style: ["normal", "italic"],
  subsets: ["latin"],
  preload: false,
});

export const documentFonts = [
  tinos,
  arimo,
  cousine,
  carlito,
  caladea,
  gelasio,
  sourceSerif,
]
  .map((font) => font.variable)
  .join(" ");
