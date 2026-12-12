import { Suspense } from "react";
import { AssignmentEditor } from "@/components/assignments/assignment-editor";

async function AssignmentEditorRoute({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <AssignmentEditor assignmentId={id} />;
}

export default function AssignmentDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="flex flex-1 items-center justify-center text-sm text-muted-foreground">
          Loading editor…
        </div>
      }
    >
      <AssignmentEditorRoute params={params} />
    </Suspense>
  );
}
