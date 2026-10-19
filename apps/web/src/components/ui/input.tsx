import * as React from "react"
import { cn } from "@/lib/utils"

// Postmark input (§7): 40 px, card fill, 1 px input line (3:1), 8 px radius; invalid = 2 px danger border.
function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        "h-10 w-full min-w-0 rounded-lg border border-input bg-card px-3 text-base text-foreground placeholder:text-muted-foreground read-only:bg-muted aria-invalid:border-2 aria-invalid:border-danger",
        className
      )}
      {...props}
    />
  )
}

export { Input }
