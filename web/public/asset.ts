import type { StaticImageData } from "next/image";
import type { ProviderId } from "@/types/model";

import anthropicIcon from "./icons/models/anthropic.svg";
import deepseekIcon from "./icons/models/deepseek.svg";
import geminiIcon from "./icons/models/gemini.svg";
import grokIcon from "./icons/models/grok.svg";
import metaIcon from "./icons/models/meta.svg";
import mistralIcon from "./icons/models/mistral.svg";
import openaiIcon from "./icons/models/openai.svg";
import qwenIcon from "./icons/models/qwen.svg";

import pdfIcon from "./icons/files/pdf.svg";
import wordIcon from "./icons/files/word.svg";

// Model provider icons keyed by ProviderId
export const MODEL_ICONS: Record<ProviderId, StaticImageData> = {
  openai: openaiIcon,
  anthropic: anthropicIcon,
  gemini: geminiIcon,
  meta: metaIcon,
  deepseek: deepseekIcon,
  mistral: mistralIcon,
  qwen: qwenIcon,
  grok: grokIcon,
};

// File attachment icons
export const FILE_ICONS = {
  pdf: pdfIcon as StaticImageData,
  word: wordIcon as StaticImageData,
};
