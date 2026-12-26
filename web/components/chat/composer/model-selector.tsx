"use client";

import {
  CheckIcon,
  ChevronDownIcon,
  LockIcon,
  SearchIcon,
  StarIcon,
} from "lucide-react";
import { ProviderLogo } from "@/components/global/brand";
import { Button } from "@/components/ui/button";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { useIsMobile } from "@/hooks/use-media-query";
import { useScrollbar } from "@/hooks/use-scrollbar";
import { REASONING_LABELS } from "@/lib/reasoning-labels";
import { cn } from "@/lib/utils";
import type { PickerFilter } from "@/types/model";
import {
  useIsModelSelected,
  useIsPickerFilterActive,
  useIsPickerOpen,
  useModel,
  useModelsActions,
  useModelsStatus,
  usePickerFilterLabel,
  usePickerQuery,
  useProviders,
  useSelectedModel,
  useSelectedReasoningLevel,
  useVisibleModels,
} from "@/zustand/stores/models-store";

// Model button and picker (popover on desktop, bottom drawer on phones)
export function ModelSelector() {
  const isMobile = useIsMobile();
  const selected = useSelectedModel();
  const reasoning = useSelectedReasoningLevel();
  const status = useModelsStatus();
  const open = useIsPickerOpen();
  const { pickerOpened, pickerClosed } = useModelsActions();
  const onOpenChange = (next: boolean) =>
    next ? pickerOpened() : pickerClosed();

  const label = reasoning ? REASONING_LABELS[reasoning] : null;
  const trigger = (
    <Button
      variant="ghost"
      className="h-8 min-w-0 gap-1.5 rounded-full px-2.5 text-[13px] text-muted-foreground"
      aria-label={
        selected
          ? `Model: ${selected.name}${label ? `, reasoning: ${label}` : ""}`
          : "Choose a model"
      }
    >
      {selected ? (
        <>
          <ProviderLogo provider={selected.provider} className="size-4" />
          <span className="truncate text-foreground">{selected.name}</span>
          <span className="hidden text-xs text-muted-foreground sm:inline">
            {label}
          </span>
        </>
      ) : status === "loading" ? (
        <span className="h-3 w-24 animate-pulse rounded-full bg-muted" />
      ) : (
        <span>Models unavailable</span>
      )}
      <ChevronDownIcon className="size-3.5" strokeWidth={1.75} />
    </Button>
  );

  const panel = <ModelPicker />;

  if (isMobile) {
    return (
      <Drawer open={open} onOpenChange={onOpenChange}>
        <DrawerTrigger asChild>{trigger}</DrawerTrigger>
        <DrawerContent className="max-h-[85vh]! bg-card">
          <DrawerTitle className="sr-only">Choose a model</DrawerTitle>
          <DrawerDescription className="sr-only">
            Pick the AI model and reasoning level for this chat.
          </DrawerDescription>
          {panel}
        </DrawerContent>
      </Drawer>
    );
  }

  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger asChild>{trigger}</PopoverTrigger>
      <PopoverContent
        side="top"
        align="start"
        sideOffset={12}
        collisionPadding={16}
        className="w-[min(560px,calc(100vw-2rem))] overflow-hidden rounded-lg border border-border bg-card p-0 shadow-[0_16px_40px_-12px_rgb(0_0_0/0.3)] ring-0 dark:shadow-[0_16px_40px_-12px_rgb(0_0_0/0.8)]"
      >
        {panel}
      </PopoverContent>
    </Popover>
  );
}

// Three-column layout on desktop: provider rail, model list, reasoning levels
function ModelPicker() {
  const isMobile = useIsMobile();
  const query = usePickerQuery();
  const list = useVisibleModels();
  const status = useModelsStatus();
  const providers = useProviders();
  const { pickerSearched } = useModelsActions();
  const [attachRailScroll, railScrollbar] = useScrollbar<HTMLElement>();
  const [attachListScroll, listScrollbar] = useScrollbar<HTMLDivElement>();

  return (
    <div
      className={cn(
        "flex min-h-0 flex-col text-foreground sm:flex-row",
        isMobile ? "max-h-[calc(85vh-24px)]" : "h-[340px]",
      )}
    >
      <div className="flex min-h-0 flex-1">
        <div className="relative flex shrink-0 border-r border-border">
          <nav
            ref={attachRailScroll}
            aria-label="Providers"
            className="scrollbar-none flex w-12 flex-col items-center gap-1 overflow-y-auto py-2"
          >
            <RailItem filter="favourites">
              <StarIcon
                className="size-[18px] fill-current"
                strokeWidth={1.75}
              />
            </RailItem>
            <span className="my-1 h-px w-6 bg-border" />
            {providers.map((p) => (
              <RailItem key={p.id} filter={p.id}>
                <ProviderLogo provider={p.id} className="size-[18px]" />
              </RailItem>
            ))}
          </nav>
          {railScrollbar}
        </div>

        <div className="relative flex min-w-0 flex-1 flex-col">
          <div className="flex h-11 shrink-0 items-center gap-2 border-b border-border px-3 text-muted-foreground">
            <SearchIcon className="size-4 shrink-0" strokeWidth={1.75} />
            <input
              value={query}
              onChange={(event) => pickerSearched(event.target.value)}
              placeholder="Search models…"
              aria-label="Search models"
              className="min-w-0 flex-1 bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground"
            />
          </div>

          <div
            ref={attachListScroll}
            role="listbox"
            aria-label="Models"
            className="scrollbar-none flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto p-1.5"
          >
            {list.map((model) => (
              <ModelRow key={model.id} id={model.id} />
            ))}
            {list.length === 0 && (
              <p className="px-3 py-6 text-center text-xs text-muted-foreground">
                {status === "failed"
                  ? "Models could not be loaded. Close this and try again."
                  : status === "loading"
                    ? "Loading models…"
                    : "No models found."}
              </p>
            )}
          </div>
          {listScrollbar}
        </div>
      </div>

      <ReasoningPane />
    </div>
  );
}

