"use client";

import { useState, useCallback } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Upload, FileText, CheckCircle, XCircle, Download, AlertTriangle } from "lucide-react";
import { toast } from "sonner";
import { generateCSVTemplate } from "@/lib/csv/parser";

interface UploadResult {
  success: boolean;
  totalRows: number;
  successfulRows: number;
  failedRows: number;
  errors: { row: number; message: string }[];
}

export default function UploadPage() {
  const [isDragging, setIsDragging] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [result, setResult] = useState<UploadResult | null>(null);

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
    if (droppedFile && droppedFile.type === "text/csv") {
      setFile(droppedFile);
      setResult(null);
    } else {
      toast.error("Please upload a CSV file");
    }
  }, []);

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFile = e.target.files?.[0];
    if (selectedFile) {
      setFile(selectedFile);
      setResult(null);
    }
  };

  const handleUpload = async () => {
    if (!file) return;

    setUploading(true);
    const formData = new FormData();
    formData.append("file", file);

    try {
      const response = await fetch("/api/clients/upload", {
        method: "POST",
        body: formData,
      });

      const data = await response.json();
      setResult(data);

      if (data.successfulRows > 0) {
        toast.success(`Successfully imported ${data.successfulRows} clients`);
      }

      if (data.failedRows > 0) {
        toast.warning(`${data.failedRows} rows had errors`);
      }
    } catch (error) {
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

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold text-slate-900">Upload Client List</h1>
        <p className="text-slate-600">Import your client data from a CSV file</p>
      </div>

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
                isDragging
                  ? "border-blue-500 bg-blue-50"
                  : file
                  ? "border-green-500 bg-green-50"
                  : "border-slate-300 hover:border-slate-400"
              }`}
            >
              {file ? (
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
                {uploading ? "Uploading..." : "Upload & Process"}
              </Button>
              {file && (
                <Button
                  variant="outline"
                  onClick={() => {
                    setFile(null);
                    setResult(null);
                  }}
                >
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
              <p className="text-slate-600 whitespace-nowrap">first_name, last_name, dob, email, phone, state, county, plan_type, carrier, plan_name, current_premium</p>
            </div>

            <div className="space-y-2 text-sm">
              <p className="font-medium">Required columns:</p>
              <ul className="list-inside list-disc space-y-1 text-slate-600">
                <li><strong>first_name</strong> - Client first name</li>
                <li><strong>last_name</strong> - Client last name</li>
                <li><strong>state</strong> - WA, ID, or OR</li>
                <li><strong>county</strong> - County name (e.g., King, Ada)</li>
                <li><strong>carrier</strong> - Insurance carrier name</li>
                <li><strong>plan_name</strong> - Current plan name</li>
              </ul>
              <p className="font-medium mt-4">Optional columns:</p>
              <ul className="list-inside list-disc space-y-1 text-slate-600">
                <li><strong>dob</strong> - Date of birth (YYYY-MM-DD)</li>
                <li><strong>plan_type</strong> - ACA or Medicare</li>
                <li><strong>current_premium</strong> - Monthly premium amount</li>
                <li><strong>email</strong> - Client email</li>
                <li><strong>phone</strong> - Client phone</li>
              </ul>
            </div>

            <Button variant="outline" onClick={downloadTemplate} className="w-full">
              <Download className="mr-2 h-4 w-4" />
              Download Template
            </Button>
          </CardContent>
        </Card>
      </div>

      {/* Results */}
      {result && (
        <Card>
          <CardHeader>
            <CardTitle>Import Results</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 md:grid-cols-3">
              <div className="rounded-lg bg-slate-100 p-4 text-center">
                <p className="text-2xl font-bold">{result.totalRows}</p>
                <p className="text-sm text-slate-600">Total Rows</p>
              </div>
              <div className="rounded-lg bg-green-100 p-4 text-center">
                <p className="text-2xl font-bold text-green-700">{result.successfulRows}</p>
                <p className="text-sm text-green-600">Imported</p>
              </div>
              <div className="rounded-lg bg-red-100 p-4 text-center">
                <p className="text-2xl font-bold text-red-700">{result.failedRows}</p>
                <p className="text-sm text-red-600">Failed</p>
              </div>
            </div>

            {result.errors.length > 0 && (
              <Alert variant="destructive">
                <AlertTriangle className="h-4 w-4" />
                <AlertTitle>Import Errors</AlertTitle>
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
            )}

            {result.successfulRows > 0 && (
              <Alert>
                <CheckCircle className="h-4 w-4 text-green-600" />
                <AlertTitle>Success!</AlertTitle>
                <AlertDescription>
                  {result.successfulRows} clients have been imported. Go to the{" "}
                  <a href="/danger-list" className="font-medium underline">
                    Danger List
                  </a>{" "}
                  to analyze for risks.
                </AlertDescription>
              </Alert>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
