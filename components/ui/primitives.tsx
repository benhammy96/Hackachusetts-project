"use client";

import * as React from "react";
import * as RSelect from "@radix-ui/react-select";
import { Check, ChevronDown } from "lucide-react";
import * as RSwitch from "@radix-ui/react-switch";
import * as RSeparator from "@radix-ui/react-separator";
import { cn } from "@/lib/utils";
import { STATUS_LABEL } from "@/lib/format";

/* ---------------------------------------------------------------- Button */

type ButtonVariant = "primary" | "default" | "ghost" | "danger";

export const Button = React.forwardRef<
  HTMLButtonElement,
  React.ButtonHTMLAttributes<HTMLButtonElement> & {
    variant?: ButtonVariant;
    size?: "sm" | "md";
  }
>(function Button(
  { className, variant = "default", size = "md", ...props },
  ref,
) {
  return (
    <button
      ref={ref}
      data-primary={variant === "primary" ? "" : undefined}
      className={cn(
        "atlas-action inline-flex items-center justify-center gap-1.5 rounded-[6px] border font-medium",
        "disabled:cursor-not-allowed disabled:opacity-45",
        size === "sm"
          ? "h-8 px-2 text-xs lg:h-(--ui-control) lg:text-(length:--ui-meta)"
          : "h-9 px-3 text-[13px] lg:h-(--ui-control) lg:px-2.5 lg:text-(length:--ui-text)",
        variant === "primary" &&
          "border-accent bg-accent text-bg hover:bg-[#84e9d8]",
        variant === "default" &&
          "border-line bg-raised text-fg hover:border-subtle hover:bg-[#1d2a36]",
        variant === "ghost" &&
          "border-transparent bg-transparent text-muted hover:bg-raised hover:text-fg",
        variant === "danger" &&
          "border-bad/50 bg-bad/10 text-bad hover:bg-bad/20",
        className,
      )}
      {...props}
    />
  );
});

/* ------------------------------------------------------- SegmentedControl */

export interface SegmentOption<T extends string | number> {
  value: T;
  label: string;
  hint?: string;
}

