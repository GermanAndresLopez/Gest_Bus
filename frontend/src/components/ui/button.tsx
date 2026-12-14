import * as React from "react"
import { Slot } from "@radix-ui/react-slot"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"

/* Jerarquía (HIG › Buttons): una acción principal rellena por vista; el resto va tonal, gris o plano.
   Forma única: cápsula. Los campos (input, select) comparten otro radio fijo, definido en sus componentes. */
const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full text-sm font-semibold touch-manipulation transition-[transform,background-color,color,box-shadow] duration-150 ease-out active:scale-[0.97] active:opacity-85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:pointer-events-none disabled:opacity-40 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        /* Rellena: la acción principal. */
        default: "bg-primary text-primary-foreground hover:bg-primary/90",
        /* Tonal: acción secundaria con el color de marca. */
        secondary: "bg-primary/10 text-primary hover:bg-primary/15",
        /* Gris: acción neutra (antes «con borde»). Sin borde, para no confundirse con un campo. */
        outline: "bg-secondary text-secondary-foreground hover:bg-secondary/70",
        /* Plano: texto con el color de marca, sin fondo. */
        ghost: "text-primary hover:bg-primary/10",
        destructive: "bg-destructive text-destructive-foreground hover:bg-destructive/90",
        warning: "bg-warning text-warning-foreground hover:bg-warning/90",
        link: "rounded-md text-primary underline-offset-4 hover:underline",
      },
      size: {
        default: "h-11 px-5 fine:h-9",
        sm: "h-9 px-4 text-xs fine:h-8",
        lg: "h-12 px-8 text-base fine:h-10 fine:text-sm",
        icon: "h-11 w-11 fine:h-9 fine:w-9",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button"
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        {...props}
      />
    )
  }
)
Button.displayName = "Button"

export { Button, buttonVariants }
