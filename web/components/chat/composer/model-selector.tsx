"use client";

import Link from "next/link";
import {
  CheckIcon,
  ChevronDownIcon,
  EyeIcon,
  GlobeIcon,
  InfoIcon,
  LayoutGridIcon,
  LightbulbIcon,
  ListFilterIcon,
  LockIcon,
  SearchIcon,
  SparklesIcon,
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
import { api } from "@/lib/api-client";
import { cn } from "@/lib/utils";
import type { Capability, PickerFilter } from "@/types/model";
import {
  useIsModelSelected,
  useIsPickerFilterActive,
  useIsPickerOpen,
  useModel,
  useModels,
  useModelsActions,
  usePickerFilter,
  usePickerFilterLabel,
  usePickerHeading,
  usePickerQuery,
  useProviders,
  useSelectedModel,
  useVisibleModels,
} from "@/zustand/stores/models-store";
import { useUser } from "@/zustand/stores/user-store";

const capabilityMeta: Record<
  Capability,
  { label: string; Icon: typeof EyeIcon }
> = {
  images: { label: "Images", Icon: EyeIcon },
  reasoning: { label: "Reasoning", Icon: LightbulbIcon },
  web: { label: "Web", Icon: GlobeIcon },
};

export function ModelSelector() {
  const isMobile = useIsMobile();
  const selected = useSelectedModel();
  const open = useIsPickerOpen();
  const { pickerOpened, pickerClosed } = useModelsActions();
  const onOpenChange = (next: boolean) =>
    next ? pickerOpened() : pickerClosed();

  const trigger = (
    <Button
      variant="ghost"
      className="h-8 min-w-0 shrink gap-1.5 rounded-full px-2 text-[13px] text-muted-foreground sm:px-3"
      aria-label={`Model: ${selected.name}`}
    >
      <span className="truncate">{selected.name}</span>
      <ChevronDownIcon className="size-3.5 shrink-0" strokeWidth={1.75} />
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
            Pick the AI model StudyBot uses for this chat.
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

function ModelPicker() {
  const isMobile = useIsMobile();
  const query = usePickerQuery();
  const filter = usePickerFilter();
  const heading = usePickerHeading();
  const allModels = useModels();
  const list = useVisibleModels();
  const providers = useProviders();
  const user = useUser();
  const { pickerSearched, pickerFilterChosen, pickerClosed } =
    useModelsActions();
  const [attachRailScroll, railScrollbar] = useScrollbar<HTMLElement>();
  const [attachListScroll, listScrollbar] = useScrollbar<HTMLDivElement>();
  const hasLockedModels = allModels.some((m) => m.locked);

  return (
    <div
      className={cn(
        "flex min-h-0 flex-col text-foreground",
        isMobile
          ? "max-h-[calc(85vh-24px)]"
          : "max-h-[min(640px,70vh,var(--radix-popover-content-available-height))]",
      )}
    >
      {user.planTier !== "max" && hasLockedModels && (
        <div className="flex items-center gap-3 border-b border-border bg-background px-4 py-3.5">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-primary text-primary-foreground">
            <SparklesIcon className="size-4" strokeWidth={1.75} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium">Unlock every model with Max</p>
            <p className="mt-0.5 text-[12.5px] text-muted-foreground">
              £11.99 / month · 3× the credits of Pro
            </p>
          </div>
          <Button asChild className="h-8 rounded-full px-3 text-[13px]">
            <Link href="/pricing" onClick={pickerClosed}>
              Upgrade
            </Link>
          </Button>
        </div>
      )}

      <div className="flex items-center gap-2 border-b border-border py-2.5 pr-3 pl-4 text-muted-foreground">
        <SearchIcon className="size-4 shrink-0" strokeWidth={1.75} />
        <input
          value={query}
          onChange={(event) => pickerSearched(event.target.value)}
          placeholder="Search models…"
          aria-label="Search models"
          className="min-w-0 flex-1 bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground"
        />
        <Button
          variant="ghost"
          size="icon"
          onClick={() =>
            pickerFilterChosen(filter === "all" ? "favourites" : "all")
          }
          className={cn(
            "text-muted-foreground",
            filter === "all" && "bg-muted text-foreground",
          )}
          aria-label={
            filter === "all" ? "Show favourite models" : "Show all models"
          }
          title={filter === "all" ? "Show favourites" : "Show all models"}
        >
          <ListFilterIcon strokeWidth={1.75} />
        </Button>
      </div>

      <div className="relative flex min-h-0 flex-1">
        <nav
          ref={attachRailScroll}
          aria-label="Providers"
          className="scrollbar-none flex w-14 shrink-0 flex-col items-center gap-1 overflow-y-auto border-r border-border py-2"
        >
          <RailItem filter="favourites">
            <StarIcon className="size-[18px] fill-current" strokeWidth={1.75} />
          </RailItem>
          <RailItem filter="all">
            <LayoutGridIcon className="size-[18px]" strokeWidth={1.75} />
          </RailItem>
          <span className="my-1 h-px w-6 bg-border" />
          {providers.map((p) => (
            <RailItem key={p.id} filter={p.id}>
              <ProviderLogo
                provider={p.id}
                className="size-[18px] opacity-75"
              />
            </RailItem>
          ))}
        </nav>
        {railScrollbar}

        <div
          ref={attachListScroll}
          role="listbox"
          aria-label="Models"
          className="scrollbar-none flex min-w-0 flex-1 flex-col gap-0.5 overflow-y-auto p-1.5"
        >
          <p className="px-3 pt-2 pb-1 text-xs font-medium text-muted-foreground">
            {heading}
          </p>
          {list.map((model) => (
            <ModelRow key={model.id} id={model.id} />
          ))}
          {list.length === 0 && (
            <p className="px-3 py-6 text-center text-xs text-muted-foreground">
              No models found.
            </p>
          )}
        </div>
        {listScrollbar}
      </div>

      <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 border-t border-border px-4 py-2.5 text-xs text-muted-foreground">
        {Object.values(capabilityMeta).map(({ label, Icon }) => (
          <span key={label} className="flex items-center gap-1.5">
            <Icon className="size-[13px]" strokeWidth={1.75} />
            {label}
          </span>
        ))}
        <span className="ml-auto font-mono text-[11.5px]">
          £ fewer credits · £££ more
        </span>
      </div>
    </div>
  );
}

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
        "flex size-9 shrink-0 items-center justify-center rounded-md text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50",
        active && "bg-muted text-foreground",
      )}
    >
      {children}
    </button>
  );
}

