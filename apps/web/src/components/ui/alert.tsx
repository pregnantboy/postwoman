import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "@/lib/utils"

// Note (DESIGN.md Notes and errors): 6 px radius, 1 px edge, tinted fill, 16 px icon. Never auto-hides.
// Focus is only ever moved here by script (tabIndex -1), which may not match :focus-visible, so `focus:` (2.4.7).
const alertVariants = cva(
  "grid grid-cols-[16px_minmax(0,1fr)] items-start gap-x-3 gap-y-1 rounded-lg border px-4 py-3 text-base text-foreground [&>svg]:mt-1 [&>svg]:size-4 focus:outline-2 focus:outline-offset-2 focus:outline-ring",
  {
    variants: {
      variant: {
        info: "border-primary bg-accent [&>svg]:text-primary",
        success: "border-success-border bg-success-muted [&>svg]:text-success",
        warning: "border-warning-border bg-warning-muted [&>svg]:text-warning",
        danger: "border-danger-border bg-danger-muted [&>svg]:text-danger",
      },
    },
    defaultVariants: { variant: "info" },
  }
)

function Alert({ className, variant, ...props }: React.ComponentProps<"div"> & VariantProps<typeof alertVariants>) {
  return <div data-slot="alert" className={cn(alertVariants({ variant }), className)} {...props} />
}

function AlertTitle({ className, ...props }: React.ComponentProps<"p">) {
  return <p data-slot="alert-title" className={cn("col-start-2 m-0 font-semibold", className)} {...props} />
}

function AlertDescription({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="alert-description" className={cn("col-start-2 [&_p]:m-0", className)} {...props} />
}

export { Alert, AlertTitle, AlertDescription, alertVariants }
