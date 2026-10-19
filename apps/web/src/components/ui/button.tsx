import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "@/lib/utils"
import { Slot } from "radix-ui"

// Postmark button (visual-design.md §7). shadcn's ring-ring/50 focus classes are removed: the base
// :focus-visible ring in globals.css applies (§3). `aria-disabled` = busy (full contrast, progress
// cursor) or unavailable (pass `unavailable`: 60% opacity, not-allowed), never `disabled`.
const buttonVariants = cva(
  "inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-lg border border-transparent font-sans font-semibold whitespace-nowrap transition-colors duration-150 aria-disabled:cursor-progress [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-[18px]",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground hover:bg-primary-hover aria-disabled:bg-primary-hover",
        destructive: "bg-destructive text-destructive-foreground hover:bg-destructive/90",
        outline: "border-[#d6cab4] bg-card text-foreground shadow-xs hover:bg-muted",
        ghost: "text-foreground hover:bg-muted",
        link: "text-primary underline underline-offset-3",
      },
      size: {
        default: "h-10 px-4 text-base",
        sm: "h-8 px-3 text-sm [&_svg:not([class*='size-'])]:size-4",
        lg: "h-11 px-5 text-base",
        icon: "size-10",
      },
      unavailable: {
        true: "opacity-60 aria-disabled:cursor-not-allowed",
        false: "",
      },
    },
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