// Filter button in the picker's left rail
function RailItem({
  filter,
  children,
}: {
  filter: PickerFilter;
  children: React.ReactNode;
}) {
  const label = usePickerFilterLabel(filter);
  const active = useIsPickerFilterActive(filter);
  const { pickerFilterChosen } = useModelsActions();

  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active}
      onClick={() => pickerFilterChosen(filter)}
      className={cn(
        "relative flex size-9 shrink-0 items-center justify-center rounded-md text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50",
        active && "bg-muted text-foreground",
      )}
    >
      {children}
      {active && (
        <span
          aria-hidden
          className="absolute top-2 right-0 bottom-2 w-0.5 rounded-full bg-foreground"
        />
      )}
    </button>
  );
}

// Model row: icon, name, and either a lock or a favourite star
function ModelRow({ id }: { id: string }) {
  const model = useModel(id);
  const selected = useIsModelSelected(id);
  const { modelSelected, favouriteToggled } = useModelsActions();
  if (!model) return null;

  if (model.locked) {
    return (
      <div
        role="option"
        aria-selected={false}
        aria-disabled="true"
        title="Upgrade your plan to use this model"
        className="flex cursor-not-allowed items-center gap-2.5 rounded-md py-2 pr-3.5 pl-2.5 opacity-45"
      >
        <ProviderLogo provider={model.provider} className="size-[18px]" />
        <span className="min-w-0 flex-1 truncate text-sm font-medium">
          {model.name}
        </span>
        <LockIcon
          aria-label="Locked"
          className="size-3.5 shrink-0"
          strokeWidth={1.75}
        />
      </div>
    );
  }

  return (
    <div
      className={cn(
        "flex items-center gap-1 rounded-md pr-1.5 transition-colors hover:bg-muted/60",
        selected && "bg-muted hover:bg-muted",
      )}
    >
      <button
        type="button"
        role="option"
        aria-selected={selected}
        onClick={() => modelSelected(id)}
        className="flex min-w-0 flex-1 items-center gap-2.5 rounded-md py-2 pl-2.5 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <ProviderLogo provider={model.provider} className="size-[18px]" />
        <span className="truncate text-sm font-medium">{model.name}</span>
        {selected && (
          <CheckIcon
            className="size-3.5 shrink-0 text-muted-foreground"
            strokeWidth={2}
          />
        )}
      </button>

      <button
        type="button"
        aria-label={
          model.favourite
            ? `Remove ${model.name} from favourites`
            : `Add ${model.name} to favourites`
        }
        aria-pressed={model.favourite}
        onClick={() => favouriteToggled(id)}
        className="flex size-7 shrink-0 items-center justify-center rounded-md text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <StarIcon
          className={cn(
            "size-3.5",
            model.favourite ? "fill-current text-foreground" : "text-faint",
          )}
          strokeWidth={1.75}
        />
      </button>
    </div>
  );
}

// Right column showing reasoning effort levels for the selected model
function ReasoningPane() {
  const model = useSelectedModel();
  const activeLevel = useSelectedReasoningLevel();
  const { reasoningLevelSelected } = useModelsActions();
  if (!model) return null;

  return (
    <div className="flex min-h-0 shrink-0 flex-col border-t border-border sm:w-[196px] sm:border-t-0 sm:border-l">
      <div className="flex h-11 shrink-0 items-center justify-between gap-2 border-b border-border px-3.5 text-xs text-muted-foreground">
        <span>Reasoning</span>
        <span className="truncate">{model.name}</span>
      </div>

      {model.reasoningOptions.length === 0 && (
        <p className="px-3.5 py-4 text-xs text-muted-foreground">
          This model has no levels to choose from.
        </p>
      )}

      <div
        role="radiogroup"
        aria-label={`Reasoning level for ${model.name}`}
        className="scrollbar-none flex min-h-0 flex-col gap-0.5 overflow-y-auto p-1.5"
      >
        {model.reasoningOptions.map(({ level, locked }) => {
          const isSelected = level === activeLevel;
          const isDefault = level === model.defaultReasoningEffort;
          return (
            <button
              key={level}
              type="button"
              role="radio"
              aria-checked={isSelected}
              aria-disabled={locked || undefined}
              title={locked ? "Upgrade your plan to use this level" : undefined}
              onClick={() => reasoningLevelSelected(level)}
              className={cn(
                "flex items-center justify-between gap-2 rounded-md px-2.5 py-2 text-left text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                // Beats the global button cursor rule
                locked ? "cursor-not-allowed! opacity-45" : "hover:bg-muted/60",
                isSelected && "bg-muted font-medium hover:bg-muted",
              )}
            >
              <span>{REASONING_LABELS[level]}</span>
              <span className="flex items-center gap-1.5">
                {isDefault && !isSelected && (
                  <span className="text-xs font-normal text-muted-foreground">
                    Default
                  </span>
                )}
                {isSelected && (
                  <CheckIcon className="size-3.5 shrink-0" strokeWidth={2} />
                )}
                {locked && (
                  <LockIcon
                    aria-label="Locked"
                    className="size-3.5 shrink-0"
                    strokeWidth={1.75}
                  />
                )}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
