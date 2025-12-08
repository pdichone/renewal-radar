"use client";

import { useEffect, useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Separator } from "@/components/ui/separator";
import {
  AlertTriangle,
  RefreshCw,
  Search,
  FileText,
  Phone,
  ArrowUpDown,
  Mail,
  MapPin,
  Building2,
  FileWarning,
  Lightbulb,
  ArrowRight,
  Calendar,
  Star,
  TrendingDown,
  TrendingUp,
  Minus,
  Loader2,
  Sparkles,
  MessageSquare,
  CheckCircle2,
  Clock,
  Zap,
  Award,
} from "lucide-react";
import { toast } from "sonner";
import { PRIORITY_INFO, DANGER_TYPE_INFO, type Priority, type DangerType } from "@/types/danger";
import type { RecommendationResult, RecommendedPlan } from "@/types/recommendations";
import { DangerStatusSelect, DangerStatusBadge, type DangerStatus } from "@/components/danger-status-select";
import { FollowUpPicker, FollowUpBadge } from "@/components/follow-up-picker";
import { ActivityLog } from "@/components/activity-log";
import { getCommission, formatCommission, getCommissionLabel } from "@/lib/analysis/commission-calculator";
import type { ClientActivity } from "@/lib/db";
import { DollarSign, Pencil } from "lucide-react";
import { EmailTemplatePicker } from "@/components/email-template-picker";

interface DangerFlag {
  id: string;
  clientId: string;
  clientName: string;
  clientEmail: string;
  clientPhone?: string;
  dangerType: string;
  severity: number;
  priority: number;
  description: string;
  carrier: string;
  planName: string;
  state: string;
  countyName: string;
  percentChange: string | null;
  crosswalkedTo: string | null;
  detectedAt: string;
  // CRM fields
  status?: DangerStatus;
  followUpDate?: string | null;
  resolutionNotes?: string | null;
  // Client details for commission
  planCategory?: string | null;
  currentPremium?: number | null;
  commissionAmount?: number | null;
  isNewEnrollment?: boolean;
}

interface DangerSummary {
  totalClients: number;
  clientsAtRisk: number;
  byType: {
    discontinued: number;
    premiumHike: number;
    countyExit: number;
    terminated: number;
    crosswalked: number;
    serviceAreaReduction: number;
  };
  byPriority: {
    urgent: number;
    high: number;
    medium: number;
    low: number;
    skip: number;
  };
}

// Suggested actions based on danger type
const SUGGESTED_ACTIONS: Record<string, string[]> = {
  terminated: [
    "Contact client immediately - their plan has no successor",
    "Review available 2026 plans in their county",
    "Schedule enrollment call before AEP deadline",
    "Prepare comparison of alternative plans",
  ],
  crosswalked: [
    "Review the auto-enrolled plan details",
    "Compare with other available options",
    "Contact client to confirm they're aware of the change",
    "Check if premium or benefits have changed significantly",
  ],
  service_area_reduction: [
    "Verify client's address is still in service area",
    "If not covered, find alternative plans in their county",
    "Contact client to discuss options",
  ],
  discontinued: [
    "Search for replacement plans from same carrier",
    "Review all available plans in client's area",
    "Contact client to discuss alternatives",
    "Consider similar plan types and benefit levels",
  ],
  premium_hike: [
    "Calculate the dollar impact for the client",
    "Find comparable plans with lower premiums",
    "Review if benefits justify the increase",
    "Contact client to discuss shopping options",
  ],
  county_exit: [
    "Find carriers still operating in the county",
    "Compare available plan options",
    "Contact client urgently - limited options may exist",
  ],
};

