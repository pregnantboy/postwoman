import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "@/lib/utils"

// Inline alert (§7): 8 px radius, 4 px left bar in the strong colour, tinted fill, 20 px icon. Never auto-hides.
// Focus is only ever moved here by script (tabIndex -1), which may not match :focus-visible, so `focus:` (2.4.7).
const alertVariants = cva(
  "grid grid-cols-[20px_1fr] items-start gap-3 rounded-lg border border-l-4 px-4 py-3.5 text-base text-foreground [&>svg]:mt-0.5 [&>svg]:size-5 focus:outline-2 focus:outline-offset-2 focus:outline-ring",
  {
    variants: {
      variant: {
        info: "border-[#c9d3ea] border-l-primary bg-accent [&>svg]:text-primary",
        success: "border-success-border border-l-success bg-success-muted [&>svg]:text-success",
        warning: "border-warning-border border-l-warning bg-warning-muted [&>svg]:text-warning",
        danger: "border-danger-border border-l-danger bg-danger-muted [&>svg]:text-danger",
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

export { Alert, AlertTitle, AlertDescription }
