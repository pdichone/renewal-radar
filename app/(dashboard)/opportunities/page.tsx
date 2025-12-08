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
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Separator } from "@/components/ui/separator";
import {
  Target,
  RefreshCw,
  Search,
  TrendingUp,
  Users,
  Building2,
  MapPin,
  Star,
  DollarSign,
  FileText,
  Megaphone,
  Phone,
  ArrowRight,
  Flame,
  Thermometer,
  Copy,
  Check,
} from "lucide-react";
import { toast } from "sonner";
import type {
  MarketOpportunity,
  OpportunitySummary,
  AlternativeCarrier,
  ZipTarget,
} from "@/types/opportunities";
import { generateMailerContent, generateAdCopy, generateTalkingPoints } from "@/lib/marketing/templates";

export default function OpportunitiesPage() {
  const [opportunities, setOpportunities] = useState<MarketOpportunity[]>([]);
  const [summary, setSummary] = useState<OpportunitySummary | null>(null);
  const [loading, setLoading] = useState(true);

  // Drawer state
  const [selectedOpportunity, setSelectedOpportunity] = useState<MarketOpportunity | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [copiedField, setCopiedField] = useState<string | null>(null);

  // Filters
  const [search, setSearch] = useState("");
  const [stateFilter, setStateFilter] = useState("all");
  const [sortBy, setSortBy] = useState<"score" | "plans">("score");

  const fetchData = async () => {
    setLoading(true);
    try {
      const response = await fetch("/api/opportunities?states=WA,ID,OR");
      const data = await response.json();
      setOpportunities(data.opportunities || []);
      setSummary(data.summary || null);
    } catch (error) {
      console.error("Error fetching opportunities:", error);
      toast.error("Failed to load opportunities");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  // Filter and sort opportunities
  const filteredOpportunities = opportunities
    .filter((opp) => {
      const matchesSearch =
        !search ||
        opp.county.toLowerCase().includes(search.toLowerCase()) ||
        opp.exitingCarriers.some((c) =>
          c.carrier.toLowerCase().includes(search.toLowerCase())
        );
      const matchesState = stateFilter === "all" || opp.state === stateFilter;
      return matchesSearch && matchesState;
    })
    .sort((a, b) => {
      if (sortBy === "score") return b.opportunityScore - a.opportunityScore;
      return b.totalTerminatedPlans - a.totalTerminatedPlans;
    });

  const openOpportunityDrawer = (opp: MarketOpportunity) => {
    setSelectedOpportunity(opp);
    setDrawerOpen(true);
  };

  const copyToClipboard = async (text: string, field: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedField(field);
    toast.success("Copied to clipboard");
    setTimeout(() => setCopiedField(null), 2000);
  };

  const getOpportunityBadge = (score: number) => {
    if (score >= 70) {
      return (
        <Badge className="bg-red-600 text-white">
          <Flame className="h-3 w-3 mr-1" />
          HOT
        </Badge>
      );
    }
    if (score >= 50) {
      return (
        <Badge className="bg-orange-500 text-white">
          <Thermometer className="h-3 w-3 mr-1" />
          WARM
        </Badge>
      );
    }
    if (score >= 30) {
      return <Badge variant="secondary">MODERATE</Badge>;
    }
    return <Badge variant="outline">LOW</Badge>;
  };

  const renderStars = (rating: number | null) => {
    if (!rating) return <span className="text-slate-400">N/A</span>;
    return (
      <span className="flex items-center gap-1">
        <Star className="h-3 w-3 text-yellow-500 fill-yellow-500" />
        {rating.toFixed(1)}
      </span>
    );
  };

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
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 flex items-center gap-2">
            <Target className="h-6 w-6 sm:h-8 sm:w-8 text-purple-600" />
            Market Opportunities
          </h1>
          <p className="text-sm sm:text-base text-slate-600">
            Find new business when carriers exit counties
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={fetchData} className="w-full sm:w-auto">
          <RefreshCw className="mr-2 h-4 w-4" />
          Refresh
        </Button>
      </div>

      {/* Summary Cards - scrollable on mobile */}
      <div className="grid gap-3 sm:gap-4 grid-cols-2 sm:grid-cols-3 lg:grid-cols-5">
        <Card className="border-red-200 bg-red-50 col-span-2 sm:col-span-1">
          <CardHeader className="pb-1 sm:pb-2 p-3 sm:p-6">
            <CardTitle className="text-xs sm:text-sm font-medium text-red-700">
              Orphaned Members
            </CardTitle>
          </CardHeader>
          <CardContent className="p-3 sm:p-6 pt-0">
            <p className="text-2xl sm:text-3xl font-bold text-red-700">
              {summary?.totalOrphanedMembers?.toLocaleString() || "—"}
            </p>
            <p className="text-xs text-red-600 hidden sm:block">People needing new plans</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-1 sm:pb-2 p-3 sm:p-6">
            <CardTitle className="text-xs sm:text-sm font-medium text-slate-600">
              <span className="hidden sm:inline">Total </span>Opportunities
            </CardTitle>
          </CardHeader>
          <CardContent className="p-3 sm:p-6 pt-0">
            <p className="text-2xl sm:text-3xl font-bold text-purple-600">
              {summary?.totalOpportunities || 0}
            </p>
            <p className="text-xs text-slate-500 hidden sm:block">Counties with plan changes</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-1 sm:pb-2 p-3 sm:p-6">
            <CardTitle className="text-xs sm:text-sm font-medium text-slate-600">
              <span className="hidden sm:inline">Terminated </span>Plans
            </CardTitle>
          </CardHeader>
          <CardContent className="p-3 sm:p-6 pt-0">
            <p className="text-2xl sm:text-3xl font-bold text-red-600">
              {summary?.totalTerminatedPlans || 0}
            </p>
            <p className="text-xs text-slate-500 hidden sm:block">Plans being discontinued</p>
          </CardContent>
        </Card>

        <Card className="hidden sm:block">
          <CardHeader className="pb-1 sm:pb-2 p-3 sm:p-6">
            <CardTitle className="text-xs sm:text-sm font-medium text-slate-600">
              Affected Carriers
            </CardTitle>
          </CardHeader>
          <CardContent className="p-3 sm:p-6 pt-0">
            <p className="text-2xl sm:text-3xl font-bold text-orange-600">
              {summary?.totalAffectedCarriers || 0}
            </p>
            <p className="text-xs text-slate-500 hidden sm:block">Carriers exiting markets</p>
          </CardContent>
        </Card>

        <Card className="border-purple-200 bg-purple-50 hidden lg:block">
          <CardHeader className="pb-1 sm:pb-2 p-3 sm:p-6">
            <CardTitle className="text-xs sm:text-sm font-medium text-purple-700">
              Hot Opportunities
            </CardTitle>
          </CardHeader>
          <CardContent className="p-3 sm:p-6 pt-0">
            <p className="text-2xl sm:text-3xl font-bold text-purple-700">
              {opportunities.filter((o) => o.opportunityScore >= 70).length}
            </p>
            <p className="text-xs text-purple-600 hidden sm:block">Score 70+</p>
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
                  placeholder="Search counties or carriers..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="pl-9"
                />
              </div>
            </div>
            <Select value={stateFilter} onValueChange={setStateFilter}>
              <SelectTrigger className="w-full sm:w-[130px]">
                <SelectValue placeholder="State" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All States</SelectItem>
                <SelectItem value="WA">Washington</SelectItem>
                <SelectItem value="ID">Idaho</SelectItem>
                <SelectItem value="OR">Oregon</SelectItem>
              </SelectContent>
            </Select>
            <Select value={sortBy} onValueChange={(v) => setSortBy(v as "score" | "plans")}>
              <SelectTrigger className="w-full sm:w-[160px]">
                <SelectValue placeholder="Sort by" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="score">Score</SelectItem>
                <SelectItem value="plans">Terminated Plans</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      {/* Opportunities List */}
      <div className="grid gap-3 sm:gap-4">
        {filteredOpportunities.length === 0 ? (
          <Card>
            <CardContent className="py-8 sm:py-12 text-center">
              <Target className="mx-auto h-10 w-10 sm:h-12 sm:w-12 text-slate-300" />
              <p className="mt-4 text-sm sm:text-base text-slate-600">No opportunities found</p>
              <p className="text-xs sm:text-sm text-slate-500">
                Try adjusting your filters or check back later
              </p>
            </CardContent>
          </Card>
        ) : (
          filteredOpportunities.map((opp) => (
            <Card
              key={opp.id}
              className={`cursor-pointer transition-all hover:shadow-md ${
                opp.opportunityScore >= 70
                  ? "border-red-200 bg-red-50/30"
                  : opp.opportunityScore >= 50
                  ? "border-orange-200 bg-orange-50/30"
                  : ""
              }`}
              onClick={() => openOpportunityDrawer(opp)}
            >
              <CardContent className="p-4 sm:pt-6">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex-1 min-w-0">
                    {/* Header - mobile optimized */}
                    <div className="flex flex-wrap items-center gap-2 mb-3">
                      <h3 className="text-base sm:text-lg font-semibold text-slate-900">
                        {opp.county}, {opp.state}
                      </h3>
                      {getOpportunityBadge(opp.opportunityScore)}
                      <span className="text-xs sm:text-sm text-slate-500">
                        Score: {opp.opportunityScore}
                      </span>
                    </div>

                    {/* Stats grid - responsive */}
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2 sm:gap-4">
                      <div className="bg-red-50 rounded-lg p-2 border border-red-200">
                        <p className="text-xs text-red-600">Orphaned</p>
                        <p className="font-bold text-red-700 text-sm sm:text-lg">
                          {opp.estimatedOrphanedMembers?.toLocaleString() || "—"}
                        </p>
                      </div>
                      <div className="p-2">
                        <p className="text-xs text-slate-500">Exiting</p>
                        <p className="font-medium text-sm truncate">
                          {opp.exitingCarriers.map((c) => c.carrier).slice(0, 2).join(", ")}
                          {opp.exitingCarriers.length > 2 && ` +${opp.exitingCarriers.length - 2}`}
                        </p>
                      </div>
                      <div className="p-2">
                        <p className="text-xs text-slate-500">Terminated</p>
                        <p className="font-medium text-sm text-red-600">
                          {opp.totalTerminatedPlans} plans
                        </p>
                      </div>
                      <div className="p-2 hidden sm:block">
                        <p className="text-xs text-slate-500">Alternatives</p>
                        <p className="font-medium text-sm text-green-600">
                          {opp.totalAlternativePlans} plans
                        </p>
                      </div>
                      <div className="p-2 hidden lg:block">
                        <p className="text-xs text-slate-500">Savings</p>
                        <p className="font-medium text-sm">
                          {opp.premiumSavingsOpportunity
                            ? `$${Math.abs(opp.premiumSavingsOpportunity).toFixed(0)}/mo`
                            : "N/A"}
                        </p>
                      </div>
                    </div>
                  </div>
                  <ArrowRight className="h-5 w-5 text-slate-400 flex-shrink-0" />
                </div>
              </CardContent>
            </Card>
          ))
        )}
      </div>

      {/* Opportunity Detail Drawer */}
      <Sheet open={drawerOpen} onOpenChange={setDrawerOpen}>
        <SheetContent className="w-full sm:max-w-xl overflow-y-auto">
          {selectedOpportunity && (
            <>
              <SheetHeader className="space-y-4">
                <div className="flex items-start justify-between">
                  <div>
                    <SheetTitle className="text-2xl flex items-center gap-2">
                      <MapPin className="h-6 w-6 text-purple-600" />
                      {selectedOpportunity.county}, {selectedOpportunity.state}
                    </SheetTitle>
                    <SheetDescription className="mt-2">
                      Market opportunity detected {new Date(selectedOpportunity.detectedAt).toLocaleDateString()}
                    </SheetDescription>
                  </div>
                  {getOpportunityBadge(selectedOpportunity.opportunityScore)}
                </div>
              </SheetHeader>

              <div className="mt-6 space-y-6">
                {/* Orphaned Members Highlight */}
                {selectedOpportunity.estimatedOrphanedMembers && (
                  <div className="p-4 bg-red-100 rounded-lg border-2 border-red-300">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-sm font-medium text-red-700">Orphaned Members in This County</p>
                        <p className="text-3xl font-bold text-red-800">
                          {selectedOpportunity.estimatedOrphanedMembers.toLocaleString()}
                        </p>
                        <p className="text-xs text-red-600 mt-1">
                          People who need to find new plans
                        </p>
                      </div>
                      <Users className="h-12 w-12 text-red-300" />
                    </div>
                  </div>
                )}

                {/* Score Breakdown */}
                <div>
                  <h3 className="text-sm font-semibold text-slate-500 uppercase tracking-wide mb-3">
                    Opportunity Score
                  </h3>
                  <div className="flex items-center gap-4">
                    <div className="text-4xl font-bold text-purple-600">
                      {selectedOpportunity.opportunityScore}
                    </div>
                    <div className="flex-1">
                      <div className="h-3 bg-slate-200 rounded-full overflow-hidden">
                        <div
                          className={`h-full transition-all ${
                            selectedOpportunity.opportunityScore >= 70
                              ? "bg-red-500"
                              : selectedOpportunity.opportunityScore >= 50
                              ? "bg-orange-500"
                              : "bg-blue-500"
                          }`}
                          style={{ width: `${selectedOpportunity.opportunityScore}%` }}
                        />
                      </div>
                    </div>
                  </div>
                </div>

                <Separator />

                {/* Exiting Carriers */}
                <div>
                  <h3 className="text-sm font-semibold text-slate-500 uppercase tracking-wide mb-3 flex items-center gap-2">
                    <Building2 className="h-4 w-4" />
                    Carriers Exiting This County
                  </h3>
                  <div className="space-y-2">
                    {selectedOpportunity.exitingCarriers.map((carrier, i) => (
                      <div
                        key={i}
                        className="flex items-center justify-between p-3 bg-red-50 rounded-lg border border-red-200"
                      >
                        <div>
                          <span className="font-medium text-red-800">{carrier.carrier}</span>
                          {carrier.estimatedMembers && (
                            <p className="text-xs text-red-600">
                              ~{carrier.estimatedMembers.toLocaleString()} members affected
                            </p>
                          )}
                        </div>
                        <Badge variant="destructive">{carrier.planCount} plans</Badge>
                      </div>
                    ))}
                  </div>
                </div>

                <Separator />

                {/* Alternative Carriers */}
                <div>
                  <h3 className="text-sm font-semibold text-slate-500 uppercase tracking-wide mb-3 flex items-center gap-2">
                    <TrendingUp className="h-4 w-4 text-green-600" />
                    Alternative Carriers Available
                  </h3>
                  <div className="space-y-3">
                    {selectedOpportunity.alternativeCarriers.slice(0, 5).map((carrier, i) => (
                      <div
                        key={i}
                        className="p-3 bg-green-50 rounded-lg border border-green-200"
                      >
                        <div className="flex items-center justify-between mb-2">
                          <span className="font-medium text-green-800">{carrier.carrier}</span>
                          <Badge variant="secondary">{carrier.planCount} plans</Badge>
                        </div>
                        <div className="flex gap-4 text-sm text-slate-600">
                          <span className="flex items-center gap-1">
                            <Star className="h-3 w-3 text-yellow-500" />
                            {carrier.avgStarRating?.toFixed(1) || "N/A"}
                          </span>
                          <span className="flex items-center gap-1">
                            <DollarSign className="h-3 w-3" />
                            ${carrier.avgPremium?.toFixed(0) || "N/A"}/mo avg
                          </span>
                          <span>{carrier.planTypes.join(", ")}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <Separator />

                {/* ZIP Code Targeting */}
                {selectedOpportunity.topZips && selectedOpportunity.topZips.length > 0 && (
                  <>
                    <div>
                      <h3 className="text-sm font-semibold text-slate-500 uppercase tracking-wide mb-3 flex items-center gap-2">
                        <MapPin className="h-4 w-4 text-blue-600" />
                        Target ZIP Codes for Mailers
                      </h3>
                      <p className="text-xs text-slate-500 mb-3">
                        Top ZIPs by estimated affected members in {selectedOpportunity.county}
                      </p>
                      <div className="space-y-2">
                        {selectedOpportunity.topZips.map((zip, i) => (
                          <div
                            key={zip.zip}
                            className="flex items-center justify-between p-3 bg-blue-50 rounded-lg border border-blue-200"
                          >
                            <div className="flex items-center gap-3">
                              <span className="text-sm font-mono bg-blue-100 px-2 py-1 rounded text-blue-800">
                                {zip.zip}
                              </span>
                              <span className="text-sm text-slate-600">{zip.city}</span>
                            </div>
                            <div className="text-right">
                              <span className="text-sm font-semibold text-blue-700">
                                ~{zip.estimatedEnrollment.toLocaleString()}
                              </span>
                              <span className="text-xs text-slate-500 ml-1">members</span>
                            </div>
                          </div>
                        ))}
                      </div>
                      <div className="flex gap-2 mt-3">
                        <Button
                          size="sm"
                          variant="outline"
                          className="flex-1"
                          onClick={() => {
                            const zipList = selectedOpportunity.topZips!.map((z) => z.zip).join(", ");
                            copyToClipboard(zipList, "zips");
                          }}
                        >
                          {copiedField === "zips" ? (
                            <Check className="h-4 w-4 mr-2 text-green-600" />
                          ) : (
                            <Copy className="h-4 w-4 mr-2" />
                          )}
                          Copy ZIP List
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          className="flex-1"
                          onClick={() => {
                            const csvContent = [
                              "ZIP,City,Estimated Members",
                              ...selectedOpportunity.topZips!.map(
                                (z) => `${z.zip},${z.city},${z.estimatedEnrollment}`
                              ),
                            ].join("\n");
                            copyToClipboard(csvContent, "zipcsv");
                          }}
                        >
                          {copiedField === "zipcsv" ? (
                            <Check className="h-4 w-4 mr-2 text-green-600" />
                          ) : (
                            <FileText className="h-4 w-4 mr-2" />
                          )}
                          Copy as CSV
                        </Button>
                      </div>
                    </div>
                    <Separator />
                  </>
                )}

                {/* Marketing Assets */}
                <div>
                  <h3 className="text-sm font-semibold text-slate-500 uppercase tracking-wide mb-3 flex items-center gap-2">
                    <Megaphone className="h-4 w-4 text-purple-600" />
                    Marketing Assets
                  </h3>

                  {/* Mailer Template */}
                  <div className="space-y-3">
                    <div className="p-4 bg-slate-50 rounded-lg border">
                      <div className="flex items-center justify-between mb-2">
                        <span className="font-medium flex items-center gap-2">
                          <FileText className="h-4 w-4" />
                          Mailer Headline
                        </span>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => {
                            const mailer = generateMailerContent(selectedOpportunity);
                            copyToClipboard(mailer.headline, "mailer");
                          }}
                        >
                          {copiedField === "mailer" ? (
                            <Check className="h-4 w-4 text-green-600" />
                          ) : (
                            <Copy className="h-4 w-4" />
                          )}
                        </Button>
                      </div>
                      <p className="text-sm text-slate-700">
                        {generateMailerContent(selectedOpportunity).headline}
                      </p>
                    </div>

                    {/* Facebook Ad */}
                    <div className="p-4 bg-blue-50 rounded-lg border border-blue-200">
                      <div className="flex items-center justify-between mb-2">
                        <span className="font-medium flex items-center gap-2">
                          <Megaphone className="h-4 w-4 text-blue-600" />
                          Facebook Ad Copy
                        </span>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => {
                            const ad = generateAdCopy(selectedOpportunity, "facebook");
                            copyToClipboard(`${ad.headline}\n\n${ad.primaryText}`, "facebook");
                          }}
                        >
                          {copiedField === "facebook" ? (
                            <Check className="h-4 w-4 text-green-600" />
                          ) : (
                            <Copy className="h-4 w-4" />
                          )}
                        </Button>
                      </div>
                      <p className="text-sm font-medium text-blue-800">
                        {generateAdCopy(selectedOpportunity, "facebook").headline}
                      </p>
                      <p className="text-sm text-blue-700 mt-1">
                        {generateAdCopy(selectedOpportunity, "facebook").primaryText}
                      </p>
                    </div>

                    {/* Talking Points */}
                    <div className="p-4 bg-purple-50 rounded-lg border border-purple-200">
                      <div className="flex items-center justify-between mb-2">
                        <span className="font-medium flex items-center gap-2">
                          <Phone className="h-4 w-4 text-purple-600" />
                          Call Script Points
                        </span>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => {
                            const points = generateTalkingPoints(selectedOpportunity);
                            copyToClipboard(points.map((p) => `• ${p.point}`).join("\n"), "talking");
                          }}
                        >
                          {copiedField === "talking" ? (
                            <Check className="h-4 w-4 text-green-600" />
                          ) : (
                            <Copy className="h-4 w-4" />
                          )}
                        </Button>
                      </div>
                      <ul className="text-sm text-purple-700 space-y-1">
                        {generateTalkingPoints(selectedOpportunity).slice(0, 3).map((point, i) => (
                          <li key={i}>• {point.point}</li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </div>

                {/* Terminated Plans List */}
                <Separator />
                <div>
                  <h3 className="text-sm font-semibold text-slate-500 uppercase tracking-wide mb-3">
                    Terminated Plans ({selectedOpportunity.totalTerminatedPlans})
                  </h3>
                  <div className="space-y-2 max-h-64 overflow-y-auto">
                    {selectedOpportunity.terminatedPlans.slice(0, 15).map((plan, i) => (
                      <div
                        key={i}
                        className="text-sm p-3 bg-slate-50 rounded border"
                      >
                        <div className="flex justify-between items-start">
                          <span className="truncate flex-1 font-medium">{plan.planName}</span>
                          {plan.estimatedMembers && (
                            <Badge variant="outline" className="ml-2 text-red-600 border-red-300">
                              {plan.estimatedMembers.toLocaleString()} members
                            </Badge>
                          )}
                        </div>
                        <div className="flex justify-between items-center mt-1">
                          <span className="text-xs text-slate-500">{plan.carrier}</span>
                          <span className="text-xs text-slate-400">{plan.planType}</span>
                        </div>
                      </div>
                    ))}
                    {selectedOpportunity.terminatedPlans.length > 15 && (
                      <p className="text-sm text-slate-500 text-center py-2">
                        +{selectedOpportunity.terminatedPlans.length - 15} more plans
                      </p>
                    )}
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
