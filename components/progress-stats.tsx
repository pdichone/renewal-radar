"use client";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { CheckCircle2, Clock, Users, TrendingUp } from "lucide-react";

interface ProgressSummary {
  total: number;
  open: number;
  contacted: number;
  enrolled: number;
  declined: number;
  deferred: number;
  followUpsDueToday: number;
}

interface ProgressStatsProps {
  progressSummary: ProgressSummary;
  revenueSaved: number;
}

const formatCurrency = (amount: number): string => {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount);
};

export function ProgressStats({ progressSummary, revenueSaved }: ProgressStatsProps) {
  const { total, open, contacted, enrolled, followUpsDueToday } = progressSummary;

  // Calculate progress percentage (contacted + enrolled + declined = "acted on")
  const actedOn = contacted + enrolled + progressSummary.declined + progressSummary.deferred;
  const progressPercent = total > 0 ? Math.round((actedOn / total) * 100) : 0;

  // Milestone messages
  const getMilestoneMessage = (): string | null => {
    if (progressPercent >= 100) return "All clients contacted!";
    if (progressPercent >= 75) return "Almost there! 75%+ contacted";
    if (progressPercent >= 50) return "Halfway there!";
    if (progressPercent >= 25) return "Great start! Keep going";
    return null;
  };

  const milestone = getMilestoneMessage();

  return (
    <Card className="border-2 border-blue-200 bg-gradient-to-br from-blue-50 to-indigo-50">
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-blue-800">
          <TrendingUp className="h-5 w-5" />
          Your AEP Progress
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="space-y-4">
          {/* Progress bar */}
          <div>
            <div className="flex justify-between text-sm mb-2">
              <span className="text-slate-600">
                Contacted: <span className="font-semibold">{actedOn}</span> / {total} clients
              </span>
              <span className="font-semibold text-blue-700">{progressPercent}%</span>
            </div>
            <Progress value={progressPercent} className="h-3" />
            {milestone && (
              <p className="text-xs text-blue-600 mt-1 font-medium">{milestone}</p>
            )}
          </div>

          {/* Stats grid */}
          <div className="grid grid-cols-2 gap-3 pt-2">
            {/* Enrolled */}
            <div className="bg-green-100 rounded-lg px-3 py-2">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-green-600" />
                <span className="text-sm text-green-700">Enrolled</span>
              </div>
              <p className="text-xl font-bold text-green-700 mt-1">
                {enrolled}
              </p>
            </div>

            {/* Revenue Saved */}
            <div className="bg-emerald-100 rounded-lg px-3 py-2">
              <div className="flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-emerald-600" />
                <span className="text-sm text-emerald-700">Saved</span>
              </div>
              <p className="text-xl font-bold text-emerald-700 mt-1">
                {formatCurrency(revenueSaved)}
              </p>
            </div>

            {/* Still Open */}
            <div className="bg-yellow-100 rounded-lg px-3 py-2">
              <div className="flex items-center gap-2">
                <Users className="h-4 w-4 text-yellow-600" />
                <span className="text-sm text-yellow-700">Still Open</span>
              </div>
              <p className="text-xl font-bold text-yellow-700 mt-1">
                {open}
              </p>
            </div>

            {/* Follow-ups Due */}
            <div className={`rounded-lg px-3 py-2 ${followUpsDueToday > 0 ? "bg-red-100" : "bg-slate-100"}`}>
              <div className="flex items-center gap-2">
                <Clock className={`h-4 w-4 ${followUpsDueToday > 0 ? "text-red-600" : "text-slate-600"}`} />
                <span className={`text-sm ${followUpsDueToday > 0 ? "text-red-700" : "text-slate-700"}`}>
                  Due Today
                </span>
              </div>
              <p className={`text-xl font-bold mt-1 ${followUpsDueToday > 0 ? "text-red-700" : "text-slate-700"}`}>
                {followUpsDueToday}
              </p>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
