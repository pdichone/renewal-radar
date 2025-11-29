"use client";

import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Copy, ChevronDown, Mail, Settings } from "lucide-react";
import { toast } from "sonner";
import {
  EMAIL_TEMPLATES,
  EmailTemplate,
  fillTemplate,
  getDefaultTemplate,
  TemplateVariables,
} from "@/lib/email-templates";
import {
  BrokerSettingsModal,
  getBrokerSettings,
  hasBrokerSettings,
} from "@/components/broker-settings-modal";

interface ClientData {
  clientName: string;
  planName: string;
  carrier: string;
  dangerType: string;
  percentChange?: number;
  crosswalkedTo?: string;
}

interface EmailTemplatePickerProps {
  client: ClientData;
}

export function EmailTemplatePicker({ client }: EmailTemplatePickerProps) {
  const [selectedTemplate, setSelectedTemplate] = useState<EmailTemplate | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [filledEmail, setFilledEmail] = useState<{ subject: string; body: string } | null>(null);

  // Set default template based on danger type
  useEffect(() => {
    setSelectedTemplate(getDefaultTemplate(client.dangerType));
  }, [client.dangerType]);

  const handleTemplateSelect = (template: EmailTemplate) => {
    setSelectedTemplate(template);

    // Check if broker settings exist
    if (!hasBrokerSettings()) {
      setSettingsOpen(true);
      return;
    }

    openPreview(template);
  };

  const openPreview = (template: EmailTemplate) => {
    const brokerSettings = getBrokerSettings();

    const variables: TemplateVariables = {
      clientName: client.clientName.split(" ")[0], // Use first name only
      planName: client.planName,
      carrier: client.carrier,
      percentChange: client.percentChange,
      newPlanName: client.crosswalkedTo,
      brokerName: brokerSettings?.name || "",
      brokerPhone: brokerSettings?.phone || "",
    };

    const filled = fillTemplate(template, variables);
    setFilledEmail(filled);
    setPreviewOpen(true);
  };

  const handleSettingsSave = () => {
    // After settings are saved, open the preview
    if (selectedTemplate) {
      openPreview(selectedTemplate);
    }
  };

  const copyToClipboard = async () => {
    if (!filledEmail) return;

    const fullEmail = `Subject: ${filledEmail.subject}\n\n${filledEmail.body}`;

    try {
      await navigator.clipboard.writeText(fullEmail);
      toast.success("Email copied to clipboard!");
      setPreviewOpen(false);
    } catch (err) {
      toast.error("Failed to copy to clipboard");
    }
  };

  const copyBodyOnly = async () => {
    if (!filledEmail) return;

    try {
      await navigator.clipboard.writeText(filledEmail.body);
      toast.success("Email body copied!");
      setPreviewOpen(false);
    } catch (err) {
      toast.error("Failed to copy to clipboard");
    }
  };

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="outline" size="sm">
            <Mail className="mr-2 h-4 w-4" />
            Copy Email
            <ChevronDown className="ml-2 h-3 w-3" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
          {EMAIL_TEMPLATES.map((template) => (
            <DropdownMenuItem
              key={template.id}
              onClick={() => handleTemplateSelect(template)}
              className="cursor-pointer"
            >
              {template.name}
              {template.dangerTypes.includes(client.dangerType) && (
                <span className="ml-auto text-xs text-blue-600">recommended</span>
              )}
            </DropdownMenuItem>
          ))}
          <DropdownMenuItem
            onClick={() => setSettingsOpen(true)}
            className="cursor-pointer border-t"
          >
            <Settings className="mr-2 h-4 w-4" />
            Edit My Info
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      {/* Settings Modal */}
      <BrokerSettingsModal
        open={settingsOpen}
        onOpenChange={setSettingsOpen}
        onSave={handleSettingsSave}
      />

      {/* Email Preview Dialog */}
      <Dialog open={previewOpen} onOpenChange={setPreviewOpen}>
        <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Email Preview</DialogTitle>
            <DialogDescription>
              Review the email before copying to your clipboard
            </DialogDescription>
          </DialogHeader>

          {filledEmail && (
            <div className="space-y-4 my-4">
              <div className="bg-slate-50 rounded-lg p-4">
                <p className="text-sm text-slate-500 mb-1">Subject:</p>
                <p className="font-medium">{filledEmail.subject}</p>
              </div>
              <div className="bg-slate-50 rounded-lg p-4">
                <p className="text-sm text-slate-500 mb-2">Body:</p>
                <div className="whitespace-pre-wrap text-sm leading-relaxed">
                  {filledEmail.body}
                </div>
              </div>
            </div>
          )}

          <DialogFooter className="flex gap-2 sm:gap-2">
            <Button variant="outline" onClick={copyBodyOnly}>
              <Copy className="mr-2 h-4 w-4" />
              Copy Body Only
            </Button>
            <Button onClick={copyToClipboard}>
              <Copy className="mr-2 h-4 w-4" />
              Copy Full Email
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
