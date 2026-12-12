"use client";

import { useId, useState } from "react";
import { BoxIcon, XIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useIsMobile } from "@/hooks/use-media-query";
import { useScrollbar } from "@/hooks/use-scrollbar";
import { api } from "@/lib/api-client";
import type { Skill } from "@/types/skill";
import {
  useComposerActions,
  useIsCreateSkillOpen,
} from "@/zustand/stores/composer-store";
import { useSkillsActions } from "@/zustand/stores/skills-store";

const FORM_ID = "create-skill-form";

export function CreateSkillDialogHost() {
  const open = useIsCreateSkillOpen();
  return open ? <CreateSkillDialog /> : null;
}

export function CreateSkillDialog() {
  const isMobile = useIsMobile();
  const open = useIsCreateSkillOpen();
  const { createSkillClosed } = useComposerActions();
  const onOpenChange = (next: boolean) => {
    if (!next) createSkillClosed();
  };

  const [attachScroll, scrollbar] = useScrollbar<HTMLDivElement>();
  const form = <CreateSkillForm />;
  const actions = (
    <>
      <Button
        type="button"
        variant="outline"
        className="h-10 flex-1 rounded-full px-[18px] sm:flex-none"
        onClick={createSkillClosed}
      >
        Cancel
      </Button>
      <Button
        type="submit"
        form={FORM_ID}
        className="h-10 flex-1 rounded-full px-[18px] sm:flex-none"
      >
        Save skill
      </Button>
    </>
  );
  const description = "Save instructions you can reuse with / in any chat.";

  if (isMobile) {
    return (
      <Drawer open={open} onOpenChange={onOpenChange} repositionInputs={false}>
        <DrawerContent className="bg-card">
          <DrawerHeader className="flex-row items-center justify-between border-b border-border py-2 pr-3 pl-5 text-left!">
            <DrawerTitle className="text-base font-medium">
              Create skill
            </DrawerTitle>
            <DrawerDescription className="sr-only">
              {description}
            </DrawerDescription>
            <DrawerClose asChild>
              <Button
                variant="ghost"
                size="icon"
                className="text-muted-foreground"
                aria-label="Close"
              >
                <XIcon strokeWidth={1.75} />
              </Button>
            </DrawerClose>
          </DrawerHeader>
          <div
            ref={attachScroll}
            className="scrollbar-none overflow-y-auto px-4 py-4"
          >
            {form}
          </div>
          {scrollbar}
          <DrawerFooter className="flex-row gap-2 border-t border-border px-4 pt-4">
            {actions}
          </DrawerFooter>
        </DrawerContent>
      </Drawer>
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        className="gap-0 overflow-hidden rounded-lg border border-border bg-card p-0 ring-0 sm:max-w-[520px]"
      >
        <DialogHeader className="flex-row items-center justify-between border-b border-border py-3 pr-3 pl-5">
          <DialogTitle className="text-base font-medium">
            Create skill
          </DialogTitle>
          <DialogDescription className="sr-only">
            {description}
          </DialogDescription>
          <DialogClose asChild>
            <Button
              variant="ghost"
              size="icon"
              className="text-muted-foreground"
              aria-label="Close"
            >
              <XIcon strokeWidth={1.75} />
            </Button>
          </DialogClose>
        </DialogHeader>
        <div className="px-5 py-5">{form}</div>
        <DialogFooter className="mx-0 mb-0 gap-2 rounded-none border-t border-border bg-card px-5 py-3">
          {actions}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function CreateSkillForm() {
  const { skillAdded } = useSkillsActions();
  const { skillSaved } = useComposerActions();
  const [name, setName] = useState("");
  const [command, setCommand] = useState("");
  const [instructions, setInstructions] = useState("");
  const [error, setError] = useState<string | null>(null);
  const fieldId = useId();
  const slug = command || "command";

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!name.trim() || !command.trim() || !instructions.trim()) return;
    setError(null);
    try {
      const { data } = await api.post<{ skill: Skill }>("/skills", {
        name: name.trim(),
        command: command.trim(),
        instructions: instructions.trim(),
      });
      skillAdded(data.skill);
      skillSaved();
    } catch {
      setError("Could not save skill. Command may already exist.");
    }
  };

  return (
    <form id={FORM_ID} className="flex flex-col gap-4" onSubmit={handleSubmit}>
      {error && <p className="text-xs text-destructive">{error}</p>}
      <div className="flex flex-col gap-2">
        <Label
          htmlFor={`${fieldId}-name`}
          className="text-[13px] font-normal text-muted-foreground"
        >
          Name
        </Label>
        <InputGroup className="h-10 rounded-md border-input bg-card dark:bg-card">
          <InputGroupAddon className="pl-3 text-skill">
            <BoxIcon className="size-4" strokeWidth={1.75} />
          </InputGroupAddon>
          <InputGroupInput
            id={`${fieldId}-name`}
            required
            autoFocus
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Lecture summariser"
            className="text-sm"
          />
        </InputGroup>
      </div>

      <div className="flex flex-col gap-2">
        <Label
          htmlFor={`${fieldId}-command`}
          className="text-[13px] font-normal text-muted-foreground"
        >
          Command
        </Label>
        <InputGroup className="h-10 rounded-md border-input bg-card dark:bg-card">
          <InputGroupAddon className="pl-3 text-sm text-muted-foreground">
            /
          </InputGroupAddon>
          <InputGroupInput
            id={`${fieldId}-command`}
            required
            value={command}
            onChange={(event) =>
              setCommand(
                event.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""),
              )
            }
            placeholder="summarise"
            className="text-sm"
          />
        </InputGroup>
      </div>

      <div className="flex flex-col gap-2">
        <Label
          htmlFor={`${fieldId}-instructions`}
          className="text-[13px] font-normal text-muted-foreground"
        >
          Instructions
        </Label>
        <Textarea
          id={`${fieldId}-instructions`}
          required
          value={instructions}
          onChange={(event) => setInstructions(event.target.value)}
          placeholder="Read the slides or notes I attach. Give me the 5 key points in plain English…"
          className="min-h-[118px] rounded-md border-input bg-card px-3 py-2.5 text-sm leading-normal dark:bg-card"
        />
        <p className="text-xs text-muted-foreground">
          StudyBot follows these every time you type /{slug}.
        </p>
      </div>
    </form>
  );
}