export function SegmentedControl<T extends string | number>({
  value,
  onChange,
  options,
  label,
  className,
}: {
  value: T;
  onChange: (v: T) => void;
  options: SegmentOption<T>[];
  label: string;
  className?: string;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={cn(
        "inline-flex h-9 items-center rounded-lg border border-line bg-bg/60 p-[3px]",
        className,
      )}
    >
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={String(o.value)}
            role="radio"
            tabIndex={active ? 0 : -1}
            onKeyDown={(e) => {
              const step = {
                ArrowLeft: -1,
                ArrowUp: -1,
                ArrowRight: 1,
                ArrowDown: 1,
              }[e.key];
              if (!step) return;
              e.preventDefault();
              const next =
                (options.indexOf(o) + step + options.length) % options.length;
              onChange(options[next].value);
              (
                e.currentTarget.parentElement?.children[
                  next
                ] as HTMLButtonElement
              )?.focus();
            }}
            aria-checked={active}
            title={o.hint}
            onClick={() => onChange(o.value)}
            className={cn(
              "atlas-action h-full whitespace-nowrap rounded-[5px] px-2.5 text-[13px] lg:px-2 lg:text-(length:--ui-text) font-medium",
              active
                ? "bg-accent-muted text-accent"
                : "text-muted hover:bg-raised hover:text-fg",
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

/* ---------------------------------------------------------------- Select */

export function Select<T extends string>({
  value,
  onChange,
  options,
  label,
  icon,
  className,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: string; hint?: string }[];
  label: string;
  icon: React.ReactNode;
  className?: string;
}) {
  return (
    <RSelect.Root value={value} onValueChange={onChange}>
      <RSelect.Trigger
        aria-label={label}
        className={cn(
          "atlas-action flex h-11 w-full items-center gap-2 rounded-lg border border-line bg-raised px-3 text-base text-fg lg:h-(--ui-control) lg:w-[126px] lg:gap-1.5 lg:px-2 lg:text-(length:--ui-text)",
          "hover:border-subtle data-[state=open]:border-accent",
          className,
        )}
      >
        {icon}
        <span key={value} className="atlas-select-value">
          <RSelect.Value />
        </span>
        <RSelect.Icon asChild>
          <ChevronDown
            size={14}
            className="atlas-select-arrow ml-auto text-subtle"
            aria-hidden
          />
        </RSelect.Icon>
      </RSelect.Trigger>
      <RSelect.Portal>
        <RSelect.Content
          position="popper"
          sideOffset={6}
          collisionPadding={12}
          aria-label={label}
          onKeyDown={(event) => event.stopPropagation()}
          className="atlas-popup z-[60] w-[var(--radix-select-trigger-width)] max-h-[var(--radix-select-content-available-height)] overflow-hidden rounded-lg border border-line bg-panel shadow-lg"
        >
          <RSelect.Viewport className="p-1">
            {options.map((option) => (
              <RSelect.Item
                key={option.value}
                value={option.value}
                title={option.hint}
                className="atlas-select-option flex h-11 cursor-pointer items-center justify-between rounded-md px-2.5 text-base font-medium text-muted outline-none data-[highlighted]:bg-raised data-[highlighted]:text-fg data-[state=checked]:bg-accent-muted data-[state=checked]:text-accent lg:h-(--ui-control) lg:px-2 lg:text-(length:--ui-text)"
              >
                <RSelect.ItemText>{option.label}</RSelect.ItemText>
                <RSelect.ItemIndicator className="atlas-select-indicator">
                  <Check size={15} aria-hidden />
                </RSelect.ItemIndicator>
              </RSelect.Item>
            ))}
          </RSelect.Viewport>
        </RSelect.Content>
      </RSelect.Portal>
    </RSelect.Root>
  );
}

/* ------------------------------------------------------------- StatusTag */

export type Status =
  "verified" | "modeled" | "proxy" | "unavailable" | "assumption";

/** Small textual status marker. Deliberately not a colourful badge. */
export function StatusTag({
  status,
  className,
}: {
  status: Status;
  className?: string;
}) {
  const tone =
    status === "verified"
      ? "text-ok/90"
      : status === "unavailable"
        ? "text-unknown"
        : status === "proxy"
          ? "text-warn/90"
          : "text-muted";
  return (
    <span
      className={cn("eyebrow shrink-0", tone, className)}
      title={describeStatus(status)}
    >
      {STATUS_LABEL[status] ?? status}
    </span>
  );
}

export function describeStatus(status: Status): string {
  switch (status) {
    case "verified":
      return "Measured directly from the publisher's dataset.";
    case "modeled":
      return "Derived from publisher data using a documented assumption.";
    case "proxy":
      return "A stand-in variable. It is not the same thing as the label implies.";
    case "assumption":
      return "A scenario input you can change. Not a measurement.";
    case "unavailable":
      return "No data loaded. The factor is dropped from the score rather than guessed.";
  }
}

/* -------------------------------------------------------------------- Bar */

export function Bar({
  value,
  max = 1,
  color,
  className,
}: {
  value: number | null;
  max?: number;
  color?: string;
  className?: string;
}) {
  const pct = value === null ? 0 : Math.max(0, Math.min(1, value / max)) * 100;
  return (
    <div
      className={cn(
        "score-track h-1 w-full rounded-full bg-[#21313f]",
        className,
      )}
      role="presentation"
      data-missing={value === null}
      data-zero={value === 0}
    >
      {value !== null && (
        <div
          className="atlas-bar h-full rounded-full"
          style={{
            transform: `scaleX(${pct / 100})`,
            background: color ?? "var(--color-accent)",
          }}
        />
      )}
    </div>
  );
}

/* -------------------------------------------------------------- Separator */

export function Separator({ className }: { className?: string }) {
  return (
    <RSeparator.Root
      className={cn("h-px w-full shrink-0 bg-line", className)}
      decorative
    />
  );
}

/* ----------------------------------------------------------------- Switch */

export function Toggle({
  checked,
  onChange,
  label,
  swatch,
  disabled,
  detail,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  swatch?: string;
  disabled?: boolean;
  detail?: string;
}) {
  return (
    <label
      className={cn(
        "flex min-h-[32px] cursor-pointer items-center gap-2 rounded-[6px] px-1.5 py-1",
        disabled ? "cursor-not-allowed opacity-50" : "hover:bg-raised",
      )}
    >
      <RSwitch.Root
        checked={checked}
        onCheckedChange={onChange}
        disabled={disabled}
        className={cn(
          "relative h-[14px] w-[26px] shrink-0 rounded-full border transition-colors duration-100",
          checked
            ? "border-accent/70 bg-accent/35"
            : "border-line bg-[#1b2631]",
        )}
      >
        <RSwitch.Thumb
          className={cn(
            "block h-[10px] w-[10px] translate-x-[2px] rounded-full transition-transform duration-180 ease-out",
            checked ? "translate-x-[13px] bg-accent" : "bg-subtle",
          )}
        />
      </RSwitch.Root>
      {swatch && (
        <span
          aria-hidden
          className="h-2.5 w-2.5 shrink-0 rounded-[2px] border border-white/15"
          style={{ background: swatch }}
        />
      )}
      <span className="min-w-0 flex-1 truncate text-[12px] text-fg">
        {label}
      </span>
      {detail && <span className="eyebrow shrink-0">{detail}</span>}
    </label>
  );
}

/* -------------------------------------------------------------------- Kbd */

/** A keyboard key, for shortcut hints. `mod` renders as ⌘ on Apple, Ctrl elsewhere. */
export function Kbd({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  const mod = useModKey();
  return (
    <kbd
      className={cn(
        "num inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-[6px] border border-line bg-raised px-1",
        "text-[10px] font-medium leading-none text-muted lg:h-4 lg:min-w-4",
        className,
      )}
    >
      {children === "mod" ? mod : children}
    </kbd>
  );
}

export function KeyCombo({
  keys,
  className,
}: {
  keys: string[];
  className?: string;
}) {
  return (
    <span className={cn("inline-flex items-center gap-0.5", className)}>
      {keys.map((k) => (
        <Kbd key={k}>{k}</Kbd>
      ))}
    </span>
  );
}

/** "⌘" on Apple platforms, "Ctrl" elsewhere. Resolved after mount to keep SSR stable. */
export function useModKey(): string {
  const [mod, setMod] = React.useState("⌘");
  React.useEffect(() => {
    if (!/Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent))
      setMod("Ctrl");
  }, []);
  return mod;
}

/* ------------------------------------------------------------------- Flag */

/** Compact textual state indicator for dense tables. Never colour alone. */
export function Flag({
  tone = "neutral",
  title,
  children,
}: {
  tone?: "neutral" | "warn" | "bad" | "ok";
  title?: string;
  children: React.ReactNode;
}) {
  return (
    <span
      title={title}
      className={cn(
        "num inline-flex h-4 shrink-0 items-center rounded-[6px] border px-1 text-[10px] font-medium leading-none",
        tone === "warn" && "border-warn/40 text-warn",
        tone === "bad" && "border-bad/40 text-bad",
        tone === "ok" && "border-ok/40 text-ok",
        tone === "neutral" && "border-line text-subtle",
      )}
    >
      {children}
    </span>
  );
}

/* --------------------------------------------------------------- Skeleton */

/** Reserves space rather than changing layout (UI_DESIGN.md section 3). */
export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      className={cn("rounded-[4px] bg-[#1b2631]", className)}
    />
  );
}

/* ------------------------------------------------------------ EmptyState */

export function EmptyState({
  title,
  children,
}: {
  title: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="px-4 py-6">
      <p className="text-[13px] font-semibold text-fg">{title}</p>
      {children && (
        <div className="mt-2 space-y-2 text-[12px] text-muted">{children}</div>
      )}
    </div>
  );
}
