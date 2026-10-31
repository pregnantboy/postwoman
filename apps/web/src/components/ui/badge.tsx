import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "@/lib/utils"

// Status chip (DESIGN.md Stamp (status)): pill, 0.875rem/600, a word and, where it warns, an icon (1.4.1);
// the border survives forced colours.
const badgeVariants = cva(
  "inline-flex shrink-0 items-center gap-1 rounded-full border px-3 py-0.5 text-sm font-semibold whitespace-nowrap [&>svg]:size-3.5 [&>svg]:shrink-0",
  {
    variants: {
      variant: {
        neutral: "border-border bg-muted text-foreground",
        scheduled: "border-primary bg-card text-primary",
        progress: "border-accent bg-accent text-primary",
        success: "border-success-border bg-success-muted text-success",
        warning: "border-warning-border bg-warning-muted text-warning",
        danger: "border-danger-border bg-danger-muted text-danger",
      },
    },
    defaultVariants: { variant: "neutral" },
  }
)

function Badge({ className, variant, ...props }: React.ComponentProps<"span"> & VariantProps<typeof badgeVariants>) {
  return <span data-slot="badge" className={cn(badgeVariants({ variant }), className)} {...props} />
}

export { Badge, badgeVariants }
