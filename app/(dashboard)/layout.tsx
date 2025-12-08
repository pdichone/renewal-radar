import { Sidebar, MobileHeader } from "@/components/layout/sidebar";
import { Toaster } from "@/components/ui/sonner";

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="flex h-screen flex-col lg:flex-row">
      {/* Desktop Sidebar - hidden on mobile */}
      <Sidebar />

      {/* Main content area */}
      <div className="flex-1 flex flex-col min-h-0">
        {/* Mobile Header - shown only on mobile */}
        <MobileHeader />

        {/* Main scrollable content */}
        <main className="flex-1 overflow-auto bg-slate-50">
          <div className="container mx-auto p-4 sm:p-6">{children}</div>
        </main>
      </div>

      <Toaster />
    </div>
  );
}
