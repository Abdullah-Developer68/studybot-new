"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { HeaderFooterConfig } from "@/types/assignment";
import {
  useActiveAssignment,
  useAssignmentsActions,
  useIsHeaderFooterOpen,
} from "@/zustand/stores/assignments-store";

type Place = "headerLeft" | "headerRight" | "footerLeft" | "footerRight";

const PLACES: Array<{ key: Place; label: string; placeholder: string }> = [
  { key: "headerLeft", label: "Header left", placeholder: "Short title" },
  { key: "headerRight", label: "Header right", placeholder: "Your name" },
  { key: "footerLeft", label: "Footer left", placeholder: "Course code" },
  { key: "footerRight", label: "Footer right", placeholder: "{page}" },
];

const EMPTY: HeaderFooterConfig = {
  headerLeft: "",
  headerCenter: "",
  headerRight: "",
  footerLeft: "",
  footerCenter: "",
  footerRight: "",
  differentFirstPage: false,
  differentOddEven: false,
  showPageNumbers: true,
  startNumber: 1,
};

function HeaderFooterForm() {
  const assignment = useActiveAssignment();
  const { docChanged, headerFooterToggled } = useAssignmentsActions();
  const [draft, setDraft] = useState<HeaderFooterConfig>(
    () => assignment?.doc.headerFooter ?? { ...EMPTY, footerRight: "{page}" },
  );
  if (!assignment) return null;

  const save = (event: React.FormEvent) => {
    event.preventDefault();
    // An emptied number stays away instead of coming back by itself
    const showPageNumbers = Object.values(draft).some(
      (value) => typeof value === "string" && value.includes("{page}"),
    );
    docChanged({
      ...assignment.doc,
      headerFooter: { ...draft, showPageNumbers },
    });
    headerFooterToggled(false);
  };

  return (
    <form onSubmit={save} className="grid gap-4">
      <div className="grid gap-3 sm:grid-cols-2">
        {PLACES.map(({ key, label, placeholder }) => (
          <div key={key}>
            <Label
              htmlFor={`hf-${key}`}
              className="text-xs text-muted-foreground"
            >
              {label}
            </Label>
            <Input
              id={`hf-${key}`}
              value={draft[key]}
              maxLength={300}
              onChange={(e) =>
                setDraft((d) => ({ ...d, [key]: e.target.value }))
              }
              placeholder={placeholder}
              className="mt-1 h-9 text-sm"
            />
          </div>
        ))}
      </div>
      <DialogFooter>
        <Button
          type="button"
          variant="outline"
          className="rounded-full"
          onClick={() => headerFooterToggled(false)}
        >
          Cancel
        </Button>
        <Button type="submit" className="rounded-full">
          Save
        </Button>
      </DialogFooter>
    </form>
  );
}

export function HeaderFooterDialog() {
  const isOpen = useIsHeaderFooterOpen();
  const { headerFooterToggled } = useAssignmentsActions();
  return (
    <Dialog open={isOpen} onOpenChange={headerFooterToggled}>
      <DialogContent className="sm:max-w-[440px]">
        <DialogHeader>
          <DialogTitle>Header and footer</DialogTitle>
          <DialogDescription>
            Shown on every page. Write {"{page}"} where the page number goes.
          </DialogDescription>
        </DialogHeader>
        <HeaderFooterForm />
      </DialogContent>
    </Dialog>
  );
}
