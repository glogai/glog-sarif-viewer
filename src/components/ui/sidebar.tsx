import * as React from "react"
import { Slot } from "@radix-ui/react-slot"
import { cva, type VariantProps } from "class-variance-authority"
import { PanelLeft } from "lucide-react"

import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"

// Sidebar context
const SidebarContext = React.createContext<{
  collapsed: boolean
  setCollapsed: (collapsed: boolean) => void
}>({
  collapsed: false,
  setCollapsed: () => null,
})

const useSidebar = () => {
  const context = React.useContext(SidebarContext)
  if (!context) {
    throw new Error("useSidebar must be used within a SidebarProvider")
  }
  return context
}

// SidebarProvider
interface SidebarProviderProps {
  children: React.ReactNode
  defaultCollapsed?: boolean
  collapsedWidth?: number
}

const SidebarProvider = ({ 
  children, 
  defaultCollapsed = false,
  collapsedWidth = 0 
}: SidebarProviderProps) => {
  const [collapsed, setCollapsed] = React.useState(defaultCollapsed)

  return (
    <SidebarContext.Provider value={{ collapsed, setCollapsed }}>
      {children}
    </SidebarContext.Provider>
  )
}

// Sidebar
const sidebarVariants = cva(
  "relative flex h-full w-full flex-col bg-background border-r transition-all duration-300 ease-in-out",
  {
    variants: {
      variant: {
        default: "bg-background",
        outline: "bg-background border",
      },
      side: {
        left: "",
        right: "border-l border-r-0",
      },
    },
    defaultVariants: {
      variant: "default",
      side: "left",
    },
  }
)

interface SidebarProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof sidebarVariants> {
  collapsible?: boolean
}

const Sidebar = React.forwardRef<HTMLDivElement, SidebarProps>(
  ({ className, variant, side, collapsible = true, ...props }, ref) => {
    const { collapsed } = useSidebar()

    return (
      <div
        ref={ref}
        className={cn(
          sidebarVariants({ variant, side }),
          collapsed && collapsible ? "w-0 overflow-hidden" : "",
          className
        )}
        {...props}
      />
    )
  }
)
Sidebar.displayName = "Sidebar"

// SidebarTrigger
interface SidebarTriggerProps
  extends React.ComponentProps<typeof Button> {
  asChild?: boolean
}

const SidebarTrigger = React.forwardRef<
  React.ElementRef<typeof Button>,
  SidebarTriggerProps
>(({ className, asChild = false, ...props }, ref) => {
  const { collapsed, setCollapsed } = useSidebar()

  const Comp = asChild ? Slot : Button

  return (
    <Comp
      ref={ref}
      variant="ghost"
      size="icon"
      className={cn("h-8 w-8", className)}
      onClick={() => setCollapsed(!collapsed)}
      {...props}
    >
      <PanelLeft className="h-4 w-4" />
      <span className="sr-only">Toggle Sidebar</span>
    </Comp>
  )
})
SidebarTrigger.displayName = "SidebarTrigger"

// SidebarHeader
const SidebarHeader = React.forwardRef<
  HTMLDivElement,
  React.HTMLAttributes<HTMLDivElement>
>(({ className, ...props }, ref) => (
  <div
    ref={ref}
    className={cn("flex items-center px-4 py-2", className)}
    {...props}
  />
))
SidebarHeader.displayName = "SidebarHeader"

// SidebarContent
const SidebarContent = React.forwardRef<
  HTMLDivElement,
  React.HTMLAttributes<HTMLDivElement>
>(({ className, ...props }, ref) => (
  <div
    ref={ref}
    className={cn("flex-1", className)}
    {...props}
  />
))
SidebarContent.displayName = "SidebarContent"

// SidebarFooter
const SidebarFooter = React.forwardRef<
  HTMLDivElement,
  React.HTMLAttributes<HTMLDivElement>
>(({ className, ...props }, ref) => (
  <div
    ref={ref}
    className={cn("mt-auto px-4 py-2", className)}
    {...props}
  />
))
SidebarFooter.displayName = "SidebarFooter"

export {
  Sidebar,
  SidebarProvider,
  SidebarTrigger,
  SidebarHeader,
  SidebarContent,
  SidebarFooter,
  useSidebar,
}