"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Phone, Mail, FileText, CheckCircle, XCircle, Plus, Loader2 } from "lucide-react";
import type { ClientActivity } from "@/lib/db";

type ActivityType = "note" | "call" | "email" | "enrolled" | "declined";

interface ActivityLogProps {
  activities: ClientActivity[];
  onAddActivity: (type: ActivityType, content: string) => Promise<void>;
  isLoading?: boolean;
}

const activityConfig: Record<ActivityType, { icon: React.ReactNode; label: string; color: string }> = {
  call: { icon: <Phone className="h-4 w-4" />, label: "Call", color: "text-blue-600" },
  email: { icon: <Mail className="h-4 w-4" />, label: "Email", color: "text-purple-600" },
  note: { icon: <FileText className="h-4 w-4" />, label: "Note", color: "text-gray-600" },
  enrolled: { icon: <CheckCircle className="h-4 w-4" />, label: "Enrolled", color: "text-green-600" },
  declined: { icon: <XCircle className="h-4 w-4" />, label: "Declined", color: "text-red-600" },
};

export function ActivityLog({ activities, onAddActivity, isLoading }: ActivityLogProps) {
  const [showForm, setShowForm] = useState(false);
  const [activityType, setActivityType] = useState<ActivityType>("call");
  const [content, setContent] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async () => {
    if (!content.trim()) return;

    setIsSubmitting(true);
    try {
      await onAddActivity(activityType, content.trim());
      setContent("");
      setShowForm(false);
    } finally {
      setIsSubmitting(false);
    }
  };

  const formatTime = (dateStr: string) => {
    const date = new Date(dateStr);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMins / 60);
    const diffDays = Math.floor(diffHours / 24);

    if (diffMins < 1) return "Just now";
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays < 7) return `${diffDays}d ago`;

    return date.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    });
  };

  return (
    <div className="space-y-3">
      {/* Header with Add button */}
      <div className="flex items-center justify-between">
        <h4 className="font-semibold text-sm flex items-center gap-2">
          <FileText className="h-4 w-4" />
          Activity Log
        </h4>
        <Button
          variant="outline"
          size="sm"
          onClick={() => setShowForm(!showForm)}
          className="h-7 gap-1"
        >
          <Plus className="h-3 w-3" />
          Add Note
        </Button>
      </div>

      {/* Add Activity Form */}
      {showForm && (
        <div className="bg-gray-50 border rounded-lg p-3 space-y-2">
          <div className="flex gap-2">
            <Select value={activityType} onValueChange={(v) => setActivityType(v as ActivityType)}>
              <SelectTrigger className="w-[120px] h-8">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {Object.entries(activityConfig).map(([type, cfg]) => (
                  <SelectItem key={type} value={type}>
                    <span className="flex items-center gap-2">
                      <span className={cfg.color}>{cfg.icon}</span>
                      {cfg.label}
                    </span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Input
              placeholder="Add a note..."
              value={content}
              onChange={(e) => setContent(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleSubmit()}
              className="h-8"
            />
            <Button
              size="sm"
              onClick={handleSubmit}
              disabled={!content.trim() || isSubmitting}
              className="h-8"
            >
              {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : "Add"}
            </Button>
          </div>
        </div>
      )}

      {/* Activity Timeline */}
      <div className="space-y-2 max-h-48 overflow-y-auto">
        {isLoading ? (
          <div className="flex items-center justify-center py-4">
            <Loader2 className="h-5 w-5 animate-spin text-gray-400" />
          </div>
        ) : activities.length === 0 ? (
          <p className="text-sm text-gray-400 text-center py-4">No activity yet</p>
        ) : (
          activities.map((activity) => {
            const cfg = activityConfig[activity.activity_type as ActivityType] || activityConfig.note;
            return (
              <div
                key={activity.id}
                className="flex items-start gap-2 text-sm border-l-2 border-gray-200 pl-3 py-1"
              >
                <span className={`mt-0.5 ${cfg.color}`}>{cfg.icon}</span>
                <div className="flex-1 min-w-0">
                  <p className="text-gray-700">{activity.content}</p>
                  <p className="text-xs text-gray-400">{formatTime(activity.created_at)}</p>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
