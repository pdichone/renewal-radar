"use client";

import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  FileText,
  Upload,
  Search,
  Shield,
  CheckCircle,
  Loader2,
  AlertTriangle,
  Users,
  Database,
  Sparkles,
} from "lucide-react";
import { Progress } from "@/components/ui/progress";

export type UploadStep =
  | "idle"
  | "parsing"
  | "importing"
  | "analyzing"
  | "complete"
  | "error";

interface UploadProgressProps {
  step: UploadStep;
  progress?: number;
  details?: {
    totalRows?: number;
    importedRows?: number;
    analyzedClients?: number;
    dangerFlags?: number;
    errorMessage?: string;
  };
}

const STEPS = [
  {
    id: "parsing",
    label: "Parsing CSV",
    description: "Reading and validating your file",
    icon: FileText,
  },
  {
    id: "importing",
    label: "Importing Clients",
    description: "Saving client records to database",
    icon: Database,
  },
  {
    id: "analyzing",
    label: "Analyzing Risks",
    description: "Checking plans against CMS data",
    icon: Search,
  },
  {
    id: "complete",
    label: "Complete",
    description: "Your clients are ready",
    icon: CheckCircle,
  },
];

function StepIcon({
  step,
  currentStep,
  isActive,
  isComplete,
}: {
  step: (typeof STEPS)[number];
  currentStep: UploadStep;
  isActive: boolean;
  isComplete: boolean;
}) {
  const Icon = step.icon;

  if (isComplete) {
    return (
      <motion.div
        initial={{ scale: 0 }}
        animate={{ scale: 1 }}
        className="flex h-10 w-10 items-center justify-center rounded-full bg-green-500"
      >
        <CheckCircle className="h-5 w-5 text-white" />
      </motion.div>
    );
  }

  if (isActive) {
    return (
      <motion.div
        animate={{ scale: [1, 1.1, 1] }}
        transition={{ repeat: Infinity, duration: 1.5 }}
        className="flex h-10 w-10 items-center justify-center rounded-full bg-blue-500"
      >
        <Loader2 className="h-5 w-5 animate-spin text-white" />
      </motion.div>
    );
  }

  return (
    <div className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-200">
      <Icon className="h-5 w-5 text-slate-400" />
    </div>
  );
}

