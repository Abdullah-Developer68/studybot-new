import type { StaticImageData } from "next/image";

import anthropicIcon from "./icons/models/anthropic.svg";
import deepseekIcon from "./icons/models/deepseek.svg";
import geminiIcon from "./icons/models/gemini.svg";
import metaIcon from "./icons/models/meta.svg";
import openaiIcon from "./icons/models/openai.svg";

import pdfIcon from "./icons/files/pdf.svg";
import wordIcon from "./icons/files/word.svg";

// Icons by provider id. A provider without one gets a plain icon in ProviderLogo.
export const MODEL_ICONS: Partial<Record<string, StaticImageData>> = {
  openai: openaiIcon,
  anthropic: anthropicIcon,
  gemini: geminiIcon,
  meta: metaIcon,
  deepseek: deepseekIcon,
};

// File attachment icons
export const FILE_ICONS = {
  pdf: pdfIcon as StaticImageData,
  word: wordIcon as StaticImageData,
};
