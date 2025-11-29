"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Calendar, Clock, X } from "lucide-react";

interface FollowUpPickerProps {
  value: string | null;
  onChange: (date: string | null) => void;
  disabled?: boolean;
}

export function FollowUpPicker({ value, onChange, disabled }: FollowUpPickerProps) {
  const [customDate, setCustomDate] = useState("");

  const handleQuickDate = (daysFromNow: number) => {
    const date = new Date();
    date.setDate(date.getDate() + daysFromNow);
    onChange(date.toISOString().split("T")[0]);
  };

  const handleCustomDate = () => {
    if (customDate) {
      onChange(customDate);
    }
  };

  const formatDate = (dateStr: string) => {
    const date = new Date(dateStr);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const dateOnly = new Date(dateStr);
    dateOnly.setHours(0, 0, 0, 0);

    const diffDays = Math.ceil((dateOnly.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));

    if (diffDays === 0) return "Today";
    if (diffDays === 1) return "Tomorrow";
    if (diffDays === -1) return "Yesterday";
    if (diffDays < 0) return `${Math.abs(diffDays)}d overdue`;
    if (diffDays <= 7) return `In ${diffDays}d`;

    return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  };

  const isOverdue = (dateStr: string) => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const date = new Date(dateStr);
    return date < today;
  };

  return (
    <div className="flex items-center gap-2">
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="outline"
            size="sm"
            disabled={disabled}
            className={`gap-2 ${value && isOverdue(value) ? "border-red-300 text-red-600" : ""}`}
          >
            <Calendar className="h-4 w-4" />
            {value ? formatDate(value) : "Set follow-up"}
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-56">
          <DropdownMenuItem onClick={() => handleQuickDate(1)}>
            <Clock className="h-4 w-4 mr-2" />
            Tomorrow
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => handleQuickDate(3)}>
            <Clock className="h-4 w-4 mr-2" />
            In 3 days
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => handleQuickDate(7)}>
            <Clock className="h-4 w-4 mr-2" />
            Next week
          </DropdownMenuItem>
          <div className="px-2 py-2 flex gap-2">
            <Input
              type="date"
              value={customDate}
              onChange={(e) => setCustomDate(e.target.value)}
              className="h-8 text-sm"
            />
            <Button size="sm" variant="secondary" onClick={handleCustomDate}>
              Set
            </Button>
          </div>
        </DropdownMenuContent>
      </DropdownMenu>
      {value && (
        <Button
          variant="ghost"
          size="sm"
          onClick={() => onChange(null)}
          disabled={disabled}
          className="h-8 w-8 p-0"
        >
          <X className="h-4 w-4" />
        </Button>
      )}
    </div>
  );
}

// Display-only version for tables
export function FollowUpBadge({ date }: { date: string | null }) {
  if (!date) return <span className="text-gray-400 text-sm">-</span>;

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const followUp = new Date(date);
  followUp.setHours(0, 0, 0, 0);

  const diffDays = Math.ceil((followUp.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
  const isOverdue = diffDays < 0;
  const isToday = diffDays === 0;

  let label: string;
  if (isToday) label = "Today";
  else if (diffDays === 1) label = "Tomorrow";
  else if (isOverdue) label = `${Math.abs(diffDays)}d overdue`;
  else if (diffDays <= 7) label = `${diffDays}d`;
  else label = followUp.toLocaleDateString("en-US", { month: "short", day: "numeric" });

  return (
    <span
      className={`text-sm ${
        isOverdue ? "text-red-600 font-medium" : isToday ? "text-orange-600 font-medium" : "text-gray-600"
      }`}
    >
      {label}
    </span>
  );
}
