import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "@/lib/utils"
import { Slot } from "radix-ui"

// Envelope buttons (DESIGN.md Buttons): pills. `default` is the one navy primary per screen; `outline` is the
// secondary on card with a rule-strong edge (3:1); `ghost` is the quiet text button. Sizes: lg 48 px (Send),
// default 40 px (row actions), sm 32 px with a 44 px hit area. `aria-disabled` = busy (progress cursor) or
// unavailable (pass `unavailable`: paper deep, muted text, still readable at 5.54:1), never `disabled`, so it
// stays focusable and keeps its ring (globals.css). `default` rises off its cut edge on hover (`.btn-cut`, globals.css);
// the others change colour only (D-115 (5)). 1 px down when pressed.
const buttonVariants = cva(
  "relative inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-full border border-transparent font-sans font-semibold whitespace-nowrap no-underline transition-colors duration-(--dur-micro) ease-(--ease-paper) active:translate-y-px aria-disabled:cursor-progress aria-disabled:active:translate-y-0 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default: "btn-cut bg-primary text-primary-foreground aria-disabled:bg-primary-hover",
        destructive: "bg-destructive text-destructive-foreground hover:bg-destructive/90",
        outline: "border-input bg-card text-foreground hover:border-ink-soft hover:bg-muted",
        ghost: "text-muted-foreground hover:text-foreground hover:bg-muted",
        // border-0: no transparent border for forced colours to draw as a box round a link (D-138 (2)).
        link: "rounded-none border-0 text-primary underline underline-offset-[0.2em] hover:text-primary-hover hover:decoration-2",
      },
      size: {
        default: "h-10 px-4 text-sm",
        sm: "h-8 px-3 text-sm after:absolute after:-inset-1.5 after:content-['']",
        lg: "h-12 px-6 text-base",
        icon: "size-10",
      },
      unavailable: {
        true: "aria-disabled:cursor-not-allowed",
        false: "",
      },
    },
    compoundVariants: [
      { variant: "link", className: "h-auto px-0" },
      {
        unavailable: true,
        // Forced colours drop the fill, so unavailable says so in GrayText (D-138 (2)).
        className: "border-border bg-muted text-muted-foreground shadow-none hover:border-border hover:bg-muted hover:text-muted-foreground aria-disabled:bg-muted forced-colors:border-[GrayText] forced-colors:text-[GrayText]",
      },
    ],
    defaultVariants: {
      variant: "default",
      size: "default",
      unavailable: false,
    },
  }
)

function Button({
  className,
  variant = "default",
  size = "default",
  unavailable = false,
  asChild = false,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean
  }) {
  const Comp = asChild ? Slot.Root : "button"

  return (
    <Comp
      data-slot="button"
      data-variant={variant}
      data-size={size}
      className={cn(buttonVariants({ variant, size, unavailable, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }
