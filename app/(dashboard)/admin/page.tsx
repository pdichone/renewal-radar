"use client";

import { useState, useEffect, useCallback } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Separator } from "@/components/ui/separator";
import {
  Database,
  Upload,
  RefreshCw,
  CheckCircle,
  XCircle,
  Clock,
  FileText,
  Users,
  ArrowRightLeft,
  MapPin,
  ExternalLink,
  Loader2,
  AlertTriangle,
} from "lucide-react";
import { toast } from "sonner";

interface DataStatus {
  landscape: {
    lastUpdated: string | null;
    planCounts: { wa: number; id: number; or: number } | null;
  };
  crosswalk: {
    lastUpdated: string | null;
    totalEntries: number | null;
    actionableEntries: number | null;
  };
  enrollment: {
    lastUpdated: string | null;
    monthYear: string | null;
  };
  metadata: {
    lastUpdated: string | null;
  };
}

interface UploadState {
  file: File | null;
  uploading: boolean;
  progress: string;
  result: { success: boolean; message: string; details?: string } | null;
}

const CMS_LINKS = {
  landscape: "https://www.cms.gov/medicare/coverage/prescription-drug-coverage",
  crosswalk: "https://www.cms.gov/data-research/statistics-trends-and-reports/medicare-advantagepart-d-contract-and-enrollment-data/plan-crosswalks",
  enrollment: "https://www.cms.gov/data-research/statistics-trends-and-reports/medicare-advantagepart-d-contract-and-enrollment-data/monthly-enrollment-contract/plan/state/county",
};

export default function AdminPage() {
  const [status, setStatus] = useState<DataStatus | null>(null);
  const [loading, setLoading] = useState(true);

  const [landscapeUpload, setLandscapeUpload] = useState<UploadState>({
    file: null,
    uploading: false,
    progress: "",
    result: null,
  });

  const [crosswalkUpload, setCrosswalkUpload] = useState<UploadState>({
    file: null,
    uploading: false,
    progress: "",
    result: null,
  });

  const [enrollmentUpload, setEnrollmentUpload] = useState<UploadState>({
    file: null,
    uploading: false,
    progress: "",
    result: null,
  });

  const fetchStatus = useCallback(async () => {
    try {
      const response = await fetch("/api/admin/data-status");
      if (response.ok) {
        const data = await response.json();
        setStatus(data);
      }
    } catch (error) {
      console.error("Error fetching status:", error);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchStatus();
  }, [fetchStatus]);

  const handleFileSelect = (
    e: React.ChangeEvent<HTMLInputElement>,
    setUpload: React.Dispatch<React.SetStateAction<UploadState>>
  ) => {
    const file = e.target.files?.[0];
    if (file) {
      setUpload((prev) => ({ ...prev, file, result: null }));
    }
  };

  const handleUpload = async (
    dataType: "landscape" | "crosswalk" | "enrollment",
    upload: UploadState,
    setUpload: React.Dispatch<React.SetStateAction<UploadState>>
  ) => {
    if (!upload.file) return;

    setUpload((prev) => ({ ...prev, uploading: true, progress: "Uploading file...", result: null }));

    const formData = new FormData();
    formData.append("file", upload.file);
    formData.append("dataType", dataType);
    formData.append("states", "WA,ID,OR");

    try {
      setUpload((prev) => ({ ...prev, progress: "Processing data (this may take a few minutes)..." }));

      const response = await fetch("/api/admin/process-data", {
        method: "POST",
        body: formData,
      });

      const result = await response.json();

      setUpload((prev) => ({
        ...prev,
        uploading: false,
        progress: "",
        result,
        file: result.success ? null : prev.file,
      }));

      if (result.success) {
        toast.success(`${dataType} data updated successfully`);
        fetchStatus(); // Refresh status
      } else {
        toast.error(`Failed to process ${dataType} data`);
      }
    } catch (error) {
      setUpload((prev) => ({
        ...prev,
        uploading: false,
        progress: "",
        result: { success: false, message: "Upload failed", details: String(error) },
      }));
      toast.error("Upload failed");
    }
  };

  const formatDate = (dateString: string | null) => {
    if (!dateString) return "Never";
    const date = new Date(dateString);
    return date.toLocaleDateString("en-US", {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  const getDataAge = (dateString: string | null): { label: string; color: string } => {
    if (!dateString) return { label: "No data", color: "bg-gray-100 text-gray-700" };

    const date = new Date(dateString);
    const now = new Date();
    const diffDays = Math.floor((now.getTime() - date.getTime()) / (1000 * 60 * 60 * 24));

    if (diffDays <= 7) return { label: "Fresh", color: "bg-green-100 text-green-700" };
    if (diffDays <= 30) return { label: "Recent", color: "bg-blue-100 text-blue-700" };
    if (diffDays <= 90) return { label: "Aging", color: "bg-yellow-100 text-yellow-700" };
    return { label: "Stale", color: "bg-red-100 text-red-700" };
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
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">Admin - Data Management</h1>
          <p className="text-sm sm:text-base text-slate-600">
            Upload and manage CMS data files
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={fetchStatus} className="w-full sm:w-auto">
          <RefreshCw className="mr-2 h-4 w-4" />
          Refresh Status
        </Button>
      </div>

      {/* Current Data Status */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base sm:text-lg">
            <Database className="h-5 w-5" />
            Current Data Status
          </CardTitle>
          <CardDescription className="text-xs sm:text-sm">
            Overview of loaded CMS data files
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-3 sm:gap-4 grid-cols-1 sm:grid-cols-3">
            {/* Landscape Status */}
            <div className="rounded-lg border p-3 sm:p-4">
              <div className="flex items-center justify-between mb-2">
                <h3 className="font-semibold flex items-center gap-2 text-sm">
                  <FileText className="h-4 w-4 text-blue-500" />
                  <span className="hidden sm:inline">MA </span>Landscape
                </h3>
                <Badge className={`text-xs ${getDataAge(status?.landscape.lastUpdated || null).color}`}>
                  {getDataAge(status?.landscape.lastUpdated || null).label}
                </Badge>
              </div>
              <p className="text-xs sm:text-sm text-slate-600">
                <span className="hidden sm:inline">Last updated: </span>{formatDate(status?.landscape.lastUpdated || null)}
              </p>
              {status?.landscape.planCounts && (
                <p className="text-xs text-slate-500 mt-1">
                  WA({status.landscape.planCounts.wa}) ID({status.landscape.planCounts.id}) OR({status.landscape.planCounts.or})
                </p>
              )}
            </div>

            {/* Crosswalk Status */}
            <div className="rounded-lg border p-3 sm:p-4">
              <div className="flex items-center justify-between mb-2">
                <h3 className="font-semibold flex items-center gap-2 text-sm">
                  <ArrowRightLeft className="h-4 w-4 text-purple-500" />
                  <span className="hidden sm:inline">Plan </span>Crosswalk
                </h3>
                <Badge className={`text-xs ${getDataAge(status?.crosswalk.lastUpdated || null).color}`}>
                  {getDataAge(status?.crosswalk.lastUpdated || null).label}
                </Badge>
              </div>
              <p className="text-xs sm:text-sm text-slate-600">
                <span className="hidden sm:inline">Last updated: </span>{formatDate(status?.crosswalk.lastUpdated || null)}
              </p>
              {status?.crosswalk.totalEntries && (
                <p className="text-xs text-slate-500 mt-1">
                  {status.crosswalk.totalEntries.toLocaleString()} entries ({status.crosswalk.actionableEntries?.toLocaleString() || 0} actionable)
                </p>
              )}
            </div>

            {/* Enrollment Status */}
            <div className="rounded-lg border p-3 sm:p-4">
              <div className="flex items-center justify-between mb-2">
                <h3 className="font-semibold flex items-center gap-2 text-sm">
                  <Users className="h-4 w-4 text-green-500" />
                  <span className="hidden sm:inline">CPSC </span>Enrollment
                </h3>
                <Badge className={`text-xs ${getDataAge(status?.enrollment.lastUpdated || null).color}`}>
                  {getDataAge(status?.enrollment.lastUpdated || null).label}
                </Badge>
              </div>
              <p className="text-xs sm:text-sm text-slate-600">
                <span className="hidden sm:inline">Last updated: </span>{formatDate(status?.enrollment.lastUpdated || null)}
              </p>
              {status?.enrollment.monthYear && (
                <p className="text-xs text-slate-500 mt-1">
                  Data month: {status.enrollment.monthYear}
                </p>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      <Separator />

      {/* Instructions Card - collapsible on mobile */}
      <Card className="bg-blue-50 border-blue-200">
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-blue-900 text-base sm:text-lg">
            <AlertTriangle className="h-5 w-5" />
            When to Update Data
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid gap-3 sm:gap-4 grid-cols-1 sm:grid-cols-3 text-sm">
            <div className="bg-white rounded-lg p-3 sm:p-4 border">
              <h4 className="font-semibold text-blue-800 mb-1 sm:mb-2 text-sm">MA Landscape</h4>
              <p className="text-slate-600 mb-1 sm:mb-2 text-xs sm:text-sm">
                <strong>When:</strong> <span className="text-blue-600 font-medium">Annually (October)</span>
              </p>
              <p className="text-slate-500 text-xs hidden sm:block">
                CMS releases next year&apos;s plan data in late September/October.
              </p>
            </div>
            <div className="bg-white rounded-lg p-3 sm:p-4 border">
              <h4 className="font-semibold text-purple-800 mb-1 sm:mb-2 text-sm">Plan Crosswalk</h4>
              <p className="text-slate-600 mb-1 sm:mb-2 text-xs sm:text-sm">
                <strong>When:</strong> <span className="text-purple-600 font-medium">Annually (October)</span>
              </p>
              <p className="text-slate-500 text-xs hidden sm:block">
                Shows which plans are terminated or crosswalked for the new year.
              </p>
            </div>
            <div className="bg-white rounded-lg p-3 sm:p-4 border">
              <h4 className="font-semibold text-green-800 mb-1 sm:mb-2 text-sm">CPSC Enrollment</h4>
              <p className="text-slate-600 mb-1 sm:mb-2 text-xs sm:text-sm">
                <strong>When:</strong> <span className="text-green-600 font-medium">Monthly (~15th)</span>
              </p>
              <p className="text-slate-500 text-xs hidden sm:block">
                During AEP (Oct 15 - Dec 7), update weekly for freshest data.
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Upload Sections */}
      <div className="grid gap-4 sm:gap-6 grid-cols-1 lg:grid-cols-3">
        {/* Landscape Upload */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <FileText className="h-5 w-5 text-blue-500" />
              MA Landscape
            </CardTitle>
            <CardDescription>
              Plan details, premiums, star ratings
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="text-sm bg-blue-50 rounded-lg p-3 border border-blue-100">
              <p className="font-semibold text-blue-900 mb-2">📋 Step-by-step:</p>
              <ol className="list-decimal list-inside space-y-1 text-slate-600 text-xs">
                <li>Click &quot;Download from CMS&quot; below</li>
                <li>Find <strong>&quot;CY2026 Landscape&quot;</strong> ZIP file</li>
                <li>Download and extract the ZIP</li>
                <li>Look for the large CSV file inside (~200MB)</li>
                <li>Upload that CSV file here</li>
              </ol>
              <p className="mt-2 text-xs text-blue-700">
                <strong>File format:</strong> CSV with columns like Contract ID, Plan ID, Plan Name, Premium, etc.
              </p>
            </div>

            <Button variant="outline" size="sm" asChild className="w-full">
              <a href={CMS_LINKS.landscape} target="_blank" rel="noopener noreferrer">
                <ExternalLink className="mr-2 h-4 w-4" />
                Download from CMS
              </a>
            </Button>

            <Separator />

            <div>
              <input
                type="file"
                accept=".csv"
                onChange={(e) => handleFileSelect(e, setLandscapeUpload)}
                className="block w-full text-sm text-slate-500 file:mr-4 file:py-2 file:px-4 file:rounded-md file:border-0 file:text-sm file:font-medium file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100"
                disabled={landscapeUpload.uploading}
              />
              {landscapeUpload.file && (
                <p className="text-sm text-slate-500 mt-2">
                  Selected: {landscapeUpload.file.name}
                </p>
              )}
            </div>

            <Button
              onClick={() => handleUpload("landscape", landscapeUpload, setLandscapeUpload)}
              disabled={!landscapeUpload.file || landscapeUpload.uploading}
              className="w-full"
            >
              {landscapeUpload.uploading ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Processing...
                </>
              ) : (
                <>
                  <Upload className="mr-2 h-4 w-4" />
                  Upload & Process
                </>
              )}
            </Button>

            {landscapeUpload.progress && (
              <p className="text-sm text-blue-600 flex items-center gap-2">
                <Clock className="h-4 w-4" />
                {landscapeUpload.progress}
              </p>
            )}

            {landscapeUpload.result && (
              <Alert variant={landscapeUpload.result.success ? "default" : "destructive"}>
                {landscapeUpload.result.success ? (
                  <CheckCircle className="h-4 w-4" />
                ) : (
                  <XCircle className="h-4 w-4" />
                )}
                <AlertTitle>{landscapeUpload.result.success ? "Success" : "Error"}</AlertTitle>
                <AlertDescription className="text-xs">
                  {landscapeUpload.result.message}
                </AlertDescription>
              </Alert>
            )}
          </CardContent>
        </Card>

        {/* Crosswalk Upload */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <ArrowRightLeft className="h-5 w-5 text-purple-500" />
              Plan Crosswalk
            </CardTitle>
            <CardDescription>
              Plan terminations & renewals
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="text-sm bg-purple-50 rounded-lg p-3 border border-purple-100">
              <p className="font-semibold text-purple-900 mb-2">📋 Step-by-step:</p>
              <ol className="list-decimal list-inside space-y-1 text-slate-600 text-xs">
                <li>Click &quot;Download from CMS&quot; below</li>
                <li>Find <strong>&quot;2026 Part C&D Plan Crosswalk&quot;</strong></li>
                <li>Download the file (it&apos;s a .txt file)</li>
                <li>Upload the TXT file directly here</li>
              </ol>
              <p className="mt-2 text-xs text-purple-700">
                <strong>File format:</strong> Tab-separated TXT with plan transitions (terminated, crosswalked, renewed)
              </p>
            </div>

            <Button variant="outline" size="sm" asChild className="w-full">
              <a href={CMS_LINKS.crosswalk} target="_blank" rel="noopener noreferrer">
                <ExternalLink className="mr-2 h-4 w-4" />
                Download from CMS
              </a>
            </Button>

            <Separator />

            <div>
              <input
                type="file"
                accept=".txt"
                onChange={(e) => handleFileSelect(e, setCrosswalkUpload)}
                className="block w-full text-sm text-slate-500 file:mr-4 file:py-2 file:px-4 file:rounded-md file:border-0 file:text-sm file:font-medium file:bg-purple-50 file:text-purple-700 hover:file:bg-purple-100"
                disabled={crosswalkUpload.uploading}
              />
              {crosswalkUpload.file && (
                <p className="text-sm text-slate-500 mt-2">
                  Selected: {crosswalkUpload.file.name}
                </p>
              )}
            </div>

            <Button
              onClick={() => handleUpload("crosswalk", crosswalkUpload, setCrosswalkUpload)}
              disabled={!crosswalkUpload.file || crosswalkUpload.uploading}
              className="w-full"
            >
              {crosswalkUpload.uploading ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Processing...
                </>
              ) : (
                <>
                  <Upload className="mr-2 h-4 w-4" />
                  Upload & Process
                </>
              )}
            </Button>

            {crosswalkUpload.progress && (
              <p className="text-sm text-purple-600 flex items-center gap-2">
                <Clock className="h-4 w-4" />
                {crosswalkUpload.progress}
              </p>
            )}

            {crosswalkUpload.result && (
              <Alert variant={crosswalkUpload.result.success ? "default" : "destructive"}>
                {crosswalkUpload.result.success ? (
                  <CheckCircle className="h-4 w-4" />
                ) : (
                  <XCircle className="h-4 w-4" />
                )}
                <AlertTitle>{crosswalkUpload.result.success ? "Success" : "Error"}</AlertTitle>
                <AlertDescription className="text-xs">
                  {crosswalkUpload.result.message}
                </AlertDescription>
              </Alert>
            )}
          </CardContent>
        </Card>

        {/* Enrollment Upload */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <Users className="h-5 w-5 text-green-500" />
              CPSC Enrollment
            </CardTitle>
            <CardDescription>
              Member counts by plan/county
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="text-sm bg-green-50 rounded-lg p-3 border border-green-100">
              <p className="font-semibold text-green-900 mb-2">📋 Step-by-step:</p>
              <ol className="list-decimal list-inside space-y-1 text-slate-600 text-xs">
                <li>Click &quot;Download from CMS&quot; below</li>
                <li>Find the <strong>latest month</strong> (e.g., &quot;Monthly Enrollment by CPSC 2025 11&quot;)</li>
                <li>Download the ZIP file</li>
                <li>Extract and find the CSV file inside</li>
                <li>Upload that CSV file here</li>
              </ol>
              <p className="mt-2 text-xs text-green-700">
                <strong>File format:</strong> CSV named like CPSC_Enrollment_Info_2025_11.csv (~50MB)
              </p>
            </div>

            <Button variant="outline" size="sm" asChild className="w-full">
              <a href={CMS_LINKS.enrollment} target="_blank" rel="noopener noreferrer">
                <ExternalLink className="mr-2 h-4 w-4" />
                Download from CMS
              </a>
            </Button>

            <Separator />

            <div>
              <input
                type="file"
                accept=".csv"
                onChange={(e) => handleFileSelect(e, setEnrollmentUpload)}
                className="block w-full text-sm text-slate-500 file:mr-4 file:py-2 file:px-4 file:rounded-md file:border-0 file:text-sm file:font-medium file:bg-green-50 file:text-green-700 hover:file:bg-green-100"
                disabled={enrollmentUpload.uploading}
              />
              {enrollmentUpload.file && (
                <p className="text-sm text-slate-500 mt-2">
                  Selected: {enrollmentUpload.file.name}
                </p>
              )}
            </div>

            <Button
              onClick={() => handleUpload("enrollment", enrollmentUpload, setEnrollmentUpload)}
              disabled={!enrollmentUpload.file || enrollmentUpload.uploading}
              className="w-full"
            >
              {enrollmentUpload.uploading ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Processing...
                </>
              ) : (
                <>
                  <Upload className="mr-2 h-4 w-4" />
                  Upload & Process
                </>
              )}
            </Button>

            {enrollmentUpload.progress && (
              <p className="text-sm text-green-600 flex items-center gap-2">
                <Clock className="h-4 w-4" />
                {enrollmentUpload.progress}
              </p>
            )}

            {enrollmentUpload.result && (
              <Alert variant={enrollmentUpload.result.success ? "default" : "destructive"}>
                {enrollmentUpload.result.success ? (
                  <CheckCircle className="h-4 w-4" />
                ) : (
                  <XCircle className="h-4 w-4" />
                )}
                <AlertTitle>{enrollmentUpload.result.success ? "Success" : "Error"}</AlertTitle>
                <AlertDescription className="text-xs">
                  {enrollmentUpload.result.message}
                </AlertDescription>
              </Alert>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Documentation Link */}
      <Card>
        <CardContent className="py-4 sm:pt-6">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex items-center gap-3">
              <AlertTriangle className="h-5 w-5 text-amber-500 flex-shrink-0" />
              <div>
                <p className="font-medium text-sm sm:text-base">Need help with data files?</p>
                <p className="text-xs sm:text-sm text-slate-500">
                  View the complete CMS data documentation
                </p>
              </div>
            </div>
            <Button variant="outline" size="sm" asChild className="w-full sm:w-auto">
              <a href="/docs/CMS-DATA-REFRESH-GUIDE.md" target="_blank">
                View Documentation
              </a>
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