export default function DangerListPage() {
  const [flags, setFlags] = useState<DangerFlag[]>([]);
  const [summary, setSummary] = useState<DangerSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [analyzing, setAnalyzing] = useState(false);
  const [generatingPdf, setGeneratingPdf] = useState(false);

  // Drawer state
  const [selectedFlag, setSelectedFlag] = useState<DangerFlag | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);

  // Recommendation state
  const [recommendations, setRecommendations] = useState<RecommendationResult | null>(null);
  const [loadingRecommendations, setLoadingRecommendations] = useState(false);

  // CRM state
  const [activities, setActivities] = useState<ClientActivity[]>([]);
  const [loadingActivities, setLoadingActivities] = useState(false);
  const [editingCommission, setEditingCommission] = useState(false);
  const [commissionInput, setCommissionInput] = useState("");

  // Filters
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [priorityFilter, setPriorityFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [sortBy, setSortBy] = useState<"priority" | "severity">("priority");

  const fetchData = async () => {
    try {
      const response = await fetch("/api/danger");
      const data = await response.json();
      setFlags(data.flags);
      setSummary(data.summary);
    } catch (error) {
      console.error("Error fetching data:", error);
    } finally {
      setLoading(false);
    }
  };

  const runAnalysis = async () => {
    setAnalyzing(true);
    try {
      const response = await fetch("/api/danger/analyze", { method: "POST" });
      const data = await response.json();
      toast.success(`Re-analyzed ${data.analyzed} clients. Found ${data.flagsCreated} risks.`);
      fetchData();
    } catch (error) {
      toast.error("Failed to run analysis");
    } finally {
      setAnalyzing(false);
    }
  };

  const generatePdf = async () => {
    setGeneratingPdf(true);
    try {
      const response = await fetch("/api/reports/danger-pdf");
      if (!response.ok) throw new Error("Failed to generate PDF");

      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `danger-report-${new Date().toISOString().split("T")[0]}.pdf`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success("PDF report downloaded");
    } catch (error) {
      toast.error("Failed to generate PDF");
    } finally {
      setGeneratingPdf(false);
    }
  };

  const fetchRecommendations = async (clientId: string, enhance = false) => {
    setLoadingRecommendations(true);
    if (!enhance) setRecommendations(null);
    try {
      const url = enhance
        ? `/api/recommendations?clientId=${clientId}&enhance=true`
        : `/api/recommendations?clientId=${clientId}`;
      const response = await fetch(url);
      if (response.ok) {
        const data = await response.json();
        setRecommendations(data);
        if (enhance && data.aiSummary) {
          toast.success("Recommendations enhanced with AI insights");
        }
      }
    } catch (error) {
      console.error("Error fetching recommendations:", error);
      if (enhance) {
        toast.error("Failed to enhance recommendations");
      }
    } finally {
      setLoadingRecommendations(false);
    }
  };

  const fetchActivities = async (clientId: string) => {
    setLoadingActivities(true);
    try {
      const response = await fetch(`/api/clients/${clientId}/activity`);
      if (response.ok) {
        const data = await response.json();
        setActivities(data);
      }
    } catch (error) {
      console.error("Error fetching activities:", error);
    } finally {
      setLoadingActivities(false);
    }
  };

  const handleStatusChange = async (flagId: string, newStatus: DangerStatus) => {
    try {
      const response = await fetch(`/api/danger/${flagId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: newStatus }),
      });
      if (response.ok) {
        // Update local state
        setFlags((prev) =>
          prev.map((f) => (f.id === flagId ? { ...f, status: newStatus } : f))
        );
        if (selectedFlag?.id === flagId) {
          setSelectedFlag((prev) => prev ? { ...prev, status: newStatus } : null);
        }
        toast.success(`Status updated to ${newStatus}`);
      }
    } catch (error) {
      toast.error("Failed to update status");
    }
  };

  const handleFollowUpChange = async (flagId: string, date: string | null) => {
    try {
      const response = await fetch(`/api/danger/${flagId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ follow_up_date: date }),
      });
      if (response.ok) {
        setFlags((prev) =>
          prev.map((f) => (f.id === flagId ? { ...f, followUpDate: date } : f))
        );
        if (selectedFlag?.id === flagId) {
          setSelectedFlag((prev) => prev ? { ...prev, followUpDate: date } : null);
        }
        toast.success(date ? "Follow-up date set" : "Follow-up cleared");
      }
    } catch (error) {
      toast.error("Failed to update follow-up");
    }
  };

  const handleAddActivity = async (type: string, content: string) => {
    if (!selectedFlag?.clientId) return;
    try {
      const response = await fetch(`/api/clients/${selectedFlag.clientId}/activity`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ activity_type: type, content }),
      });
      if (response.ok) {
        const newActivity = await response.json();
        setActivities((prev) => [newActivity, ...prev]);
        toast.success("Activity logged");
      }
    } catch (error) {
      toast.error("Failed to add activity");
    }
  };

  const handleCommissionSave = async () => {
    if (!selectedFlag?.clientId) return;
    const amount = parseFloat(commissionInput);
    if (isNaN(amount) || amount < 0) {
      toast.error("Please enter a valid amount");
      return;
    }
    try {
      const response = await fetch(`/api/clients/${selectedFlag.clientId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ commission_amount: amount }),
      });
      if (response.ok) {
        setFlags((prev) =>
          prev.map((f) =>
            f.clientId === selectedFlag.clientId ? { ...f, commissionAmount: amount } : f
          )
        );
        setSelectedFlag((prev) => prev ? { ...prev, commissionAmount: amount } : null);
        setEditingCommission(false);
        toast.success("Commission updated");
      }
    } catch (error) {
      toast.error("Failed to update commission");
    }
  };

  const openClientDrawer = (flag: DangerFlag) => {
    setSelectedFlag(flag);
    setDrawerOpen(true);
    setEditingCommission(false);
    setCommissionInput("");
    // Fetch recommendations and activities when drawer opens
    if (flag.clientId) {
      fetchRecommendations(flag.clientId);
      fetchActivities(flag.clientId);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  // Filter and sort flags
  const filteredFlags = flags
    .filter((flag) => {
      const matchesSearch =
        !search ||
        flag.clientName?.toLowerCase().includes(search.toLowerCase()) ||
        flag.planName?.toLowerCase().includes(search.toLowerCase());

      const matchesType = typeFilter === "all" || flag.dangerType === typeFilter;
      const matchesPriority =
        priorityFilter === "all" || flag.priority === parseInt(priorityFilter);
      const matchesStatus = statusFilter === "all" || (flag.status || "open") === statusFilter;

      return matchesSearch && matchesType && matchesPriority && matchesStatus;
    })
    .sort((a, b) => {
      if (sortBy === "priority") {
        return a.priority - b.priority; // Lower priority number = more urgent
      }
      return b.severity - a.severity; // Higher severity = more important
    });

  const getPriorityBadge = (priority: number, large = false) => {
    const info = PRIORITY_INFO[priority as Priority];
    if (!info) return <Badge variant="secondary">Unknown</Badge>;

    const sizeClass = large ? "text-sm px-3 py-1" : "";

    switch (priority) {
      case 1:
        return (
          <Badge className={`bg-red-600 text-white animate-pulse ${sizeClass}`}>
            {info.label}
          </Badge>
        );
      case 2:
        return (
          <Badge className={`bg-orange-500 text-white ${sizeClass}`}>
            {info.label}
          </Badge>
        );
      case 3:
        return (
          <Badge className={`bg-yellow-500 text-black ${sizeClass}`}>
            {info.label}
          </Badge>
        );
      case 4:
        return <Badge variant="secondary" className={sizeClass}>{info.label}</Badge>;
      case 5:
        return <Badge variant="outline" className={sizeClass}>{info.label}</Badge>;
      default:
        return <Badge variant="secondary" className={sizeClass}>{priority}</Badge>;
    }
  };

  const getDangerTypeBadge = (type: string, large = false) => {
    const sizeClass = large ? "text-sm px-3 py-1" : "";

    switch (type) {
      case "terminated":
        return <Badge variant="destructive" className={sizeClass}>Terminated</Badge>;
      case "crosswalked":
        return <Badge className={`bg-blue-100 text-blue-700 ${sizeClass}`}>Auto-Enrolled</Badge>;
      case "service_area_reduction":
        return <Badge className={`bg-purple-100 text-purple-700 ${sizeClass}`}>Service Area Reduction</Badge>;
      case "discontinued":
        return <Badge variant="destructive" className={sizeClass}>Discontinued</Badge>;
      case "premium_hike":
        return <Badge className={`bg-orange-100 text-orange-700 ${sizeClass}`}>Premium Hike</Badge>;
      case "county_exit":
        return <Badge variant="destructive" className={sizeClass}>County Exit</Badge>;
      default:
        return <Badge variant="secondary" className={sizeClass}>{type}</Badge>;
    }
  };

  const getDangerTypeLabel = (type: string): string => {
    const info = DANGER_TYPE_INFO[type as DangerType];
    return info?.label || type;
  };

  const getMatchScoreColor = (score: number): string => {
    if (score >= 80) return "text-green-600 bg-green-100";
    if (score >= 60) return "text-blue-600 bg-blue-100";
    if (score >= 40) return "text-yellow-600 bg-yellow-100";
    return "text-gray-600 bg-gray-100";
  };

  const getMatchScoreLabel = (score: number): string => {
    if (score >= 80) return "Excellent";
    if (score >= 60) return "Good";
    if (score >= 40) return "Fair";
    return "Limited";
  };

  const formatPremiumDiff = (diff: number): { text: string; color: string; icon: React.ReactNode } => {
    if (diff === 0) return { text: "Same price", color: "text-gray-600", icon: <Minus className="h-4 w-4" /> };
    if (diff < 0) return {
      text: `Saves $${Math.abs(diff).toFixed(0)}/mo`,
      color: "text-green-600",
      icon: <TrendingDown className="h-4 w-4" />
    };
    return {
      text: `+$${diff.toFixed(0)}/mo`,
      color: "text-red-600",
      icon: <TrendingUp className="h-4 w-4" />
    };
  };

  const renderStarRating = (rating: number | null | undefined) => {
    if (!rating) return null;
    const fullStars = Math.floor(rating);
    const hasHalf = rating % 1 >= 0.5;
    return (
      <div className="flex items-center gap-1">
        {Array.from({ length: 5 }).map((_, i) => (
          <Star
            key={i}
            className={`h-3 w-3 ${
              i < fullStars
                ? "text-yellow-500 fill-yellow-500"
                : i === fullStars && hasHalf
                ? "text-yellow-500 fill-yellow-500/50"
                : "text-gray-300"
            }`}
          />
        ))}
        <span className="text-sm text-slate-600 ml-1">({rating.toFixed(1)})</span>
      </div>
    );
  };

  if (loading) {
    return (
      <div className="flex h-full items-center justify-center min-h-[50vh]">
        <RefreshCw className="h-8 w-8 animate-spin text-slate-400" />
      </div>
    );
  }

  // Calculate priority counts for summary cards
  const urgentCount = summary?.byPriority?.urgent || 0;
  const highCount = summary?.byPriority?.high || 0;
  const mediumCount = summary?.byPriority?.medium || 0;

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Header - stacks on mobile */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">Danger List</h1>
          <p className="text-sm sm:text-base text-slate-600">
            {summary?.clientsAtRisk || 0} clients at risk out of {summary?.totalClients || 0} total
          </p>
        </div>
        <div className="flex flex-col sm:flex-row gap-2 sm:gap-3">
          <Button
            variant="outline"
            size="sm"
            onClick={runAnalysis}
            disabled={analyzing}
            title="Re-run analysis on all clients"
            className="w-full sm:w-auto"
          >
            <RefreshCw className={`mr-2 h-4 w-4 ${analyzing ? "animate-spin" : ""}`} />
            {analyzing ? "Re-analyzing..." : "Re-analyze All"}
          </Button>
          <Button size="sm" onClick={generatePdf} disabled={generatingPdf || flags.length === 0} className="w-full sm:w-auto">
            <FileText className="mr-2 h-4 w-4" />
            {generatingPdf ? "Generating..." : "Export PDF"}
          </Button>
        </div>
      </div>

      {/* Priority Summary Cards */}
      <div className="grid gap-3 sm:gap-4 grid-cols-3">
        <Card className={urgentCount > 0 ? "border-red-300 bg-red-50" : ""}>
          <CardHeader className="pb-1 sm:pb-2 p-3 sm:p-6">
            <CardTitle className="text-xs sm:text-sm font-medium text-slate-600">
              <span className="hidden sm:inline">URGENT - Call First</span>
              <span className="sm:hidden">URGENT</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="p-3 sm:p-6 pt-0">
            <p className={`text-xl sm:text-3xl font-bold ${urgentCount > 0 ? "text-red-600" : "text-slate-400"}`}>
              {urgentCount}
            </p>
            <p className="text-xs text-slate-500 hidden sm:block">Terminated plans - orphaned clients</p>
          </CardContent>
        </Card>

        <Card className={highCount > 0 ? "border-orange-300 bg-orange-50" : ""}>
          <CardHeader className="pb-1 sm:pb-2 p-3 sm:p-6">
            <CardTitle className="text-xs sm:text-sm font-medium text-slate-600">
              <span className="hidden sm:inline">HIGH - Call Second</span>
              <span className="sm:hidden">HIGH</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="p-3 sm:p-6 pt-0">
            <p className={`text-xl sm:text-3xl font-bold ${highCount > 0 ? "text-orange-600" : "text-slate-400"}`}>
              {highCount}
            </p>
            <p className="text-xs text-slate-500 hidden sm:block">Auto-enrolled - may need better option</p>
          </CardContent>
        </Card>

        <Card className={mediumCount > 0 ? "border-yellow-300 bg-yellow-50" : ""}>
          <CardHeader className="pb-1 sm:pb-2 p-3 sm:p-6">
            <CardTitle className="text-xs sm:text-sm font-medium text-slate-600">
              <span className="hidden sm:inline">MEDIUM - Call Third</span>
              <span className="sm:hidden">MEDIUM</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="p-3 sm:p-6 pt-0">
            <p className={`text-xl sm:text-3xl font-bold ${mediumCount > 0 ? "text-yellow-600" : "text-slate-400"}`}>
              {mediumCount}
            </p>
            <p className="text-xs text-slate-500 hidden sm:block">Premium hikes & service area changes</p>
          </CardContent>
        </Card>
      </div>

      {/* Filters - responsive grid */}
      <Card>
        <CardContent className="pt-4 sm:pt-6">
          <div className="grid gap-3 grid-cols-2 sm:flex sm:flex-wrap sm:gap-4">
            <div className="col-span-2 sm:flex-1 sm:min-w-[200px]">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <Input
                  placeholder="Search clients or plans..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="pl-9"
                />
              </div>
            </div>
            <Select value={typeFilter} onValueChange={setTypeFilter}>
              <SelectTrigger className="w-full sm:w-[160px]">
                <SelectValue placeholder="Type" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Types</SelectItem>
                <SelectItem value="terminated">Terminated</SelectItem>
                <SelectItem value="crosswalked">Auto-Enrolled</SelectItem>
                <SelectItem value="service_area_reduction">Service Area</SelectItem>
                <SelectItem value="discontinued">Discontinued</SelectItem>
                <SelectItem value="premium_hike">Premium Hike</SelectItem>
                <SelectItem value="county_exit">County Exit</SelectItem>
              </SelectContent>
            </Select>
            <Select value={priorityFilter} onValueChange={setPriorityFilter}>
              <SelectTrigger className="w-full sm:w-[160px]">
                <SelectValue placeholder="Priority" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Priorities</SelectItem>
                <SelectItem value="1">URGENT</SelectItem>
                <SelectItem value="2">HIGH</SelectItem>
                <SelectItem value="3">MEDIUM</SelectItem>
                <SelectItem value="4">LOW</SelectItem>
                <SelectItem value="5">SKIP</SelectItem>
              </SelectContent>
            </Select>
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="w-full sm:w-[130px]">
                <SelectValue placeholder="Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Status</SelectItem>
                <SelectItem value="open">Open</SelectItem>
                <SelectItem value="contacted">Contacted</SelectItem>
                <SelectItem value="enrolled">Enrolled</SelectItem>
                <SelectItem value="declined">Declined</SelectItem>
                <SelectItem value="deferred">Deferred</SelectItem>
              </SelectContent>
            </Select>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setSortBy(sortBy === "priority" ? "severity" : "priority")}
              className="col-span-2 sm:col-span-1"
            >
              <ArrowUpDown className="mr-2 h-4 w-4" />
              <span className="hidden sm:inline">Sort by </span>{sortBy === "priority" ? "Severity" : "Priority"}
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Danger List - Cards on mobile, Table on desktop */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base sm:text-lg">Flagged Clients ({filteredFlags.length})</CardTitle>
          <CardDescription className="text-xs sm:text-sm">
            Tap to view details and suggested actions
          </CardDescription>
        </CardHeader>
        <CardContent>
          {filteredFlags.length === 0 ? (
            <div className="py-8 sm:py-12 text-center">
              <AlertTriangle className="mx-auto h-10 w-10 sm:h-12 sm:w-12 text-slate-300" />
              <p className="mt-4 text-slate-600 text-sm sm:text-base">No danger flags found</p>
              <p className="text-xs sm:text-sm text-slate-500">
                {flags.length === 0
                  ? "Upload clients and run analysis to detect issues"
                  : "Try adjusting your filters"}
              </p>
            </div>
          ) : (
            <>
              {/* Mobile Card View */}
              <div className="space-y-3 lg:hidden">
                {filteredFlags.map((flag) => (
                  <div
                    key={flag.id}
                    onClick={() => openClientDrawer(flag)}
                    className={`rounded-lg border p-3 cursor-pointer transition-colors ${
                      flag.priority === 1
                        ? "bg-red-50 border-red-200 hover:bg-red-100"
                        : flag.priority === 2
                        ? "bg-orange-50 border-orange-200 hover:bg-orange-100"
                        : "hover:bg-slate-50"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2 mb-2">
                      <div className="min-w-0 flex-1">
                        <p className="font-medium text-sm truncate">{flag.clientName}</p>
                        {flag.clientPhone && (
                          <p className="text-xs text-slate-500 flex items-center gap-1">
                            <Phone className="h-3 w-3" />
                            {flag.clientPhone}
                          </p>
                        )}
                      </div>
                      {getPriorityBadge(flag.priority)}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 mb-2">
                      {getDangerTypeBadge(flag.dangerType)}
                      <DangerStatusBadge status={flag.status || "open"} />
                      <FollowUpBadge date={flag.followUpDate || null} />
                    </div>

                    <div className="flex items-center justify-between text-xs text-slate-500 pt-2 border-t">
                      <span className="capitalize truncate flex-1">{flag.carrier} - {flag.planName}</span>
                      <span className="flex-shrink-0 ml-2">{flag.countyName}, {flag.state}</span>
                    </div>
                  </div>
                ))}
              </div>

              {/* Desktop Table View */}
              <div className="hidden lg:block overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-[100px]">Priority</TableHead>
                      <TableHead>Client</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Follow-up</TableHead>
                      <TableHead>Danger Type</TableHead>
                      <TableHead>Plan</TableHead>
                      <TableHead>Location</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredFlags.map((flag) => (
                      <TableRow
                        key={flag.id}
                        onClick={() => openClientDrawer(flag)}
                        className={`cursor-pointer transition-colors hover:bg-slate-100 ${
                          flag.priority === 1
                            ? "bg-red-50 hover:bg-red-100"
                            : flag.priority === 2
                            ? "bg-orange-50 hover:bg-orange-100"
                            : ""
                        }`}
                      >
                        <TableCell>{getPriorityBadge(flag.priority)}</TableCell>
                        <TableCell>
                          <div>
                            <p className="font-medium">{flag.clientName}</p>
                            {flag.clientPhone && (
                              <p className="text-sm text-slate-500 flex items-center gap-1">
                                <Phone className="h-3 w-3" />
                                {flag.clientPhone}
                              </p>
                            )}
                          </div>
                        </TableCell>
                        <TableCell>
                          <DangerStatusBadge status={flag.status || "open"} />
                        </TableCell>
                        <TableCell>
                          <FollowUpBadge date={flag.followUpDate || null} />
                        </TableCell>
                        <TableCell>{getDangerTypeBadge(flag.dangerType)}</TableCell>
                        <TableCell>
                          <div>
                            <p className="font-medium capitalize">{flag.carrier}</p>
                            <p className="text-sm text-slate-500 max-w-[150px] truncate">
                              {flag.planName}
                            </p>
                          </div>
                        </TableCell>
                        <TableCell>
                          <p className="text-sm">
                            {flag.countyName}, {flag.state}
                          </p>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      {/* Client Detail Drawer */}
      <Sheet open={drawerOpen} onOpenChange={setDrawerOpen}>
        <SheetContent className="w-full sm:max-w-lg overflow-y-auto">
          {selectedFlag && (
            <>
              <SheetHeader className="space-y-4">
                <div className="flex items-start justify-between">
                  <SheetTitle className="text-2xl">{selectedFlag.clientName}</SheetTitle>
                </div>
                <div className="flex gap-2">
                  {getPriorityBadge(selectedFlag.priority, true)}
                  {getDangerTypeBadge(selectedFlag.dangerType, true)}
                </div>
                <SheetDescription className="text-base">
                  {PRIORITY_INFO[selectedFlag.priority as Priority]?.description}
                </SheetDescription>
              </SheetHeader>

              <div className="mt-6 space-y-6">
                {/* Contact Info */}
                <div>
                  <h3 className="text-sm font-semibold text-slate-500 uppercase tracking-wide mb-3">
                    Contact Information
                  </h3>
                  <div className="space-y-2">
                    {selectedFlag.clientEmail && (
                      <div className="flex items-center gap-3 text-slate-700">
                        <Mail className="h-4 w-4 text-slate-400" />
                        <a href={`mailto:${selectedFlag.clientEmail}`} className="hover:text-blue-600">
                          {selectedFlag.clientEmail}
                        </a>
                      </div>
                    )}
                    {selectedFlag.clientPhone && (
                      <div className="flex items-center gap-3 text-slate-700">
                        <Phone className="h-4 w-4 text-slate-400" />
                        <a href={`tel:${selectedFlag.clientPhone}`} className="hover:text-blue-600">
                          {selectedFlag.clientPhone}
                        </a>
                      </div>
                    )}
                    <div className="flex items-center gap-3 text-slate-700">
                      <MapPin className="h-4 w-4 text-slate-400" />
                      <span>{selectedFlag.countyName}, {selectedFlag.state}</span>
                    </div>
                  </div>
                </div>

                <Separator />

                {/* CRM Status & Tracking */}
                <div>
                  <h3 className="text-sm font-semibold text-slate-500 uppercase tracking-wide mb-3">
                    Status & Tracking
                  </h3>
                  <div className="space-y-4">
                    {/* Status */}
                    <div className="flex items-center justify-between">
                      <span className="text-sm text-slate-600">Status:</span>
                      <DangerStatusSelect
                        value={selectedFlag.status || "open"}
                        onChange={(status) => handleStatusChange(selectedFlag.id, status)}
                      />
                    </div>

                    {/* Follow-up */}
                    <div className="flex items-center justify-between">
                      <span className="text-sm text-slate-600">Follow-up:</span>
                      <FollowUpPicker
                        value={selectedFlag.followUpDate || null}
                        onChange={(date) => handleFollowUpChange(selectedFlag.id, date)}
                      />
                    </div>

                    {/* Commission */}
                    <div className="flex items-center justify-between">
                      <span className="text-sm text-slate-600">Commission:</span>
                      {editingCommission ? (
                        <div className="flex items-center gap-2">
                          <span className="text-slate-400">$</span>
                          <Input
                            type="number"
                            value={commissionInput}
                            onChange={(e) => setCommissionInput(e.target.value)}
                            placeholder="0"
                            className="w-24 h-8"
                            autoFocus
                            onKeyDown={(e) => e.key === "Enter" && handleCommissionSave()}
                          />
                          <Button size="sm" onClick={handleCommissionSave} className="h-8">
                            Save
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => setEditingCommission(false)}
                            className="h-8"
                          >
                            Cancel
                          </Button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-2">
                          <span className="font-medium text-green-600">
                            {formatCommission(
                              getCommission({
                                commission_amount: selectedFlag.commissionAmount,
                                plan_category: selectedFlag.planCategory,
                                current_premium: selectedFlag.currentPremium,
                                is_new_enrollment: selectedFlag.isNewEnrollment,
                              })
                            )}
                          </span>
                          <span className="text-xs text-slate-400">
                            ({getCommissionLabel({
                              commission_amount: selectedFlag.commissionAmount,
                              plan_category: selectedFlag.planCategory,
                              is_new_enrollment: selectedFlag.isNewEnrollment,
                            })})
                          </span>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => {
                              setCommissionInput(selectedFlag.commissionAmount?.toString() || "");
                              setEditingCommission(true);
                            }}
                            className="h-6 w-6 p-0"
                          >
                            <Pencil className="h-3 w-3" />
                          </Button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                <Separator />

                {/* Plan Info */}
                <div>
                  <h3 className="text-sm font-semibold text-slate-500 uppercase tracking-wide mb-3">
                    Current Plan
                  </h3>
                  <div className="space-y-2">
                    <div className="flex items-center gap-3 text-slate-700">
                      <Building2 className="h-4 w-4 text-slate-400" />
                      <span className="capitalize font-medium">{selectedFlag.carrier}</span>
                    </div>
                    <p className="text-slate-600 ml-7">{selectedFlag.planName}</p>
                    {selectedFlag.crosswalkedTo && (
                      <div className="ml-7 mt-2 p-3 bg-blue-50 rounded-lg border border-blue-200">
                        <p className="text-sm text-blue-700 flex items-center gap-2">
                          <ArrowRight className="h-4 w-4" />
                          <span>Auto-enrolled to: <strong>{selectedFlag.crosswalkedTo}</strong></span>
                        </p>
                      </div>
                    )}
                  </div>
                </div>

                <Separator />

                {/* Danger Details */}
                <div>
                  <h3 className="text-sm font-semibold text-slate-500 uppercase tracking-wide mb-3">
                    Issue Details
                  </h3>
                  <div className="space-y-3">
                    <div className="flex items-start gap-3">
                      <FileWarning className="h-5 w-5 text-red-500 mt-0.5" />
                      <div>
                        <p className="font-medium text-slate-900">
                          {getDangerTypeLabel(selectedFlag.dangerType)}
                        </p>
                        <p className="text-slate-600 mt-1">{selectedFlag.description}</p>
                      </div>
                    </div>
                    {selectedFlag.percentChange && (
                      <div className="ml-8 p-3 bg-red-50 rounded-lg border border-red-200">
                        <p className="text-red-700 font-semibold">
                          +{parseFloat(selectedFlag.percentChange).toFixed(1)}% premium increase
                        </p>
                      </div>
                    )}
                    {selectedFlag.detectedAt && (
                      <div className="flex items-center gap-3 text-sm text-slate-500 ml-8">
                        <Calendar className="h-4 w-4" />
                        <span>
                          Detected: {new Date(selectedFlag.detectedAt).toLocaleDateString()}
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                <Separator />

                {/* Suggested Actions */}
                <div>
                  <h3 className="text-sm font-semibold text-slate-500 uppercase tracking-wide mb-3 flex items-center gap-2">
                    <Lightbulb className="h-4 w-4 text-yellow-500" />
                    Suggested Actions
                  </h3>
                  <ul className="space-y-2">
                    {(SUGGESTED_ACTIONS[selectedFlag.dangerType] || SUGGESTED_ACTIONS.discontinued).map(
                      (action, index) => (
                        <li
                          key={index}
                          className="flex items-start gap-3 text-slate-600"
                        >
                          <span className="flex-shrink-0 w-5 h-5 rounded-full bg-slate-100 text-slate-500 text-xs flex items-center justify-center font-medium">
                            {index + 1}
                          </span>
                          <span>{action}</span>
                        </li>
                      )
                    )}
                  </ul>
                </div>

                <Separator />

                {/* Urgency Indicator */}
                {recommendations?.urgencyLevel === "critical" && (
                  <div className="bg-red-100 border-l-4 border-red-500 p-3 rounded-r-lg mb-4">
                    <p className="text-red-700 font-semibold flex items-center gap-2">
                      <AlertTriangle className="h-4 w-4" />
                      Client will lose coverage Jan 1
                    </p>
                    <p className="text-sm text-red-600 mt-1 flex items-center gap-2">
                      <Clock className="h-3 w-3" />
                      {recommendations.daysUntilAepEnd} days until AEP ends (Dec 7)
                    </p>
                  </div>
                )}

                {recommendations?.urgencyLevel === "high" && (
                  <div className="bg-orange-100 border-l-4 border-orange-500 p-3 rounded-r-lg mb-4">
                    <p className="text-orange-700 font-semibold flex items-center gap-2">
                      <Clock className="h-4 w-4" />
                      Time-sensitive - review before AEP ends
                    </p>
                    <p className="text-sm text-orange-600 mt-1">
                      {recommendations.daysUntilAepEnd} days remaining to switch plans
                    </p>
                  </div>
                )}

                {/* CMS Auto-Enrollment Destination */}
                {recommendations?.crosswalkInfo?.destinationPlan && (
                  <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 mb-4">
                    <h4 className="font-semibold text-blue-800 flex items-center gap-2 text-sm">
                      <ArrowRight className="h-4 w-4" />
                      CMS Will Auto-Enroll To:
                    </h4>
                    <div className="mt-2 space-y-1">
                      <p className="font-medium text-slate-900">
                        {recommendations.crosswalkInfo.destinationPlan.name}
                      </p>
                      <p className="text-sm text-blue-600">
                        {recommendations.crosswalkInfo.destinationPlan.carrier}
                      </p>
                      <div className="flex flex-wrap gap-3 mt-2 text-sm">
                        <span className="text-slate-600">
                          Premium: <strong>${recommendations.crosswalkInfo.destinationPlan.premium?.toFixed(0) || "N/A"}/mo</strong>
                        </span>
                        {recommendations.crosswalkInfo.destinationPlan.starRating && (
                          <span className="text-slate-600">
                            Rating: <strong>{recommendations.crosswalkInfo.destinationPlan.starRating}★</strong>
                          </span>
                        )}
                      </div>
                    </div>
                    <p className="text-xs text-blue-600 mt-2 italic">
                      Review alternatives below - you may find a better option
                    </p>
                  </div>
                )}

                {/* Broker Talking Points */}
                {recommendations?.talkingPoints && recommendations.talkingPoints.length > 0 && (
                  <div className="bg-green-50 border border-green-200 rounded-lg p-4 mb-4">
                    <h4 className="font-semibold text-green-800 flex items-center gap-2 text-sm">
                      <MessageSquare className="h-4 w-4" />
                      Key Talking Points for This Call
                    </h4>
                    <ul className="mt-2 space-y-1.5">
                      {recommendations.talkingPoints.map((point, i) => (
                        <li key={i} className="text-sm text-green-900 flex items-start gap-2">
                          <CheckCircle2 className="h-4 w-4 text-green-600 mt-0.5 flex-shrink-0" />
                          {point}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                <Separator className="my-4" />

                {/* Recommended Replacement Plans */}
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="text-sm font-semibold text-slate-500 uppercase tracking-wide flex items-center gap-2">
                      <Sparkles className="h-4 w-4 text-purple-500" />
                      Recommended Replacement Plans
                    </h3>
                    {/* Get Recommendations button - shows when recommendations exist but no AI summary */}
                    {recommendations?.recommendations && recommendations.recommendations.length > 0 && !recommendations.aiSummary && recommendations.aiEnabled && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => fetchRecommendations(selectedFlag.clientId, true)}
                        disabled={loadingRecommendations}
                        className="text-purple-600 border-purple-200 hover:bg-purple-50"
                      >
                        {loadingRecommendations ? (
                          <>
                            <Loader2 className="mr-2 h-3 w-3 animate-spin" />
                            Enhancing...
                          </>
                        ) : (
                          <>
                            <Lightbulb className="mr-2 h-3 w-3" />
                            Get Recommendations
                          </>
                        )}
                      </Button>
                    )}
                  </div>

                  {/* AI Summary - shows after clicking Get Recommendations */}
                  {recommendations?.aiSummary && (
                    <div className="bg-gradient-to-r from-purple-50 to-blue-50 border border-purple-200 rounded-lg p-4 mb-4">
                      <div className="flex items-start gap-3">
                        <div className="bg-purple-100 rounded-full p-1.5">
                          <Sparkles className="h-4 w-4 text-purple-600" />
                        </div>
                        <div>
                          <p className="text-sm font-medium text-purple-900 mb-1">AI Recommendation Summary</p>
                          <p className="text-sm text-slate-700 leading-relaxed">{recommendations.aiSummary}</p>
                        </div>
                      </div>
                    </div>
                  )}

                  {loadingRecommendations ? (
                    <div className="flex items-center justify-center py-8">
                      <Loader2 className="h-6 w-6 animate-spin text-slate-400" />
                      <span className="ml-2 text-slate-500">Finding best matches...</span>
                    </div>
                  ) : recommendations?.recommendations && recommendations.recommendations.length > 0 ? (
                    <div className="space-y-3">
                      <p className="text-xs text-slate-500">
                        Based on {selectedFlag.countyName}, {selectedFlag.state} • {recommendations.totalPlansEvaluated} plans evaluated
                      </p>
                      {recommendations.recommendations.map((plan, index) => {
                        const premiumInfo = formatPremiumDiff(plan.premiumDiff);
                        return (
                          <div
                            key={plan.id}
                            className={`border rounded-lg p-4 ${
                              index === 0
                                ? "border-green-200 bg-green-50/50"
                                : "border-slate-200 bg-white"
                            }`}
                          >
                            {/* Header with rank and score */}
                            <div className="flex items-start justify-between mb-2">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span
                                  className={`text-xs font-bold px-2 py-0.5 rounded ${
                                    index === 0
                                      ? "bg-green-600 text-white"
                                      : index === 1
                                      ? "bg-blue-600 text-white"
                                      : "bg-slate-600 text-white"
                                  }`}
                                >
                                  #{index + 1}
                                </span>
                                <span
                                  className={`text-xs font-medium px-2 py-0.5 rounded ${getMatchScoreColor(
                                    plan.matchScore
                                  )}`}
                                >
                                  {getMatchScoreLabel(plan.matchScore)} Match ({plan.matchScore})
                                </span>
                                {/* Special badges */}
                                {plan.betterThanCrosswalk && (
                                  <span className="text-xs font-medium px-2 py-0.5 rounded bg-green-600 text-white flex items-center gap-1">
                                    <Zap className="h-3 w-3" />
                                    Better than auto
                                  </span>
                                )}
                                {plan.isZeroPremium && (
                                  <span className="text-xs font-medium px-2 py-0.5 rounded bg-purple-600 text-white">
                                    $0 Premium!
                                  </span>
                                )}
                                {plan.is5Star && (
                                  <span className="text-xs font-medium px-2 py-0.5 rounded bg-yellow-500 text-black flex items-center gap-1">
                                    <Award className="h-3 w-3" />
                                    5★ Year-Round
                                  </span>
                                )}
                              </div>
                            </div>

                            {/* Plan name and carrier */}
                            <h4 className="font-semibold text-slate-900 text-sm leading-tight">
                              {plan.planName}
                            </h4>
                            <p className="text-sm text-slate-600 mt-1">{plan.carrier}</p>

                            {/* Plan details grid */}
                            <div className="grid grid-cols-2 gap-x-4 gap-y-2 mt-3 text-sm">
                              <div>
                                <span className="text-slate-500">Premium:</span>{" "}
                                <span className="font-medium">
                                  ${plan.premium?.toFixed(0) || "N/A"}/mo
                                </span>
                              </div>
                              <div className={`flex items-center gap-1 ${premiumInfo.color}`}>
                                {premiumInfo.icon}
                                <span className="font-medium">{premiumInfo.text}</span>
                              </div>
                              {plan.moop && (
                                <div>
                                  <span className="text-slate-500">Max OOP:</span>{" "}
                                  <span className="font-medium">
                                    ${plan.moop.toLocaleString()}
                                  </span>
                                </div>
                              )}
                              <div>
                                <span className="text-slate-500">Type:</span>{" "}
                                <span className="font-medium">{plan.planType}</span>
                              </div>
                              {plan.metalLevel && (
                                <div className="col-span-2">
                                  <span className="text-slate-500">Metal Level:</span>{" "}
                                  <Badge variant="secondary" className="ml-1">
                                    {plan.metalLevel}
                                  </Badge>
                                </div>
                              )}
                              {plan.starRating && (
                                <div className="col-span-2">
                                  <span className="text-slate-500">Rating:</span>{" "}
                                  {renderStarRating(plan.starRating)}
                                </div>
                              )}
                            </div>

                            {/* Match reasons */}
                            {plan.matchReasons.length > 0 && (
                              <div className="mt-3 pt-3 border-t border-slate-100">
                                <p className="text-xs text-slate-500 mb-1">Why this plan:</p>
                                <ul className="text-xs text-slate-600 space-y-0.5">
                                  {plan.matchReasons.slice(0, 3).map((reason, i) => (
                                    <li key={i} className="flex items-start gap-1">
                                      <span className="text-green-500 mt-0.5">✓</span>
                                      {reason}
                                    </li>
                                  ))}
                                </ul>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="text-center py-6 text-slate-500">
                      <p className="text-sm">No replacement plans found</p>
                      <p className="text-xs mt-1">
                        {recommendations?.searchCriteria?.planCategory === "MA"
                          ? "No Medicare Advantage plans available in this county"
                          : "No ACA plans available in this area"}
                      </p>
                    </div>
                  )}
                </div>

                <Separator />

                {/* Activity Log */}
                <ActivityLog
                  activities={activities}
                  onAddActivity={handleAddActivity}
                  isLoading={loadingActivities}
                />

                {/* Action Buttons */}
                <div className="pt-4 space-y-3">
                  {selectedFlag.clientPhone && (
                    <Button className="w-full" asChild>
                      <a href={`tel:${selectedFlag.clientPhone}`}>
                        <Phone className="mr-2 h-4 w-4" />
                        Call Client
                      </a>
                    </Button>
                  )}
                  <div className="flex gap-2">
                    {selectedFlag.clientEmail && (
                      <Button variant="outline" className="flex-1" asChild>
                        <a href={`mailto:${selectedFlag.clientEmail}`}>
                          <Mail className="mr-2 h-4 w-4" />
                          Email Client
                        </a>
                      </Button>
                    )}
                    <EmailTemplatePicker
                      client={{
                        clientName: selectedFlag.clientName,
                        planName: selectedFlag.planName,
                        carrier: selectedFlag.carrier,
                        dangerType: selectedFlag.dangerType,
                        percentChange: selectedFlag.percentChange ? parseFloat(selectedFlag.percentChange) : undefined,
                        crosswalkedTo: selectedFlag.crosswalkedTo || undefined,
                      }}
                    />
                  </div>
                </div>
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}