export function UploadProgress({ step, progress = 0, details }: UploadProgressProps) {
  const [animatedProgress, setAnimatedProgress] = useState(0);

  // Animate progress bar
  useEffect(() => {
    const timer = setTimeout(() => {
      setAnimatedProgress(progress);
    }, 100);
    return () => clearTimeout(timer);
  }, [progress]);

  const getStepIndex = (s: UploadStep) => {
    if (s === "idle" || s === "error") return -1;
    return STEPS.findIndex((st) => st.id === s);
  };

  const currentIndex = getStepIndex(step);

  if (step === "idle") return null;

  if (step === "error") {
    return (
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="rounded-lg border border-red-200 bg-red-50 p-6"
      >
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-red-500">
            <AlertTriangle className="h-5 w-5 text-white" />
          </div>
          <div>
            <h3 className="font-semibold text-red-900">Upload Failed</h3>
            <p className="text-sm text-red-700">
              {details?.errorMessage || "An error occurred during upload"}
            </p>
          </div>
        </div>
      </motion.div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="rounded-lg border-2 border-blue-200 bg-gradient-to-br from-blue-50 to-white p-6 shadow-lg"
    >
      {/* Large Progress Header */}
      <div className="mb-6">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-3">
            {step !== "complete" && (
              <motion.div
                animate={{ rotate: 360 }}
                transition={{ repeat: Infinity, duration: 2, ease: "linear" }}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-blue-500"
              >
                <Loader2 className="h-5 w-5 text-white" />
              </motion.div>
            )}
            {step === "complete" && (
              <motion.div
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-green-500"
              >
                <CheckCircle className="h-5 w-5 text-white" />
              </motion.div>
            )}
            <h3 className="text-lg font-semibold text-slate-900">
              {step === "complete" ? "Upload Complete!" : "Processing your clients..."}
            </h3>
          </div>
          <motion.span
            key={animatedProgress}
            initial={{ scale: 1.2 }}
            animate={{ scale: 1 }}
            className="text-2xl font-bold text-blue-600"
          >
            {step === "complete" ? "100%" : `${Math.round(animatedProgress)}%`}
          </motion.span>
        </div>

        {/* Large animated progress bar */}
        <div className="relative h-4 w-full overflow-hidden rounded-full bg-slate-200">
          <motion.div
            className="absolute inset-y-0 left-0 bg-gradient-to-r from-blue-500 to-blue-600 rounded-full"
            initial={{ width: 0 }}
            animate={{ width: `${animatedProgress}%` }}
            transition={{ duration: 0.3 }}
          />
          {step !== "complete" && (
            <motion.div
              className="absolute inset-y-0 w-20 bg-gradient-to-r from-transparent via-white/30 to-transparent"
              animate={{ x: ["-100%", "500%"] }}
              transition={{ repeat: Infinity, duration: 1.5, ease: "linear" }}
            />
          )}
        </div>

        {/* Current action text */}
        {step !== "complete" && (
          <motion.p
            key={step}
            initial={{ opacity: 0, y: -5 }}
            animate={{ opacity: 1, y: 0 }}
            className="mt-2 text-sm text-blue-600 font-medium"
          >
            {step === "parsing" && "Reading and validating your CSV file..."}
            {step === "importing" && "Saving client records to database..."}
            {step === "analyzing" && "Analyzing plans against CMS data for risks..."}
          </motion.p>
        )}
      </div>

      {/* Steps */}
      <div className="relative">
        {/* Connector line */}
        <div className="absolute left-5 top-5 h-[calc(100%-40px)] w-0.5 bg-slate-200" />
        <div
          className="absolute left-5 top-5 w-0.5 bg-green-500 transition-all duration-500"
          style={{
            height: `${Math.max(0, (currentIndex / (STEPS.length - 1)) * 100)}%`,
            maxHeight: "calc(100% - 40px)",
          }}
        />

        <div className="space-y-4">
          {STEPS.map((s, index) => {
            const isActive = s.id === step;
            const isComplete = currentIndex > index || step === "complete";

            return (
              <motion.div
                key={s.id}
                initial={false}
                animate={{
                  opacity: currentIndex >= index - 1 ? 1 : 0.5,
                }}
                className="relative flex items-start gap-4"
              >
                <StepIcon
                  step={s}
                  currentStep={step}
                  isActive={isActive}
                  isComplete={isComplete}
                />
                <div className="flex-1 pt-1">
                  <div className="flex items-center gap-2">
                    <h4
                      className={`font-medium ${
                        isComplete
                          ? "text-green-700"
                          : isActive
                          ? "text-blue-700"
                          : "text-slate-500"
                      }`}
                    >
                      {s.label}
                    </h4>
                    {isActive && (
                      <motion.span
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        className="text-xs bg-blue-100 text-blue-700 px-2 py-0.5 rounded-full"
                      >
                        In Progress
                      </motion.span>
                    )}
                  </div>
                  <p className="text-sm text-slate-500">{s.description}</p>

                  {/* Step-specific details */}
                  <AnimatePresence mode="wait">
                    {isActive && s.id === "importing" && details?.importedRows !== undefined && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: "auto" }}
                        exit={{ opacity: 0, height: 0 }}
                        className="mt-2 flex items-center gap-2 text-sm text-blue-600"
                      >
                        <Users className="h-4 w-4" />
                        <span>
                          {details.importedRows} of {details.totalRows} clients imported
                        </span>
                      </motion.div>
                    )}

                    {isActive && s.id === "analyzing" && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: "auto" }}
                        exit={{ opacity: 0, height: 0 }}
                        className="mt-2 space-y-1"
                      >
                        <div className="flex items-center gap-2 text-sm text-blue-600">
                          <Sparkles className="h-4 w-4" />
                          <span>Checking CMS crosswalk data...</span>
                        </div>
                        <div className="flex items-center gap-2 text-sm text-blue-600">
                          <Shield className="h-4 w-4" />
                          <span>Detecting plan risks...</span>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </motion.div>
            );
          })}
        </div>
      </div>

      {/* Complete Summary */}
      <AnimatePresence>
        {step === "complete" && details && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="mt-6 grid grid-cols-2 gap-4"
          >
            <div className="rounded-lg bg-green-50 p-4 text-center">
              <div className="flex items-center justify-center gap-2">
                <Users className="h-5 w-5 text-green-600" />
                <span className="text-2xl font-bold text-green-700">
                  {details.importedRows || 0}
                </span>
              </div>
              <p className="text-sm text-green-600">Clients Imported</p>
            </div>
            <div className="rounded-lg bg-orange-50 p-4 text-center">
              <div className="flex items-center justify-center gap-2">
                <AlertTriangle className="h-5 w-5 text-orange-600" />
                <span className="text-2xl font-bold text-orange-700">
                  {details.dangerFlags || 0}
                </span>
              </div>
              <p className="text-sm text-orange-600">Risks Detected</p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
