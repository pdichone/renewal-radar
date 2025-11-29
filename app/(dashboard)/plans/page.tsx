"use client";

import { useEffect, useState, useCallback } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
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
import { FileText, RefreshCw, Search, TrendingUp, TrendingDown, Star } from "lucide-react";

interface Plan {
  id: string;
  externalId: string;
  planName: string;
  carrier: string;
  planType: string | null;
  metalLevel: string | null;
  monthlyPremium: string | null;
  previousYearPremium: string | null;
  premiumChangePercent: string | null;
  status: string;
  planYear: number;
  dataType: "ACA" | "MA";
  starRating: number | null;
  partCPremium: number | null;
  partDPremium: number | null;
}

// Available states with data
const STATES = [
  { code: "WA", name: "Washington" },
  { code: "ID", name: "Idaho" },
  { code: "OR", name: "Oregon" },
];

export default function PlansPage() {
  const [plans, setPlans] = useState<Plan[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [stateFilter, setStateFilter] = useState("WA");
  const [typeFilter, setTypeFilter] = useState("all");
  const [carrierFilter, setCarrierFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");

  const fetchPlans = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        state: stateFilter,
      });
      if (typeFilter !== "all") params.set("type", typeFilter);

      const response = await fetch(`/api/plans?${params}`);
      const data = await response.json();
      setPlans(Array.isArray(data) ? data : []);
    } catch (error) {
      console.error("Error fetching plans:", error);
      setPlans([]);
    } finally {
      setLoading(false);
    }
  }, [stateFilter, typeFilter]);

  useEffect(() => {
    fetchPlans();
  }, [fetchPlans]);

  // Get unique carriers from current plans
  const uniqueCarriers = [...new Set(plans.map((p) => p.carrier))].sort();

  // Count by type
  const acaCount = plans.filter((p) => p.dataType === "ACA").length;
  const maCount = plans.filter((p) => p.dataType === "MA").length;

  const filteredPlans = plans.filter((plan) => {
    const matchesSearch =
      !search ||
      plan.planName.toLowerCase().includes(search.toLowerCase());
    const matchesCarrier =
      carrierFilter === "all" || plan.carrier === carrierFilter;
    const matchesStatus =
      statusFilter === "all" || plan.status === statusFilter;
    return matchesSearch && matchesCarrier && matchesStatus;
  });

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "active":
        return <Badge className="bg-green-100 text-green-700">Active</Badge>;
      case "discontinued":
        return <Badge variant="destructive">Discontinued</Badge>;
      case "suspended":
        return <Badge className="bg-orange-100 text-orange-700">Suspended</Badge>;
      default:
        return <Badge variant="secondary">{status}</Badge>;
    }
  };

  const getMetalBadge = (metal: string | null) => {
    if (!metal) return null;
    const colors: Record<string, string> = {
      Bronze: "bg-amber-100 text-amber-700",
      Silver: "bg-slate-200 text-slate-700",
      Gold: "bg-yellow-100 text-yellow-700",
      Platinum: "bg-blue-100 text-blue-700",
    };
    return (
      <Badge className={colors[metal] || "bg-slate-100"}>
        {metal}
      </Badge>
    );
  };

  const getPremiumChange = (change: string | null) => {
    if (!change) return null;
    const value = parseFloat(change);
    if (value > 20) {
      return (
        <span className="flex items-center gap-1 text-red-600 font-medium">
          <TrendingUp className="h-4 w-4" />
          +{value.toFixed(1)}%
        </span>
      );
    } else if (value > 0) {
      return (
        <span className="flex items-center gap-1 text-orange-600">
          <TrendingUp className="h-4 w-4" />
          +{value.toFixed(1)}%
        </span>
      );
    } else if (value < 0) {
      return (
        <span className="flex items-center gap-1 text-green-600">
          <TrendingDown className="h-4 w-4" />
          {value.toFixed(1)}%
        </span>
      );
    }
    return <span className="text-slate-500">0%</span>;
  };

  if (loading) {
    return (
      <div className="flex h-full items-center justify-center">
        <RefreshCw className="h-8 w-8 animate-spin text-slate-400" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold text-slate-900">Plan Library</h1>
        <p className="text-slate-600">
          {plans.length} plans ({acaCount} ACA, {maCount} Medicare) in {stateFilter}
        </p>
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="pt-6">
          <div className="flex flex-wrap gap-4">
            <div className="flex-1 min-w-[200px]">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <Input
                  placeholder="Search plans..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="pl-9"
                />
              </div>
            </div>
            <Select value={stateFilter} onValueChange={setStateFilter}>
              <SelectTrigger className="w-[150px]">
                <SelectValue placeholder="State" />
              </SelectTrigger>
              <SelectContent>
                {STATES.map((state) => (
                  <SelectItem key={state.code} value={state.code}>
                    {state.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={typeFilter} onValueChange={setTypeFilter}>
              <SelectTrigger className="w-[160px]">
                <SelectValue placeholder="Plan Type" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Types</SelectItem>
                <SelectItem value="ACA">ACA (Under 65)</SelectItem>
                <SelectItem value="MA">Medicare (65+)</SelectItem>
              </SelectContent>
            </Select>
            <Select value={carrierFilter} onValueChange={setCarrierFilter}>
              <SelectTrigger className="w-[200px]">
                <SelectValue placeholder="Carrier" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Carriers</SelectItem>
                {uniqueCarriers.map((carrier) => (
                  <SelectItem key={carrier} value={carrier}>
                    {carrier}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="w-[150px]">
                <SelectValue placeholder="Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Status</SelectItem>
                <SelectItem value="active">Active</SelectItem>
                <SelectItem value="discontinued">Discontinued</SelectItem>
                <SelectItem value="sanctioned">Sanctioned</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      {/* Plan List */}
      <Card>
        <CardHeader>
          <CardTitle>Health Insurance Plans</CardTitle>
          <CardDescription>
            ACA Marketplace (2025) and Medicare Advantage (2026) plans for {stateFilter}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {filteredPlans.length === 0 ? (
            <div className="py-12 text-center">
              <FileText className="mx-auto h-12 w-12 text-slate-300" />
              <p className="mt-4 text-slate-600">No plans found</p>
              <p className="text-sm text-slate-500">
                Try adjusting your filters
              </p>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Plan Name</TableHead>
                  <TableHead>Carrier</TableHead>
                  <TableHead>Category</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Level/Rating</TableHead>
                  <TableHead>Premium</TableHead>
                  <TableHead>Change</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredPlans.map((plan, index) => (
                  <TableRow key={`${plan.id}-${index}`}>
                    <TableCell>
                      <p className="font-medium max-w-[250px] truncate">
                        {plan.planName}
                      </p>
                      <p className="text-xs text-slate-500">{plan.externalId}</p>
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline" className="capitalize text-xs">
                        {plan.carrier}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      {plan.dataType === "ACA" ? (
                        <Badge className="bg-blue-100 text-blue-700">ACA</Badge>
                      ) : (
                        <Badge className="bg-purple-100 text-purple-700">Medicare</Badge>
                      )}
                    </TableCell>
                    <TableCell>{plan.planType || "-"}</TableCell>
                    <TableCell>
                      {plan.dataType === "ACA" ? (
                        getMetalBadge(plan.metalLevel)
                      ) : plan.starRating ? (
                        <span className="flex items-center gap-1">
                          <Star className="h-4 w-4 fill-yellow-400 text-yellow-400" />
                          {plan.starRating.toFixed(1)}
                        </span>
                      ) : (
                        "-"
                      )}
                    </TableCell>
                    <TableCell>
                      {plan.monthlyPremium
                        ? `$${parseFloat(plan.monthlyPremium).toFixed(2)}`
                        : "-"}
                    </TableCell>
                    <TableCell>
                      {getPremiumChange(plan.premiumChangePercent)}
                    </TableCell>
                    <TableCell>{getStatusBadge(plan.status)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
