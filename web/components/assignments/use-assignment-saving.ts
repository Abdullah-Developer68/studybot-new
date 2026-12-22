import { useCallback } from "react";
import { api } from "@/lib/api-client";
import { apiErrorMessage } from "@/lib/api-error";
import type { AssignmentDetail } from "@/types/assignment";
import {
  useActiveAssignment,
  useAssignmentSaveState,
  useAssignmentsActions,
} from "@/zustand/stores/assignments-store";

// Saves go out one by one, so an older one can never land after a newer one
let lastSave: Promise<unknown> = Promise.resolve();

export function sendAssignment(assignment: AssignmentDetail) {
  const {
    markdown = "",
    font,
    fontSize,
    lineSpacing,
    headerFooter,
  } = assignment.doc;
  const save = lastSave
    .catch(() => {})
    .then(() =>
      api.patch(`/assignments/${assignment.id}`, {
        title: assignment.title.trim() || "Untitled assignment",
        course: assignment.course,
        status: assignment.status,
        doc: { markdown, font, fontSize, lineSpacing, headerFooter },
      }),
    );
  lastSave = save;
  return save;
}

// Saves the open assignment. False when it did not work.
export function useSaveAssignment() {
  const actions = useAssignmentsActions();
  return useCallback(
    async (assignment: AssignmentDetail) => {
      actions.saveStateChanged("saving");
      try {
        await sendAssignment(assignment);
        actions.saveCompleted(assignment);
        return true;
      } catch (err) {
        actions.saveStateChanged("error");
        actions.problemShown(
          apiErrorMessage(err, "Your changes could not be saved."),
        );
        return false;
      }
    },
    [actions],
  );
}

// Makes sure the server has the text on screen before it works with it
export function useSaveNow() {
  const assignment = useActiveAssignment();
  const saveState = useAssignmentSaveState();
  const save = useSaveAssignment();
  return async () => {
    if (!assignment) return false;
    if (saveState !== "saved") return save(assignment);
    await lastSave.catch(() => {});
    return true;
  };
}

// Moves the open assignment to another template, or to none
export function useApplyTemplate() {
  const assignment = useActiveAssignment();
  const actions = useAssignmentsActions();
  const saveNow = useSaveNow();
  return async (templateId: string | null) => {
    if (!assignment) return false;
    actions.templateChangeStarted();
    if (!(await saveNow())) {
      actions.templateChangeFailed("Your changes could not be saved.");
      return false;
    }
    try {
      const { data } = await api.patch<{ assignment: AssignmentDetail }>(
        `/assignments/${assignment.id}`,
        { templateId },
      );
      // The server only sends the whole assignment when the template is a new one
      if (data.assignment.doc) actions.templateApplied(data.assignment);
      else actions.templateChangeFailed("This template is already in use.");
      return true;
    } catch (err) {
      actions.templateChangeFailed(
        apiErrorMessage(err, "The template could not be applied."),
      );
      return false;
    }
  };
}
