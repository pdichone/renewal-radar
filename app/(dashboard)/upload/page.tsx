"use client";

import { useState, useCallback, useEffect, useRef } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Upload, FileText, CheckCircle, XCircle, Download, AlertTriangle, ArrowRight } from "lucide-react";
import { toast } from "sonner";
import { generateCSVTemplate } from "@/lib/csv/parser";
import { UploadProgress, type UploadStep } from "@/components/upload-progress";
import Link from "next/link";

interface UploadResult {
  success: boolean;
  totalRows: number;
  inserted: number;
  updated: number;
  skipped: number;
  failedRows: number;
  errors: { row: number; message: string }[];
  analysis?: {
    clientsAnalyzed: number;
    dangerFlagsCreated: number;
  };
  message?: string;
}

export default function UploadPage() {
  const [isDragging, setIsDragging] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [result, setResult] = useState<UploadResult | null>(null);

  // Progress state
  const [uploadStep, setUploadStep] = useState<UploadStep>("idle");
  const [progress, setProgress] = useState(0);
  const [progressDetails, setProgressDetails] = useState<{
    totalRows?: number;
    importedRows?: number;
    analyzedClients?: number;
    dangerFlags?: number;
    errorMessage?: string;
  }>({});

  // For simulating progress during upload
  const progressIntervalRef = useRef<NodeJS.Timeout | null>(null);

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  }, []);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);

    const droppedFile = e.dataTransfer.files[0];
    if (droppedFile && (droppedFile.type === "text/csv" || droppedFile.name.endsWith(".csv"))) {
      setFile(droppedFile);
      setResult(null);
      setUploadStep("idle");
      setProgress(0);
    } else {
      toast.error("Please upload a CSV file");
    }
  }, []);

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFile = e.target.files?.[0];
    if (selectedFile) {
      setFile(selectedFile);
      setResult(null);
      setUploadStep("idle");
      setProgress(0);
    }
  };

  // Simulate progress through steps while waiting for API
  const startProgressSimulation = () => {
    let currentProgress = 0;
    let currentStep: UploadStep = "parsing";

    setUploadStep("parsing");
    setProgress(5);

    progressIntervalRef.current = setInterval(() => {
      currentProgress += Math.random() * 8 + 2; // Random increment between 2-10

      if (currentProgress >= 95) {
        currentProgress = 95; // Cap at 95% until API returns
      }

      setProgress(currentProgress);

      // Transition through steps based on progress
      if (currentProgress > 20 && currentStep === "parsing") {
        currentStep = "importing";
        setUploadStep("importing");
      } else if (currentProgress > 60 && currentStep === "importing") {
        currentStep = "analyzing";
        setUploadStep("analyzing");
      }
    }, 300);
  };

  const stopProgressSimulation = () => {
    if (progressIntervalRef.current) {
      clearInterval(progressIntervalRef.current);
      progressIntervalRef.current = null;
    }
  };

  // Cleanup on unmount
  useEffect(() => {
    return () => stopProgressSimulation();
  }, []);

  const handleUpload = async () => {
    if (!file) return;

    setUploading(true);
    setResult(null);
    startProgressSimulation();

    const formData = new FormData();
    formData.append("file", file);

    // Track start time to ensure minimum display time for progress
    const startTime = Date.now();
    const MIN_DISPLAY_TIME = 2000; // Show progress for at least 2 seconds

    try {
      const response = await fetch("/api/clients/upload", {
        method: "POST",
        body: formData,
      });

      const data = await response.json();

      // Calculate remaining time to meet minimum display
      const elapsed = Date.now() - startTime;
      const remainingTime = Math.max(0, MIN_DISPLAY_TIME - elapsed);

      // Wait for remaining time before showing results (so progress is visible)
      if (remainingTime > 0) {
        await new Promise((resolve) => setTimeout(resolve, remainingTime));
      }

      stopProgressSimulation();

      if (!response.ok) {
        setUploadStep("error");
        setProgressDetails({ errorMessage: data.error || "Upload failed" });
        toast.error("Failed to upload file");
        return;
      }

      setResult(data);
      setProgress(100);
      setUploadStep("complete");
      setProgressDetails({
        totalRows: data.totalRows,
        importedRows: (data.inserted || 0) + (data.updated || 0),
        analyzedClients: data.analysis?.clientsAnalyzed || 0,
        dangerFlags: data.analysis?.dangerFlagsCreated || 0,
      });

      // Build a descriptive success message
      const parts = [];
      if (data.inserted > 0) parts.push(`${data.inserted} new`);
      if (data.updated > 0) parts.push(`${data.updated} updated`);
      if (data.skipped > 0) parts.push(`${data.skipped} unchanged`);

      if (parts.length > 0) {
        toast.success(
          `${parts.join(", ")} clients. Found ${data.analysis?.dangerFlagsCreated || 0} risks.`
        );
      }

      if (data.failedRows > 0) {
        toast.warning(`${data.failedRows} rows had errors`);
      }
    } catch (error) {
      stopProgressSimulation();
      setUploadStep("error");
      setProgressDetails({ errorMessage: "Network error - please try again" });
      toast.error("Failed to upload file");
    } finally {
      setUploading(false);
    }
  };

  const downloadTemplate = () => {
    const template = generateCSVTemplate();
    const blob = new Blob([template], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "client_template.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  const resetUpload = () => {
    setFile(null);
    setResult(null);
    setUploadStep("idle");
    setProgress(0);
    setProgressDetails({});
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold text-slate-900">Upload Client List</h1>
        <p className="text-slate-600">
          Import your client data and automatically analyze for risks
        </p>
      </div>

      {/* Progress Display - Show when uploading or complete */}
      {uploadStep !== "idle" && (
        <UploadProgress
          step={uploadStep}
          progress={progress}
          details={progressDetails}
        />
      )}

      {/* Success Actions */}
      {uploadStep === "complete" && result && (
        <Card className="border-green-200 bg-green-50">
          <CardContent className="pt-6">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <CheckCircle className="h-8 w-8 text-green-600" />
                <div>
                  <h3 className="font-semibold text-green-900">
                    Import Complete!
                  </h3>
                  <div className="text-sm text-green-700 space-y-1">
                    <p>
                      {result.inserted > 0 && <span className="font-medium">{result.inserted} new</span>}
                      {result.inserted > 0 && result.updated > 0 && ", "}
                      {result.updated > 0 && <span className="font-medium">{result.updated} updated</span>}
                      {(result.inserted > 0 || result.updated > 0) && result.skipped > 0 && ", "}
                      {result.skipped > 0 && <span>{result.skipped} unchanged</span>}
                    </p>
                    {(result.analysis?.dangerFlagsCreated || 0) > 0 && (
                      <p className="font-medium text-amber-700">
                        {result.analysis?.dangerFlagsCreated} clients need your attention
                      </p>
                    )}
                  </div>
                </div>
              </div>
              <div className="flex gap-3">
                <Button variant="outline" onClick={resetUpload}>
                  Upload More
                </Button>
                <Button asChild>
                  <Link href="/danger-list">
                    View Danger List
                    <ArrowRight className="ml-2 h-4 w-4" />
                  </Link>
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Upload Area - Hide when complete */}
      {uploadStep !== "complete" && (
        <div className="grid gap-6 md:grid-cols-2">
          {/* Upload Card */}
          <Card>
            <CardHeader>
              <CardTitle>Upload CSV</CardTitle>
              <CardDescription>
                Drag and drop your CSV file or click to browse
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
                className={`flex flex-col items-center justify-center rounded-lg border-2 border-dashed p-8 transition-colors ${
                  uploading
                    ? "border-blue-500 bg-blue-50"
                    : isDragging
                    ? "border-blue-500 bg-blue-50"
                    : file
                    ? "border-green-500 bg-green-50"
                    : "border-slate-300 hover:border-slate-400"
                } ${uploading ? "pointer-events-none" : ""}`}
              >
                {uploading ? (
                  <div className="flex flex-col items-center">
                    <div className="relative">
                      <div className="h-16 w-16 rounded-full border-4 border-blue-200" />
                      <div
                        className="absolute inset-0 h-16 w-16 rounded-full border-4 border-blue-500 border-t-transparent animate-spin"
                      />
                    </div>
                    <p className="mt-4 font-semibold text-blue-700">Processing {file?.name}...</p>
                    <p className="text-sm text-blue-600 mt-1">This may take a moment</p>
                  </div>
                ) : file ? (
                  <>
                    <FileText className="h-12 w-12 text-green-500" />
                    <p className="mt-2 font-medium">{file.name}</p>
                    <p className="text-sm text-slate-500">
                      {(file.size / 1024).toFixed(1)} KB
                    </p>
                  </>
                ) : (
                  <>
                    <Upload className="h-12 w-12 text-slate-400" />
                    <p className="mt-2 text-sm text-slate-600">
                      Drop your CSV file here, or{" "}
                      <label className="cursor-pointer text-blue-600 hover:underline">
                        browse
                        <input
                          type="file"
                          accept=".csv"
                          className="hidden"
                          onChange={handleFileSelect}
                          disabled={uploading}
                        />
                      </label>
                    </p>
                  </>
                )}
              </div>

              <div className="flex gap-3">
                <Button
                  onClick={handleUpload}
                  disabled={!file || uploading}
                  className="flex-1"
                >
                  {uploading ? (
                    <>
                      <span className="animate-pulse">Processing...</span>
                    </>
                  ) : (
                    "Upload & Analyze"
                  )}
                </Button>
                {file && !uploading && (
                  <Button variant="outline" onClick={resetUpload}>
                    Clear
                  </Button>
                )}
              </div>
            </CardContent>
          </Card>

          {/* Template Card */}
          <Card>
            <CardHeader>
              <CardTitle>CSV Format</CardTitle>
              <CardDescription>
                Your CSV should include these columns
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="rounded-lg bg-slate-100 p-4 font-mono text-xs overflow-x-auto">
                <p className="text-slate-600 whitespace-nowrap">
                  first_name, last_name, dob, email, phone, state, county,
                  plan_type, carrier, plan_name, current_premium
                </p>
              </div>

              <div className="space-y-2 text-sm">
                <p className="font-medium">Required columns:</p>
                <ul className="list-inside list-disc space-y-1 text-slate-600">
                  <li>
                    <strong>first_name</strong> - Client first name
                  </li>
                  <li>
                    <strong>last_name</strong> - Client last name
                  </li>
                  <li>
                    <strong>state</strong> - WA, ID, or OR
                  </li>
                  <li>
                    <strong>county</strong> - County name (e.g., King, Ada)
                  </li>
                  <li>
                    <strong>carrier</strong> - Insurance carrier name
                  </li>
                  <li>
                    <strong>plan_name</strong> - Current plan name
                  </li>
                </ul>
                <p className="font-medium mt-4">Optional columns:</p>
                <ul className="list-inside list-disc space-y-1 text-slate-600">
                  <li>
                    <strong>dob</strong> - Date of birth (YYYY-MM-DD)
                  </li>
                  <li>
                    <strong>plan_type</strong> - ACA or Medicare
                  </li>
                  <li>
                    <strong>current_premium</strong> - Monthly premium amount
                  </li>
                  <li>
                    <strong>email</strong> - Client email
                  </li>
                  <li>
                    <strong>phone</strong> - Client phone
                  </li>
                </ul>
              </div>

              <Button
                variant="outline"
                onClick={downloadTemplate}
                className="w-full"
                disabled={uploading}
              >
                <Download className="mr-2 h-4 w-4" />
                Download Template
              </Button>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Error Details */}
      {result && result.errors.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-red-700">Import Errors</CardTitle>
            <CardDescription>
              {result.errors.length} rows could not be imported
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Alert variant="destructive">
              <AlertTriangle className="h-4 w-4" />
              <AlertTitle>Issues Found</AlertTitle>
              <AlertDescription>
                <ul className="mt-2 list-inside list-disc text-sm">
                  {result.errors.slice(0, 5).map((error, i) => (
                    <li key={i}>
                      Row {error.row}: {error.message}
                    </li>
                  ))}
                  {result.errors.length > 5 && (
                    <li>...and {result.errors.length - 5} more errors</li>
                  )}
                </ul>
              </AlertDescription>
            </Alert>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
