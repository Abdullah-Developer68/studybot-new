// PDF files name fonts by their internal names, such as "ABCDEF+TimesNewRomanPS-BoldMT"

const KNOWN: Array<[RegExp, string]> = [
  [/^times(new)?(roman)?(ps)?/i, "Times New Roman"],
  [/^helvetica|^arial(mt)?$|^arial(?!narrow|black|unicode)/i, "Arial"],
  [/^courier/i, "Courier New"],
  [/^liberationserif/i, "Liberation Serif"],
  [/^liberationsans/i, "Liberation Sans"],
  [/^liberationmono/i, "Liberation Mono"],
  [/^dejavusans/i, "DejaVu Sans"],
  [/^dejavuserif/i, "DejaVu Serif"],
  // Fonts made by TeX
  [/^(cm|sf|ec)(r|bx|ti|sl|csc)\d|^lmroman|^nimbusrom/i, "Times New Roman"],
  [/^(cm|sf)ss|^lmsans|^nimbussan/i, "Arial"],
  [/^cmtt|^lmmono|^nimbusmon/i, "Courier New"],
];

const STYLE_WORDS =
  /[-,_ ]?(bold|italic|oblique|regular|roman|medium|semibold|demibold|light|black|mt|ps|psmt|book)+$/i;

export function fontFamily(name: string | undefined): string | undefined {
  if (!name) return undefined;
  const plain = name.replace(/^[A-Z]{6}\+/, "");
  for (const [pattern, family] of KNOWN) if (pattern.test(plain)) return family;
  let base = plain;
  while (STYLE_WORDS.test(base) && base.replace(STYLE_WORDS, "").length > 2) {
    base = base.replace(STYLE_WORDS, "");
  }
  return base
    .replace(/[-_,].*$/, "")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .trim();
}
