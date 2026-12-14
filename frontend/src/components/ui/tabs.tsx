"use client"

import * as React from "react"
import * as TabsPrimitive from "@radix-ui/react-tabs"

import { cn } from "@/lib/utils"
import { useIndicador } from "@/lib/useIndicador"

const Tabs = TabsPrimitive.Root

const TabsList = React.forwardRef<
  React.ElementRef<typeof TabsPrimitive.List>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.List>
>(({ className, children, ...props }, ref) => {
  const interno = React.useRef<HTMLDivElement>(null)
  React.useImperativeHandle(ref, () => interno.current as HTMLDivElement)
  const { pos, animar } = useIndicador(interno, '[data-state="active"]')
  return (
    <TabsPrimitive.List
      ref={interno}
      className={cn(
        "relative inline-flex h-10 items-center justify-center gap-0.5 rounded-full bg-secondary p-1 text-muted-foreground",
        className
      )}
      {...props}
    >
      {pos && <span aria-hidden className={cn('pointer-events-none absolute inset-y-1 rounded-full bg-[hsl(var(--segmento-activo))] shadow-s1', animar && 'transition-[left,width] duration-300 ease-[var(--ease-sheet)]')} style={{ left: pos.left, width: pos.width }} />}
      {children}
    </TabsPrimitive.List>
  )
})
TabsList.displayName = TabsPrimitive.List.displayName

const TabsTrigger = React.forwardRef<
  React.ElementRef<typeof TabsPrimitive.Trigger>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.Trigger>
>(({ className, ...props }, ref) => (
  <TabsPrimitive.Trigger
    ref={ref}
    className={cn(
      "inline-flex items-center justify-center whitespace-nowrap h-8 rounded-full px-4 text-sm font-semibold ring-offset-background transition-[background-color,color,box-shadow] duration-150 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 disabled:pointer-events-none disabled:opacity-40 relative z-10 data-[state=active]:text-foreground",
      className
    )}
    {...props}
  />
))
TabsTrigger.displayName = TabsPrimitive.Trigger.displayName

const TabsContent = React.forwardRef<
  React.ElementRef<typeof TabsPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.Content>
>(({ className, ...props }, ref) => (
  <TabsPrimitive.Content
    ref={ref}
    className={cn(
      "mt-2 ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
      className
    )}
    {...props}
  />
))
TabsContent.displayName = TabsPrimitive.Content.displayName

export { Tabs, TabsList, TabsTrigger, TabsContent }
