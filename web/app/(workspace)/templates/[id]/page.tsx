import { Suspense } from "react";
import { TemplateEditor } from "@/components/templates/template-editor";

async function TemplateEditorRoute({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <TemplateEditor templateId={id} />;
}

export default function TemplateDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="flex flex-1 items-center justify-center text-sm text-muted-foreground">
          Loading template…
        </div>
      }
    >
      <TemplateEditorRoute params={params} />
    </Suspense>
  );
}
