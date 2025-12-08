"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  LayoutDashboard,
  Users,
  Upload,
  AlertTriangle,
  FileText,
  TrendingUp,
  Database,
  Menu,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";

const navigation = [
  { name: "Dashboard", href: "/", icon: LayoutDashboard },
  { name: "Clients", href: "/clients", icon: Users },
  { name: "Upload CSV", href: "/upload", icon: Upload },
  { name: "Danger List", href: "/danger-list", icon: AlertTriangle },
  { name: "Opportunities", href: "/opportunities", icon: TrendingUp },
  { name: "Plans", href: "/plans", icon: FileText },
];

const adminNavigation = [
  { name: "Admin", href: "/admin", icon: Database },
];

// Shared navigation content for mobile
function MobileNavigationContent({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();

  return (
    <>
      <nav className="flex-1 space-y-1 px-3 py-4">
        {navigation.map((item) => {
          const isActive = pathname === item.href;
          return (
            <Link
              key={item.name}
              href={item.href}
              onClick={onNavigate}
              className={cn(
                "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
                isActive
                  ? "bg-slate-800 text-white"
                  : "text-slate-400 hover:bg-slate-800 hover:text-white"
              )}
            >
              <item.icon className="h-5 w-5 flex-shrink-0" />
              <span className="truncate">{item.name}</span>
            </Link>
          );
        })}
      </nav>
      <div className="border-t border-slate-800 px-3 py-4">
        <p className="text-xs text-slate-500 uppercase tracking-wider mb-2 px-3">
          Admin
        </p>
        {adminNavigation.map((item) => {
          const isActive = pathname === item.href;
          return (
            <Link
              key={item.name}
              href={item.href}
              onClick={onNavigate}
              className={cn(
                "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
                isActive
                  ? "bg-slate-800 text-white"
                  : "text-slate-400 hover:bg-slate-800 hover:text-white"
              )}
            >
              <item.icon className="h-5 w-5 flex-shrink-0" />
              <span className="truncate">{item.name}</span>
            </Link>
          );
        })}
      </div>
      <div className="border-t border-slate-800 p-4">
        <p className="text-xs text-slate-500">
          2025-2026 Renewal Season
        </p>
      </div>
    </>
  );
}

// Navigation item component that handles collapsed state
function NavItem({
  item,
  isActive,
  collapsed,
}: {
  item: { name: string; href: string; icon: React.ElementType };
  isActive: boolean;
  collapsed: boolean;
}) {
  const linkContent = (
    <Link
      href={item.href}
      className={cn(
        "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
        collapsed && "justify-center px-2",
        isActive
          ? "bg-slate-800 text-white"
          : "text-slate-400 hover:bg-slate-800 hover:text-white"
      )}
    >
      <item.icon className="h-5 w-5 flex-shrink-0" />
      {!collapsed && <span className="truncate">{item.name}</span>}
    </Link>
  );

  if (collapsed) {
    return (
      <Tooltip>
        <TooltipTrigger asChild>{linkContent}</TooltipTrigger>
        <TooltipContent side="right" className="bg-slate-800 text-white border-slate-700">
          {item.name}
        </TooltipContent>
      </Tooltip>
    );
  }

  return linkContent;
}

// Desktop Sidebar (hidden on mobile) - with collapse support
export function Sidebar() {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);

  return (
    <TooltipProvider delayDuration={0}>
      <div
        className={cn(
          "hidden lg:flex h-full flex-col bg-slate-900 transition-all duration-300 ease-in-out",
          collapsed ? "w-16" : "w-64"
        )}
      >
        {/* Header */}
        <div className={cn(
          "flex h-16 items-center transition-all duration-300",
          collapsed ? "justify-center px-2" : "px-6"
        )}>
          <Link href="/" className="flex items-center gap-2 overflow-hidden">
            <AlertTriangle className="h-8 w-8 text-red-500 flex-shrink-0" />
            <span
              className={cn(
                "text-xl font-bold text-white whitespace-nowrap transition-all duration-300",
                collapsed ? "opacity-0 w-0" : "opacity-100"
              )}
            >
              RenewalRadar
            </span>
          </Link>
        </div>

        {/* Navigation */}
        <nav className="flex-1 space-y-1 px-2 py-4">
          {navigation.map((item) => (
            <NavItem
              key={item.name}
              item={item}
              isActive={pathname === item.href}
              collapsed={collapsed}
            />
          ))}
        </nav>

        {/* Admin Section */}
        <div className="border-t border-slate-800 px-2 py-4">
          {!collapsed && (
            <p className="text-xs text-slate-500 uppercase tracking-wider mb-2 px-3">
              Admin
            </p>
          )}
          {adminNavigation.map((item) => (
            <NavItem
              key={item.name}
              item={item}
              isActive={pathname === item.href}
              collapsed={collapsed}
            />
          ))}
        </div>

        {/* Footer with collapse toggle */}
        <div className="border-t border-slate-800 p-2">
          {!collapsed && (
            <p className="text-xs text-slate-500 px-3 mb-2">
              2025-2026 Renewal Season
            </p>
          )}
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setCollapsed(!collapsed)}
                className={cn(
                  "w-full text-slate-400 hover:text-white hover:bg-slate-800 transition-all",
                  collapsed ? "justify-center px-2" : "justify-start"
                )}
              >
                {collapsed ? (
                  <ChevronRight className="h-4 w-4" />
                ) : (
                  <>
                    <ChevronLeft className="h-4 w-4 mr-2" />
                    <span>Collapse</span>
                  </>
                )}
              </Button>
            </TooltipTrigger>
            {collapsed && (
              <TooltipContent side="right" className="bg-slate-800 text-white border-slate-700">
                Expand sidebar
              </TooltipContent>
            )}
          </Tooltip>
        </div>
      </div>
    </TooltipProvider>
  );
}

// Mobile Sidebar (Sheet drawer)
export function MobileSidebar() {
  const [open, setOpen] = useState(false);

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="lg:hidden"
          aria-label="Open menu"
        >
          <Menu className="h-6 w-6" />
        </Button>
      </SheetTrigger>
      <SheetContent side="left" className="w-72 p-0 bg-slate-900 border-slate-800">
        <SheetHeader className="h-16 flex flex-row items-center px-6 border-b border-slate-800">
          <Link href="/" className="flex items-center gap-2" onClick={() => setOpen(false)}>
            <AlertTriangle className="h-8 w-8 text-red-500" />
            <SheetTitle className="text-xl font-bold text-white">RenewalRadar</SheetTitle>
          </Link>
        </SheetHeader>
        <div className="flex flex-col h-[calc(100%-4rem)]">
          <MobileNavigationContent onNavigate={() => setOpen(false)} />
        </div>
      </SheetContent>
    </Sheet>
  );
}

// Mobile Header with hamburger menu
export function MobileHeader() {
  return (
    <header className="lg:hidden sticky top-0 z-40 flex h-14 items-center gap-4 border-b bg-white px-4 sm:px-6">
      <MobileSidebar />
      <div className="flex items-center gap-2">
        <AlertTriangle className="h-6 w-6 text-red-500" />
        <span className="font-semibold text-slate-900">RenewalRadar</span>
      </div>
    </header>
  );
}
