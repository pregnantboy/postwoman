import * as React from "react"
import { cn } from "@/lib/utils"

// Input (DESIGN.md Inputs): 40 px, card fill, 1 px rule strong (3.89:1), 4 px radius. Invalid: the danger
// border, same width, so nothing shifts; unavailable or read-only: paper deep (GrayText in forced colours, D-140 (2)).
function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        "h-10 w-full min-w-0 rounded-sm border border-input bg-card px-3 text-base text-foreground placeholder:text-muted-foreground read-only:bg-muted aria-disabled:bg-muted aria-disabled:forced-colors:border-[GrayText] aria-disabled:forced-colors:text-[GrayText] aria-invalid:border-danger focus-visible:outline-offset-1",
        className
      )}
      {...props}
    />
  )
}

export { Input }