function ModelRow({ id }: { id: string }) {
  const model = useModel(id);
  const selected = useIsModelSelected(id);
  const { modelSelected, modelFavouriteToggled } = useModelsActions();
  if (!model) return null;

  const toggleFav = async (e: React.MouseEvent) => {
    e.stopPropagation();
    const next = !model.favourite;
    modelFavouriteToggled(id, next);
    await api.post(`/models/${encodeURIComponent(id)}/favourite`).catch(() => {
      modelFavouriteToggled(id, !next);
    });
  };

  const clampedCost = Math.max(1, Math.min(3, model.cost));

  return (
    <div
      role="option"
      aria-selected={selected}
      tabIndex={0}
      onClick={() => {
        if (!model.locked) modelSelected(id);
      }}
      onKeyDown={(e) => {
        if ((e.key === "Enter" || e.key === " ") && !model.locked) {
          e.preventDefault();
          modelSelected(id);
        }
      }}
      className={cn(
        "flex w-full cursor-pointer gap-3 rounded-md px-3 py-2.5 text-left outline-none hover:bg-muted/60 focus-visible:ring-3 focus-visible:ring-ring/50",
        selected && "bg-muted hover:bg-muted",
        model.locked && "cursor-not-allowed",
      )}
    >
      <ProviderLogo
        provider={model.provider}
        className={cn("mt-px", model.locked && "opacity-45")}
      />
      <span className={cn("min-w-0 flex-1", model.locked && "opacity-45")}>
        <span className="flex items-center gap-2 text-sm font-medium">
          <span className="truncate">{model.name}</span>
          <span
            aria-label={`Cost ${clampedCost} of 3`}
            className="font-mono text-[11.5px] font-medium tracking-[0.02em] text-muted-foreground"
          >
            {"£".repeat(clampedCost)}
            <span className="text-input">{"£".repeat(3 - clampedCost)}</span>
          </span>
          <button
            type="button"
            onClick={toggleFav}
            aria-label={model.favourite ? "Remove favourite" : "Add favourite"}
            className="rounded-sm p-0.5 hover:bg-muted"
          >
            <StarIcon
              className={cn(
                "size-3.5 shrink-0",
                model.favourite ? "fill-current text-foreground" : "text-faint",
              )}
              strokeWidth={1.75}
            />
          </button>
        </span>
        <span className="mt-[3px] block truncate text-[12.5px] text-muted-foreground">
          {model.description}
        </span>
      </span>
      <span className="flex shrink-0 flex-col items-end gap-1.5">
        {model.locked ? (
          <span className="inline-flex h-5 items-center gap-1 rounded-full bg-primary px-[7px] text-[11px] font-medium text-primary-foreground">
            <LockIcon className="size-[11px]" strokeWidth={1.75} />
            Max
          </span>
        ) : (
          <span className="flex gap-0.5 rounded-full border border-border bg-card p-0.5">
            {model.capabilities.map((cap) => {
              const { label, Icon } = capabilityMeta[cap];
              return (
                <span
                  key={cap}
                  title={label}
                  className="flex h-5 w-[22px] items-center justify-center text-muted-foreground"
                >
                  <Icon className="size-[13px]" strokeWidth={1.75} />
                  <span className="sr-only">{label}</span>
                </span>
              );
            })}
          </span>
        )}
        {selected ? (
          <CheckIcon className="mr-1.5 size-4" strokeWidth={1.75} />
        ) : (
          <InfoIcon
            className="mr-[7px] size-3.5 text-faint"
            strokeWidth={1.75}
          />
        )}
      </span>
    </div>
  );
}
