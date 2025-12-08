"use client";

import { useEffect, useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { AlertTriangle, Users, TrendingUp, MapPin, RefreshCw, Upload, Database, CheckCircle2 } from "lucide-react";
import Link from "next/link";
import { toast } from "sonner";
import { CommissionDashboard } from "@/components/commission-dashboard";
import { ProgressStats } from "@/components/progress-stats";

interface DangerSummary {
  totalClients: number;
  clientsAtRisk: number;
  byType: {
    discontinued: number;
    premiumHike: number;
    countyExit: number;
  };
  bySeverity: {
    high: number;
    medium: number;
    low: number;
  };
}

interface CommissionSummary {
  totalAtRisk: number;
  totalSaved: number;
  byPriority: { urgent: number; high: number; medium: number; low: number };
  byStatus: { open: number; contacted: number; enrolled: number; declined: number; deferred: number };
}

interface ProgressSummary {
  total: number;
  open: number;
  contacted: number;
  enrolled: number;
  declined: number;
  deferred: number;
  followUpsDueToday: number;
}

interface DangerFlag {
  id: string;
  clientName: string;
  dangerType: string;
  severity: number;
  description: string;
  carrier: string;
  planName: string;
}

interface AnalysisStatus {
  currentDataVersion: string;
  lastUpdated: string;
  staleClientCount: number;
  totalClientCount: number;
  allClientsCurrentVersion: boolean;
}

export default function DashboardPage() {
  const [summary, setSummary] = useState<DangerSummary | null>(null);
  const [recentFlags, setRecentFlags] = useState<DangerFlag[]>([]);
  const [commissionSummary, setCommissionSummary] = useState<CommissionSummary | null>(null);
  const [progressSummary, setProgressSummary] = useState<ProgressSummary | null>(null);
  const [analysisStatus, setAnalysisStatus] = useState<AnalysisStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [analyzing, setAnalyzing] = useState(false);

  const fetchData = async () => {
    try {
      // Fetch both danger data and analysis status in parallel
      const [dangerResponse, statusResponse] = await Promise.all([
        fetch("/api/danger"),
        fetch("/api/danger/analyze"),
      ]);

      const data = await dangerResponse.json();
      setSummary(data.summary);
      setRecentFlags(data.flags.slice(0, 5));
      setCommissionSummary(data.commissionSummary);
      setProgressSummary(data.progressSummary);

      if (statusResponse.ok) {
        const statusData = await statusResponse.json();
        setAnalysisStatus(statusData);
      }
    } catch (error) {
      console.error("Error fetching data:", error);
    } finally {
      setLoading(false);
    }
  };

  const runAnalysis = async (forceAll = false) => {
    setAnalyzing(true);
    try {
      const url = forceAll ? "/api/danger/analyze?force=true" : "/api/danger/analyze";
      const response = await fetch(url, { method: "POST" });
      const data = await response.json();

      if (data.analyzed === 0 && data.skipped > 0) {
        toast.info(data.message);
      } else {
        toast.success(data.message);
      }
      fetchData();
    } catch (error) {
      toast.error("Failed to run analysis");
    } finally {
      setAnalyzing(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  if (loading) {
    return (
      <div className="flex h-full items-center justify-center min-h-[50vh]">
        <RefreshCw className="h-8 w-8 animate-spin text-slate-400" />
      </div>
    );
  }

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Header - stacks on mobile */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">Dashboard</h1>
          <p className="text-sm sm:text-base text-slate-600">2025-2026 Renewal Season Overview</p>
        </div>
        <div className="flex flex-col sm:flex-row gap-2 sm:gap-3">
          <Button
            variant="outline"
            onClick={() => runAnalysis(true)}
            disabled={analyzing}
            title="Re-run analysis on all clients (analysis runs automatically on upload)"
            className="w-full sm:w-auto"
            size="sm"
          >
            <RefreshCw className={`mr-2 h-4 w-4 ${analyzing ? "animate-spin" : ""}`} />
            {analyzing ? "Re-analyzing..." : "Re-analyze All"}
          </Button>
          <Button asChild className="w-full sm:w-auto" size="sm">
            <Link href="/upload">
              <Upload className="mr-2 h-4 w-4" />
              Upload Clients
            </Link>
          </Button>
        </div>
      </div>

      {/* Data Freshness Indicator - responsive layout */}
      {analysisStatus && (
        <Card className={analysisStatus.staleClientCount > 0 ? "border-amber-200 bg-amber-50" : "border-green-200 bg-green-50"}>
          <CardContent className="py-3 sm:py-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="flex items-center gap-3 sm:gap-4">
                <div className={`rounded-full p-2 flex-shrink-0 ${analysisStatus.staleClientCount > 0 ? "bg-amber-100" : "bg-green-100"}`}>
                  {analysisStatus.staleClientCount > 0 ? (
                    <Database className="h-4 w-4 sm:h-5 sm:w-5 text-amber-600" />
                  ) : (
                    <CheckCircle2 className="h-4 w-4 sm:h-5 sm:w-5 text-green-600" />
                  )}
                </div>
                <div className="min-w-0">
                  <p className="font-medium text-slate-900 text-sm sm:text-base">
                    CMS Data: Updated {new Date(analysisStatus.lastUpdated).toLocaleDateString("en-US", {
                      month: "short",
                      day: "numeric",
                      year: "numeric",
                    })}
                  </p>
                  {analysisStatus.staleClientCount > 0 ? (
                    <p className="text-xs sm:text-sm text-amber-700">
                      {analysisStatus.staleClientCount} of {analysisStatus.totalClientCount} clients need re-analysis
                    </p>
                  ) : (
                    <p className="text-xs sm:text-sm text-green-700">
                      All {analysisStatus.totalClientCount} clients analyzed with latest CMS data
                    </p>
                  )}
                </div>
              </div>
              {analysisStatus.staleClientCount > 0 && (
                <Button
                  size="sm"
                  variant="outline"
                  className="border-amber-300 bg-white hover:bg-amber-100 w-full sm:w-auto"
                  onClick={() => runAnalysis(false)}
                  disabled={analyzing}
                >
                  <RefreshCw className={`mr-2 h-4 w-4 ${analyzing ? "animate-spin" : ""}`} />
                  Re-analyze Stale
                </Button>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Commission & Progress Cards */}
      {commissionSummary && progressSummary && (
        <div className="grid gap-4 grid-cols-1 md:grid-cols-2">
          <CommissionDashboard
            commissionSummary={commissionSummary}
            totalClients={summary?.clientsAtRisk || 0}
          />
          <ProgressStats
            progressSummary={progressSummary}
            revenueSaved={commissionSummary.totalSaved}
          />
        </div>
      )}

      {/* Stats Cards - 2 columns on mobile, 4 on large screens */}
      <div className="grid gap-3 sm:gap-4 grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
            <CardTitle className="text-xs sm:text-sm font-medium text-slate-600">Total Clients</CardTitle>
            <Users className="h-4 w-4 text-slate-400" />
          </CardHeader>
          <CardContent className="pt-0">
            <div className="text-xl sm:text-2xl font-bold">{summary?.totalClients || 0}</div>
          </CardContent>
        </Card>
        <Card className="border-red-200 bg-red-50">
          <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
            <CardTitle className="text-xs sm:text-sm font-medium text-red-600">At Risk</CardTitle>
            <AlertTriangle className="h-4 w-4 text-red-500" />
          </CardHeader>
          <CardContent className="pt-0">
            <div className="text-xl sm:text-2xl font-bold text-red-700">{summary?.clientsAtRisk || 0}</div>
            <p className="text-xs text-red-600">
              {summary && summary.totalClients > 0
                ? `${((summary.clientsAtRisk / summary.totalClients) * 100).toFixed(0)}% of book`
                : "0%"}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
            <CardTitle className="text-xs sm:text-sm font-medium text-slate-600">Premium Hikes</CardTitle>
            <TrendingUp className="h-4 w-4 text-orange-500" />
          </CardHeader>
          <CardContent className="pt-0">
            <div className="text-xl sm:text-2xl font-bold">{summary?.byType.premiumHike || 0}</div>
            <p className="text-xs text-slate-500">&gt;20% increase</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
            <CardTitle className="text-xs sm:text-sm font-medium text-slate-600">Discontinued</CardTitle>
            <MapPin className="h-4 w-4 text-red-500" />
          </CardHeader>
          <CardContent className="pt-0">
            <div className="text-xl sm:text-2xl font-bold">{summary?.byType.discontinued || 0}</div>
            <p className="text-xs text-slate-500">Plans ending</p>
          </CardContent>
        </Card>
      </div>

      {/* Severity Breakdown - scrollable on mobile */}
      <div className="grid gap-3 sm:gap-4 grid-cols-1 sm:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">High Severity</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center gap-2">
              <Badge variant="destructive">{summary?.bySeverity.high || 0}</Badge>
              <span className="text-xs sm:text-sm text-slate-500">Urgent action needed</span>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Medium Severity</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center gap-2">
              <Badge variant="secondary" className="bg-orange-100 text-orange-700">{summary?.bySeverity.medium || 0}</Badge>
              <span className="text-xs sm:text-sm text-slate-500">Should review</span>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Low Severity</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center gap-2">
              <Badge variant="secondary">{summary?.bySeverity.low || 0}</Badge>
              <span className="text-xs sm:text-sm text-slate-500">Minor concern</span>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Recent Danger Flags - mobile optimized */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <CardTitle className="text-base sm:text-lg">Recent Danger Flags</CardTitle>
              <CardDescription className="text-xs sm:text-sm">Latest issues detected in your client book</CardDescription>
            </div>
            <Button variant="outline" size="sm" asChild className="w-full sm:w-auto">
              <Link href="/danger-list">View All</Link>
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {recentFlags.length === 0 ? (
            <div className="py-6 sm:py-8 text-center text-slate-500">
              <AlertTriangle className="mx-auto h-10 w-10 sm:h-12 sm:w-12 text-slate-300" />
              <p className="mt-2 text-sm sm:text-base">No danger flags detected yet.</p>
              <p className="text-xs sm:text-sm">Upload your client list to get started.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {recentFlags.map((flag) => (
                <div
                  key={flag.id}
                  className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 sm:gap-4 rounded-lg border p-3 sm:p-4"
                >
                  <div className="flex items-start sm:items-center gap-3">
                    <div
                      className={`rounded-full p-2 flex-shrink-0 ${
                        flag.severity === 3
                          ? "bg-red-100"
                          : flag.severity === 2
                          ? "bg-orange-100"
                          : "bg-yellow-100"
                      }`}
                    >
                      <AlertTriangle
                        className={`h-3.5 w-3.5 sm:h-4 sm:w-4 ${
                          flag.severity === 3
                            ? "text-red-600"
                            : flag.severity === 2
                            ? "text-orange-600"
                            : "text-yellow-600"
                        }`}
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="font-medium text-sm sm:text-base truncate">{flag.clientName}</p>
                      <p className="text-xs sm:text-sm text-slate-500 line-clamp-2">{flag.description}</p>
                    </div>
                  </div>
                  <div className="flex items-center justify-between sm:flex-col sm:items-end gap-1 pl-10 sm:pl-0">
                    <Badge
                      variant={
                        flag.dangerType === "discontinued"
                          ? "destructive"
                          : flag.dangerType === "premium_hike"
                          ? "secondary"
                          : "outline"
                      }
                      className="text-xs"
                    >
                      {flag.dangerType.replace("_", " ")}
                    </Badge>
                    <p className="text-xs text-slate-500">{flag.carrier}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
