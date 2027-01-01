import jobsChatLight from "./jobs/chat-light.webp";
import jobsChatDark from "./jobs/chat-dark.webp";
import jobsChatPhoneLight from "./jobs/chat-phone-light.webp";
import jobsChatPhoneDark from "./jobs/chat-phone-dark.webp";
import jobsQuizzesLight from "./jobs/quizzes-light.webp";
import jobsQuizzesDark from "./jobs/quizzes-dark.webp";
import jobsQuizzesPhoneLight from "./jobs/quizzes-phone-light.webp";
import jobsQuizzesPhoneDark from "./jobs/quizzes-phone-dark.webp";
import jobsWritingLight from "./jobs/writing-light.webp";
import jobsWritingDark from "./jobs/writing-dark.webp";
import jobsWritingPhoneLight from "./jobs/writing-phone-light.webp";
import jobsWritingPhoneDark from "./jobs/writing-phone-dark.webp";
import jobsTemplatesLight from "./jobs/templates-light.webp";
import jobsTemplatesDark from "./jobs/templates-dark.webp";
import jobsTemplatesPhoneLight from "./jobs/templates-phone-light.webp";
import jobsTemplatesPhoneDark from "./jobs/templates-phone-dark.webp";
import jobsScoreLight from "./jobs/score-light.webp";
import jobsScoreDark from "./jobs/score-dark.webp";
import jobsScorePhoneLight from "./jobs/score-phone-light.webp";
import jobsScorePhoneDark from "./jobs/score-phone-dark.webp";
import jobsSkillsLight from "./jobs/skills-light.webp";
import jobsSkillsDark from "./jobs/skills-dark.webp";
import jobsSkillsPhoneLight from "./jobs/skills-phone-light.webp";
import jobsSkillsPhoneDark from "./jobs/skills-phone-dark.webp";
import askQuizLight from "./ask/quiz-light.webp";
import askQuizDark from "./ask/quiz-dark.webp";
import askScoreLight from "./ask/score-light.webp";
import askScoreDark from "./ask/score-dark.webp";
import askSkillsLight from "./ask/skills-light.webp";
import askSkillsDark from "./ask/skills-dark.webp";
import editorChatLight from "./editor/chat-light.webp";
import editorChatDark from "./editor/chat-dark.webp";
import editorChatPhoneLight from "./editor/chat-phone-light.webp";
import editorChatPhoneDark from "./editor/chat-phone-dark.webp";
import editorWriteLight from "./editor/write-light.webp";
import editorWriteDark from "./editor/write-dark.webp";
import editorWritePhoneLight from "./editor/write-phone-light.webp";
import editorWritePhoneDark from "./editor/write-phone-dark.webp";
import editorTemplatesLight from "./editor/templates-light.webp";
import editorTemplatesDark from "./editor/templates-dark.webp";
import editorTemplatesPhoneLight from "./editor/templates-phone-light.webp";
import editorTemplatesPhoneDark from "./editor/templates-phone-dark.webp";
import deckDesktopLight from "./deck/desktop-light.webp";
import deckDesktopDark from "./deck/desktop-dark.webp";
import deckTabletLight from "./deck/tablet-light.webp";
import deckTabletDark from "./deck/tablet-dark.webp";
import deckPhoneLight from "./deck/phone-light.webp";
import deckPhoneDark from "./deck/phone-dark.webp";
import metaIcon from "./models/meta.webp";
import openaiIcon from "./models/openai.webp";
import anthropicIcon from "./models/anthropic.webp";
import googleIcon from "./models/google.webp";
import deepseekIcon from "./models/deepseek.webp";

// App screens for the "Six jobs" section
export const JOB_IMAGES = {
  chat: {
    desktop: { light: jobsChatLight, dark: jobsChatDark },
    phone: { light: jobsChatPhoneLight, dark: jobsChatPhoneDark },
  },
  quizzes: {
    desktop: { light: jobsQuizzesLight, dark: jobsQuizzesDark },
    phone: { light: jobsQuizzesPhoneLight, dark: jobsQuizzesPhoneDark },
  },
  writing: {
    desktop: { light: jobsWritingLight, dark: jobsWritingDark },
    phone: { light: jobsWritingPhoneLight, dark: jobsWritingPhoneDark },
  },
  templates: {
    desktop: { light: jobsTemplatesLight, dark: jobsTemplatesDark },
    phone: { light: jobsTemplatesPhoneLight, dark: jobsTemplatesPhoneDark },
  },
  score: {
    desktop: { light: jobsScoreLight, dark: jobsScoreDark },
    phone: { light: jobsScorePhoneLight, dark: jobsScorePhoneDark },
  },
  skills: {
    desktop: { light: jobsSkillsLight, dark: jobsSkillsDark },
    phone: { light: jobsSkillsPhoneLight, dark: jobsSkillsPhoneDark },
  },
};

// Close-up screens for the "Ask the way" rows
export const ASK_IMAGES = {
  quiz: { light: askQuizLight, dark: askQuizDark },
  score: { light: askScoreLight, dark: askScoreDark },
  skills: { light: askSkillsLight, dark: askSkillsDark },
};

// Full app screens shown on the laptop and the phone
export const EDITOR_IMAGES = {
  chat: {
    desktop: { light: editorChatLight, dark: editorChatDark },
    phone: { light: editorChatPhoneLight, dark: editorChatPhoneDark },
  },
  write: {
    desktop: { light: editorWriteLight, dark: editorWriteDark },
    phone: { light: editorWritePhoneLight, dark: editorWritePhoneDark },
  },
  templates: {
    desktop: { light: editorTemplatesLight, dark: editorTemplatesDark },
    phone: { light: editorTemplatesPhoneLight, dark: editorTemplatesPhoneDark },
  },
};

// 3D slide deck, one render per screen size
export const DECK_IMAGES = {
  desktop: { light: deckDesktopLight, dark: deckDesktopDark },
  tablet: { light: deckTabletLight, dark: deckTabletDark },
  phone: { light: deckPhoneLight, dark: deckPhoneDark },
};

// 3D model maker icons
export const MODEL_BLOCKS = {
  meta: metaIcon,
  openai: openaiIcon,
  anthropic: anthropicIcon,
  google: googleIcon,
  deepseek: deepseekIcon,
};
