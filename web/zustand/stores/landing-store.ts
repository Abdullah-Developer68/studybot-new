import { create } from "zustand";
import { demoQuestions, essayTemplates } from "@/components/landing/data";

// What the visitor did in the page's try-it-yourself demos
type LandingStore = {
  questionIndex: number;
  // The picked option of each question
  answers: Record<number, number>;
  // The flagged sentence: still offered, rewritten, or kept as it was
  rewrite: "offered" | "used" | "kept";
  essayTemplate: string;
  actions: {
    answerPicked: (question: number, option: number) => void;
    nextQuestionOpened: () => void;
    rewriteUsed: () => void;
    originalKept: () => void;
    rewriteUndone: () => void;
    essayTemplatePicked: (name: string) => void;
  };
};

const useLandingStore = create<LandingStore>()((set) => ({
  questionIndex: 0,
  answers: {},
  rewrite: "offered",
  essayTemplate: essayTemplates[0].name,
  actions: {
    // The first answer counts, like in the app
    answerPicked: (question, option) =>
      set((s) =>
        question in s.answers
          ? s
          : { answers: { ...s.answers, [question]: option } },
      ),
    // After the last question the round starts again without answers
    nextQuestionOpened: () =>
      set((s) => {
        const next = (s.questionIndex + 1) % demoQuestions.length;
        const answers = { ...s.answers };
        delete answers[next];
        return { questionIndex: next, answers };
      }),
    rewriteUsed: () => set({ rewrite: "used" }),
    originalKept: () => set({ rewrite: "kept" }),
    rewriteUndone: () => set({ rewrite: "offered" }),
    essayTemplatePicked: (essayTemplate) => set({ essayTemplate }),
  },
}));

export const useQuestionIndex = () => useLandingStore((s) => s.questionIndex);
export const usePickedAnswer = (question: number) =>
  useLandingStore((s) => s.answers[question] ?? null);
export const useRewrite = () => useLandingStore((s) => s.rewrite);
export const useEssayTemplate = () => useLandingStore((s) => s.essayTemplate);
export const useLandingActions = () => useLandingStore((s) => s.actions);
