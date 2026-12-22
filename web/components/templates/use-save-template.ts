import { useRouter } from "next/navigation";
import { api } from "@/lib/api-client";
import { apiErrorMessage } from "@/lib/api-error";
import type { TemplateDetail } from "@/types/template";
import {
  useIsTemplateSaving,
  useOpenTemplate,
  useTemplateEditorActions,
} from "@/zustand/stores/template-editor-store";
import { useTemplatesActions } from "@/zustand/stores/templates-store";

// Saves the open template. Saving a built-in one makes the student's own copy of it.
export function useSaveTemplate() {
  const router = useRouter();
  const template = useOpenTemplate();
  const isSaving = useIsTemplateSaving();
  const { saveStarted, saveFinished, saveFailed } = useTemplateEditorActions();
  const { templateAdded, templateUpdated } = useTemplatesActions();

  return async () => {
    if (!template || isSaving) return false;
    if (!template.name.trim()) {
      saveFailed("Give the template a name first.");
      return false;
    }
    saveStarted();
    try {
      const { data } = await api.patch<{ template: TemplateDetail }>(
        `/templates/${template.id}`,
        {
          name: template.name.trim(),
          description: template.description,
          category: template.category,
          body: { markdown: template.body.markdown },
          pageSetup: template.pageSetup,
          isDefault: template.isDefault,
          fields: template.fields.map((f, position) => ({
            key: f.key,
            label: f.label.trim() || f.key,
            fillFrom: f.fillFrom,
            required: f.required,
            position,
          })),
        },
      );
      saveFinished(template, data.template);
      if (data.template.id !== template.id) {
        templateAdded(data.template);
        router.replace(`/templates/${data.template.id}`);
      } else {
        templateUpdated(data.template);
      }
      return true;
    } catch (err) {
      saveFailed(apiErrorMessage(err, "Could not save the template."));
      return false;
    }
  };
}
