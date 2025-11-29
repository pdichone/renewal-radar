"use client";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { DollarSign, TrendingDown, AlertTriangle } from "lucide-react";

interface CommissionSummary {
  totalAtRisk: number;
  totalSaved: number;
  byPriority: {
    urgent: number;
    high: number;
    medium: number;
    low: number;
  };
  byStatus: {
    open: number;
    contacted: number;
    enrolled: number;
    declined: number;
    deferred: number;
  };
}

interface CommissionDashboardProps {
  commissionSummary: CommissionSummary;
  totalClients: number;
}

const formatCurrency = (amount: number): string => {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount);
};

export function CommissionDashboard({ commissionSummary, totalClients }: CommissionDashboardProps) {
  const { totalAtRisk, totalSaved, byPriority } = commissionSummary;

  // Count clients by priority (rough estimate based on commission / avg commission)
  const avgCommission = 500; // rough average
  const urgentClients = Math.round(byPriority.urgent / avgCommission) || 0;
  const highClients = Math.round(byPriority.high / avgCommission) || 0;
  const mediumClients = Math.round(byPriority.medium / avgCommission) || 0;

  return (
    <Card className="border-2 border-green-200 bg-gradient-to-br from-green-50 to-emerald-50">
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-green-800">
          <DollarSign className="h-5 w-5" />
          Commission At Risk
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="space-y-4">
          {/* Hero number */}
          <div className="text-center py-2">
            <p className="text-4xl font-bold text-green-700">
              {formatCurrency(totalAtRisk)}
            </p>
            <p className="text-sm text-green-600 mt-1">
              total at risk from {totalClients} clients
            </p>
          </div>

          {/* Priority breakdown */}
          <div className="space-y-2 pt-2 border-t border-green-200">
            {byPriority.urgent > 0 && (
              <div className="flex items-center justify-between text-sm">
                <span className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-red-500"></span>
                  <span className="text-slate-700">URGENT</span>
                </span>
                <span className="font-semibold text-red-600">
                  {formatCurrency(byPriority.urgent)}
                  {urgentClients > 0 && (
                    <span className="text-slate-500 font-normal ml-1">
                      ({urgentClients} clients)
                    </span>
                  )}
                </span>
              </div>
            )}
            {byPriority.high > 0 && (
              <div className="flex items-center justify-between text-sm">
                <span className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-orange-500"></span>
                  <span className="text-slate-700">HIGH</span>
                </span>
                <span className="font-semibold text-orange-600">
                  {formatCurrency(byPriority.high)}
                  {highClients > 0 && (
                    <span className="text-slate-500 font-normal ml-1">
                      ({highClients} clients)
                    </span>
                  )}
                </span>
              </div>
            )}
            {byPriority.medium > 0 && (
              <div className="flex items-center justify-between text-sm">
                <span className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-yellow-500"></span>
                  <span className="text-slate-700">MEDIUM</span>
                </span>
                <span className="font-semibold text-yellow-600">
                  {formatCurrency(byPriority.medium)}
                  {mediumClients > 0 && (
                    <span className="text-slate-500 font-normal ml-1">
                      ({mediumClients} clients)
                    </span>
                  )}
                </span>
              </div>
            )}
          </div>

          {/* Saved indicator */}
          {totalSaved > 0 && (
            <div className="pt-2 border-t border-green-200">
              <div className="flex items-center justify-between text-sm bg-green-100 rounded-lg px-3 py-2">
                <span className="flex items-center gap-2 text-green-700">
                  <TrendingDown className="h-4 w-4" />
                  Revenue Secured
                </span>
                <span className="font-bold text-green-700">
                  {formatCurrency(totalSaved)}
                </span>
              </div>
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
