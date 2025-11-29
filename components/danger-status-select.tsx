"use client";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";

export type DangerStatus = "open" | "contacted" | "enrolled" | "declined" | "deferred";

interface DangerStatusSelectProps {
  value: DangerStatus;
  onChange: (value: DangerStatus) => void;
  disabled?: boolean;
}

const statusConfig: Record<DangerStatus, { label: string; color: string; bgColor: string }> = {
  open: { label: "Open", color: "text-yellow-700", bgColor: "bg-yellow-100" },
  contacted: { label: "Contacted", color: "text-blue-700", bgColor: "bg-blue-100" },
  enrolled: { label: "Enrolled", color: "text-green-700", bgColor: "bg-green-100" },
  declined: { label: "Declined", color: "text-red-700", bgColor: "bg-red-100" },
  deferred: { label: "Deferred", color: "text-gray-700", bgColor: "bg-gray-100" },
};

export function DangerStatusSelect({ value, onChange, disabled }: DangerStatusSelectProps) {
  const config = statusConfig[value];

  return (
    <Select value={value} onValueChange={(v) => onChange(v as DangerStatus)} disabled={disabled}>
      <SelectTrigger className="w-[140px]">
        <SelectValue>
          <Badge className={`${config.bgColor} ${config.color} hover:${config.bgColor}`}>
            {config.label}
          </Badge>
        </SelectValue>
      </SelectTrigger>
      <SelectContent>
        {Object.entries(statusConfig).map(([status, cfg]) => (
          <SelectItem key={status} value={status}>
            <Badge className={`${cfg.bgColor} ${cfg.color}`}>{cfg.label}</Badge>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

// Badge-only version for display in tables
export function DangerStatusBadge({ status }: { status: DangerStatus }) {
  const config = statusConfig[status] || statusConfig.open;
  return (
    <Badge className={`${config.bgColor} ${config.color} hover:${config.bgColor}`}>
      {config.label}
    </Badge>
  );
}
