"use client";

import { useEffect, useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { AlertTriangle, Users, TrendingUp, MapPin, RefreshCw, Upload } from "lucide-react";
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

export default function DashboardPage() {
  const [summary, setSummary] = useState<DangerSummary | null>(null);
  const [recentFlags, setRecentFlags] = useState<DangerFlag[]>([]);
  const [commissionSummary, setCommissionSummary] = useState<CommissionSummary | null>(null);
  const [progressSummary, setProgressSummary] = useState<ProgressSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [analyzing, setAnalyzing] = useState(false);

  const fetchData = async () => {
    try {
      const response = await fetch("/api/danger");
      const data = await response.json();
      setSummary(data.summary);
      setRecentFlags(data.flags.slice(0, 5));
      setCommissionSummary(data.commissionSummary);
      setProgressSummary(data.progressSummary);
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
      toast.success(data.message);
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
      <div className="flex h-full items-center justify-center">
        <RefreshCw className="h-8 w-8 animate-spin text-slate-400" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-slate-900">Dashboard</h1>
          <p className="text-slate-600">2025-2026 Renewal Season Overview</p>
        </div>
        <div className="flex gap-3">
          <Button variant="outline" onClick={runAnalysis} disabled={analyzing}>
            <RefreshCw className={`mr-2 h-4 w-4 ${analyzing ? "animate-spin" : ""}`} />
            {analyzing ? "Analyzing..." : "Run Analysis"}
          </Button>
          <Button asChild>
            <Link href="/upload">
              <Upload className="mr-2 h-4 w-4" />
              Upload Clients
            </Link>
          </Button>
        </div>
      </div>

      {/* Commission & Progress Cards */}
      {commissionSummary && progressSummary && (
        <div className="grid gap-4 md:grid-cols-2">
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

      {/* Stats Cards */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-slate-600">Total Clients</CardTitle>
            <Users className="h-4 w-4 text-slate-400" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{summary?.totalClients || 0}</div>
          </CardContent>
        </Card>
        <Card className="border-red-200 bg-red-50">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-red-600">Clients at Risk</CardTitle>
            <AlertTriangle className="h-4 w-4 text-red-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-red-700">{summary?.clientsAtRisk || 0}</div>
            <p className="text-xs text-red-600">
              {summary && summary.totalClients > 0
                ? `${((summary.clientsAtRisk / summary.totalClients) * 100).toFixed(0)}% of book`
                : "0%"}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-slate-600">Premium Hikes</CardTitle>
            <TrendingUp className="h-4 w-4 text-orange-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{summary?.byType.premiumHike || 0}</div>
            <p className="text-xs text-slate-500">&gt;20% increase</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-slate-600">Discontinued</CardTitle>
            <MapPin className="h-4 w-4 text-red-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{summary?.byType.discontinued || 0}</div>
            <p className="text-xs text-slate-500">Plans ending</p>
          </CardContent>
        </Card>
      </div>

      {/* Severity Breakdown */}
      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">High Severity</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center gap-2">
              <Badge variant="destructive">{summary?.bySeverity.high || 0}</Badge>
              <span className="text-sm text-slate-500">Urgent action needed</span>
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
              <span className="text-sm text-slate-500">Should review</span>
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
              <span className="text-sm text-slate-500">Minor concern</span>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Recent Danger Flags */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle>Recent Danger Flags</CardTitle>
              <CardDescription>Latest issues detected in your client book</CardDescription>
            </div>
            <Button variant="outline" asChild>
              <Link href="/danger-list">View All</Link>
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {recentFlags.length === 0 ? (
            <div className="py-8 text-center text-slate-500">
              <AlertTriangle className="mx-auto h-12 w-12 text-slate-300" />
              <p className="mt-2">No danger flags detected yet.</p>
              <p className="text-sm">Upload your client list to get started.</p>
            </div>
          ) : (
            <div className="space-y-4">
              {recentFlags.map((flag) => (
                <div
                  key={flag.id}
                  className="flex items-center justify-between rounded-lg border p-4"
                >
                  <div className="flex items-center gap-4">
                    <div
                      className={`rounded-full p-2 ${
                        flag.severity === 3
                          ? "bg-red-100"
                          : flag.severity === 2
                          ? "bg-orange-100"
                          : "bg-yellow-100"
                      }`}
                    >
                      <AlertTriangle
                        className={`h-4 w-4 ${
                          flag.severity === 3
                            ? "text-red-600"
                            : flag.severity === 2
                            ? "text-orange-600"
                            : "text-yellow-600"
                        }`}
                      />
                    </div>
                    <div>
                      <p className="font-medium">{flag.clientName}</p>
                      <p className="text-sm text-slate-500">{flag.description}</p>
                    </div>
                  </div>
                  <div className="text-right">
                    <Badge
                      variant={
                        flag.dangerType === "discontinued"
                          ? "destructive"
                          : flag.dangerType === "premium_hike"
                          ? "secondary"
                          : "outline"
                      }
                    >
                      {flag.dangerType.replace("_", " ")}
                    </Badge>
                    <p className="mt-1 text-xs text-slate-500">{flag.carrier}</p>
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
