"use client";

import { useState } from "react";
import {
  CheckCircle2Icon,
  ChevronLeftIcon,
  ChevronRightIcon,
  EyeIcon,
  LightbulbIcon,
  XCircleIcon,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api-client";
import { cn } from "@/lib/utils";
import type { QuizData } from "@/types/chat";
import { useConversationActions } from "@/zustand/stores/conversation-store";

const LETTERS = ["A", "B", "C", "D"];
const PAGE_SIZE = 4;

// Interactive multiple-choice quiz card matching Figcraft 01d Chat — quiz
export function QuizCard({ quiz }: { quiz: QuizData }) {
  const { quizAttemptUpdated } = useConversationActions();
  const [page, setPage] = useState(1);

  const totalPages = Math.max(1, Math.ceil(quiz.questions.length / PAGE_SIZE));
  const startIdx = (page - 1) * PAGE_SIZE;
  const visibleQuestions = quiz.questions.slice(startIdx, startIdx + PAGE_SIZE);

  const answeredCount = Object.values(quiz.answers).filter(
    (a) => a.selectedIndex !== undefined || a.revealed,
  ).length;
  const correctPct =
    quiz.questionCount > 0
      ? Math.round((quiz.correctCount / quiz.questionCount) * 100)
      : 0;
  const answeredPct =
    quiz.questionCount > 0
      ? Math.round((answeredCount / quiz.questionCount) * 100)
      : 0;

  const updateAnswer = async (
    questionId: string,
    patch: { selectedIndex?: number; revealed?: boolean },
  ) => {
    const nextAnswers = {
      ...quiz.answers,
      [questionId]: patch,
    };

    let nextCorrect = 0;
    for (const q of quiz.questions) {
      const a = nextAnswers[q.id];
      if (a && !a.revealed && a.selectedIndex === q.correctIndex) {
        nextCorrect += 1;
      }
    }

    quizAttemptUpdated(quiz.id, nextAnswers, nextCorrect);

    await api
      .post(`/quizzes/${quiz.id}/attempt`, { answers: nextAnswers })
      .catch(() => {
        // Optimistic state stays visible even if offline
      });
  };

  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card">
      <div className="border-b border-border px-5 py-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-[15px] font-semibold">{quiz.title}</h3>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {quiz.questionCount} questions · Multiple choice
              {quiz.course ? ` · ${quiz.course}` : ""}
            </p>
          </div>
          <div className="text-right text-xs">
            <p className="font-medium">
              {answeredCount}{" "}
              <span className="font-normal text-muted-foreground">
                of {quiz.questionCount} answered
              </span>
            </p>
            <p className="mt-0.5 font-medium text-emerald-600 dark:text-emerald-400">
              {quiz.correctCount}{" "}
              <span className="font-normal text-muted-foreground">correct</span>
            </p>
          </div>
        </div>
        <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-muted">
          <div className="relative h-full w-full">
            <div
              className="absolute inset-y-0 left-0 bg-foreground transition-all"
              style={{ width: `${answeredPct}%` }}
            />
            <div
              className="absolute inset-y-0 left-0 bg-emerald-600 transition-all"
              style={{ width: `${correctPct}%` }}
            />
          </div>
        </div>
      </div>

      <div className="divide-y divide-border">
        {visibleQuestions.map((q) => {
          const ans = quiz.answers[q.id];
          const isCorrect =
            ans && !ans.revealed && ans.selectedIndex === q.correctIndex;
          const isWrong =
            ans &&
            !ans.revealed &&
            ans.selectedIndex !== undefined &&
            ans.selectedIndex !== q.correctIndex;
          const isRevealed = Boolean(ans?.revealed);
          const showExplanation = isCorrect || isRevealed;

          return (
            <div key={q.id} className="px-5 py-4">
              <div className="flex items-start justify-between gap-3">
                <p className="text-[13.5px] font-medium">
                  <span className="mr-2 text-muted-foreground">
                    {q.position}.
                  </span>
                  {q.prompt}
                </p>
                {isCorrect && (
                  <Badge className="shrink-0 bg-emerald-500/15 text-emerald-700 hover:bg-emerald-500/15 dark:text-emerald-400">
                    ✓ Correct
                  </Badge>
                )}
                {isRevealed && (
                  <Badge
                    variant="secondary"
                    className="shrink-0 text-muted-foreground"
                  >
                    <EyeIcon className="mr-1 size-3" strokeWidth={1.75} />
                    Revealed
                  </Badge>
                )}
              </div>

              <div className="mt-3 flex flex-col gap-2">
                {q.options.map((opt, idx) => {
                  const chosen = ans?.selectedIndex === idx;
                  const highlightCorrect =
                    (isCorrect && chosen) ||
                    (isRevealed && idx === q.correctIndex);
                  const highlightWrong = isWrong && chosen;

                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() =>
                        updateAnswer(q.id, {
                          selectedIndex: idx,
                          revealed: false,
                        })
                      }
                      className={cn(
                        "flex items-center gap-3 rounded-lg border px-3.5 py-2.5 text-left text-[13.5px] transition-colors",
                        highlightCorrect
                          ? "border-emerald-500/50 bg-emerald-500/10 text-foreground"
                          : highlightWrong
                            ? "border-destructive/50 bg-destructive/10 text-foreground"
                            : "border-border bg-card hover:bg-muted/60",
                      )}
                    >
                      <span
                        className={cn(
                          "flex size-4 shrink-0 items-center justify-center rounded-full border",
                          highlightCorrect
                            ? "border-emerald-600 bg-emerald-600 text-white"
                            : highlightWrong
                              ? "border-destructive bg-destructive text-white"
                              : "border-input",
                        )}
                      >
                        {(highlightCorrect || highlightWrong) && (
                          <span className="size-1.5 rounded-full bg-current" />
                        )}
                      </span>
                      <span className="w-4 font-mono text-xs text-muted-foreground">
                        {LETTERS[idx] ?? idx + 1}
                      </span>
                      <span className="flex-1">{opt}</span>
                      {highlightCorrect && (
                        <CheckCircle2Icon
                          className="size-4 text-emerald-600 dark:text-emerald-400"
                          strokeWidth={1.75}
                        />
                      )}
                      {highlightWrong && (
                        <XCircleIcon
                          className="size-4 text-destructive"
                          strokeWidth={1.75}
                        />
                      )}
                    </button>
                  );
                })}
              </div>

              {showExplanation && (
                <div className="mt-3 flex items-start gap-2.5 rounded-lg border border-border bg-muted/40 px-3.5 py-3 text-[13px]">
                  <LightbulbIcon
                    className="mt-0.5 size-4 shrink-0 text-emerald-600 dark:text-emerald-400"
                    strokeWidth={1.75}
                  />
                  <div>
                    <p className="font-medium text-emerald-700 dark:text-emerald-400">
                      {isCorrect ? "Correct: " : "Answer: "}
                      {LETTERS[q.correctIndex]}. {q.options[q.correctIndex]}
                    </p>
                    <p className="mt-0.5 leading-relaxed text-muted-foreground">
                      {q.explanation}
                    </p>
                  </div>
                </div>
              )}

              {!showExplanation && (
                <div className="mt-2.5 flex items-center justify-between gap-2">
                  <p className="text-xs text-destructive">
                    {isWrong
                      ? "Not quite. Try another option, or see the answer."
                      : ""}
                  </p>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => updateAnswer(q.id, { revealed: true })}
                    className="h-7 gap-1.5 rounded-full px-3 text-xs"
                  >
                    <EyeIcon className="size-3.5" strokeWidth={1.75} />
                    See answer
                  </Button>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {totalPages > 1 && (
        <div className="flex items-center justify-between border-t border-border px-5 py-3 text-xs text-muted-foreground">
          <span>
            Questions{" "}
            <strong className="font-medium text-foreground">
              {startIdx + 1}–
              {Math.min(startIdx + PAGE_SIZE, quiz.questions.length)}
            </strong>{" "}
            of {quiz.questionCount}
          </span>
          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              size="sm"
              disabled={page === 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="h-7 gap-1 px-2 text-xs"
            >
              <ChevronLeftIcon className="size-3.5" />
              Previous
            </Button>
            {Array.from({ length: totalPages }, (_, i) => i + 1).map((p) => (
              <Button
                key={p}
                variant={p === page ? "secondary" : "ghost"}
                size="sm"
                onClick={() => setPage(p)}
                className="size-7 p-0 text-xs"
              >
                {p}
              </Button>
            ))}
            <Button
              variant="ghost"
              size="sm"
              disabled={page === totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="h-7 gap-1 px-2 text-xs"
            >
              Next
              <ChevronRightIcon className="size-3.5" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
