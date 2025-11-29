"use client";

import { useState, useEffect } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const STORAGE_KEY = "renewal-radar-broker-settings";

export interface BrokerSettings {
  name: string;
  phone: string;
}

interface BrokerSettingsModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSave?: (settings: BrokerSettings) => void;
}

export function getBrokerSettings(): BrokerSettings | null {
  if (typeof window === "undefined") return null;
  const stored = localStorage.getItem(STORAGE_KEY);
  if (!stored) return null;
  try {
    return JSON.parse(stored);
  } catch {
    return null;
  }
}

export function saveBrokerSettings(settings: BrokerSettings): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
}

export function hasBrokerSettings(): boolean {
  const settings = getBrokerSettings();
  return !!(settings?.name && settings?.phone);
}

export function BrokerSettingsModal({
  open,
  onOpenChange,
  onSave,
}: BrokerSettingsModalProps) {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");

  useEffect(() => {
    if (open) {
      const settings = getBrokerSettings();
      if (settings) {
        setName(settings.name);
        setPhone(settings.phone);
      }
    }
  }, [open]);

  const handleSave = () => {
    const settings = { name: name.trim(), phone: phone.trim() };
    saveBrokerSettings(settings);
    onSave?.(settings);
    onOpenChange(false);
  };

  const isValid = name.trim() && phone.trim();

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[425px]">
        <DialogHeader>
          <DialogTitle>Your Broker Information</DialogTitle>
          <DialogDescription>
            This information will be used in email templates when reaching out to clients.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-4 py-4">
          <div className="grid gap-2">
            <Label htmlFor="broker-name">Your Name</Label>
            <Input
              id="broker-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="John Smith"
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="broker-phone">Your Phone</Label>
            <Input
              id="broker-phone"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="(509) 555-1234"
              type="tel"
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={handleSave} disabled={!isValid}>
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
