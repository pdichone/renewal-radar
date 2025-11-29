// Email templates for client outreach during AEP

export interface TemplateVariables {
  clientName: string;
  planName: string;
  carrier: string;
  percentChange?: number;
  newPlanName?: string;
  brokerName: string;
  brokerPhone: string;
}

export interface EmailTemplate {
  id: string;
  name: string;
  subject: string;
  body: string;
  dangerTypes: string[]; // Which danger types this template is suitable for
}

export const EMAIL_TEMPLATES: EmailTemplate[] = [
  {
    id: "plan-discontinued",
    name: "Plan Discontinued",
    dangerTypes: ["discontinued"],
    subject: "Important: Your {planName} is ending",
    body: `Hi {clientName},

I'm reaching out because your current health insurance plan, {planName} from {carrier}, will not be available in 2026.

This means you'll need to choose a new plan before the Annual Enrollment Period ends on December 7th to ensure you have coverage starting January 1st.

The good news is I've already reviewed your options and found some great alternatives that may even save you money.

Can we schedule a quick 15-minute call this week to go over your options? You can reach me at {brokerPhone}.

Best regards,
{brokerName}`,
  },
  {
    id: "premium-increase",
    name: "Premium Increase",
    dangerTypes: ["premium_hike"],
    subject: "Your health plan premium is increasing {percentChange}%",
    body: `Hi {clientName},

I wanted to give you a heads up that your current plan, {planName} from {carrier}, will have a premium increase of {percentChange}% for 2026.

During the Annual Enrollment Period (October 15 - December 7), you have the opportunity to review other options that might offer similar coverage at a better price.

I've already looked into some alternatives for you and would love to walk you through your options.

Would you have 15 minutes this week for a quick call? You can reach me at {brokerPhone}.

Best regards,
{brokerName}`,
  },
  {
    id: "crosswalk-auto-enrolled",
    name: "Auto-Enrolled to New Plan",
    dangerTypes: ["crosswalk"],
    subject: "You've been auto-enrolled to a new plan - please review",
    body: `Hi {clientName},

I wanted to let you know that your current plan, {planName} from {carrier}, is being discontinued. You've been automatically enrolled into {newPlanName} for 2026.

While this ensures you'll have coverage, I recommend we review this new plan together to make sure it still meets your needs and budget. Sometimes the auto-enrolled plan isn't the best fit.

During the Annual Enrollment Period (ending December 7th), you can switch to a different plan if we find a better option.

Can we schedule a quick call to review your options? Reach me at {brokerPhone}.

Best regards,
{brokerName}`,
  },
  {
    id: "county-exit",
    name: "Carrier Leaving County",
    dangerTypes: ["county_exit"],
    subject: "Important: {carrier} is leaving your area",
    body: `Hi {clientName},

I'm reaching out with important news: {carrier} will no longer be offering plans in your county for 2026. This means your current plan, {planName}, won't be available.

Don't worry - there are other carriers with good options in your area, and I've already started looking into alternatives for you.

We need to get you enrolled in a new plan before December 7th to ensure continuous coverage. Can we schedule a call this week?

You can reach me at {brokerPhone}.

Best regards,
{brokerName}`,
  },
  {
    id: "general-checkin",
    name: "AEP General Check-in",
    dangerTypes: [], // Works for any type
    subject: "It's Annual Enrollment Period - let's review your coverage",
    body: `Hi {clientName},

It's that time of year again! The Annual Enrollment Period runs from October 15 through December 7, and this is your opportunity to review your health insurance coverage.

Even if you're happy with your current plan ({planName} from {carrier}), it's worth taking a few minutes to make sure you're still getting the best value.

I'd love to schedule a quick review to:
- Confirm your current plan still fits your needs
- Check if there are any new options that might save you money
- Answer any questions about 2026 coverage

Would you have 15 minutes for a quick call? You can reach me at {brokerPhone}.

Best regards,
{brokerName}`,
  },
];

/**
 * Fill in template variables with actual values
 */
export function fillTemplate(
  template: EmailTemplate,
  variables: TemplateVariables
): { subject: string; body: string } {
  let subject = template.subject;
  let body = template.body;

  // Replace all variables
  const replacements: [string, string][] = [
    ["{clientName}", variables.clientName || ""],
    ["{planName}", variables.planName || "your plan"],
    ["{carrier}", variables.carrier || "your carrier"],
    ["{percentChange}", variables.percentChange?.toString() || ""],
    ["{newPlanName}", variables.newPlanName || "the new plan"],
    ["{brokerName}", variables.brokerName || "Your Broker"],
    ["{brokerPhone}", variables.brokerPhone || ""],
  ];

  for (const [placeholder, value] of replacements) {
    subject = subject.replace(new RegExp(placeholder.replace(/[{}]/g, "\\$&"), "g"), value);
    body = body.replace(new RegExp(placeholder.replace(/[{}]/g, "\\$&"), "g"), value);
  }

  return { subject, body };
}

/**
 * Get templates suitable for a given danger type
 */
export function getTemplatesForDangerType(dangerType: string): EmailTemplate[] {
  return EMAIL_TEMPLATES.filter(
    (t) => t.dangerTypes.length === 0 || t.dangerTypes.includes(dangerType)
  );
}

/**
 * Get the best matching template for a danger type
 */
export function getDefaultTemplate(dangerType: string): EmailTemplate {
  const matching = EMAIL_TEMPLATES.find((t) => t.dangerTypes.includes(dangerType));
  return matching || EMAIL_TEMPLATES.find((t) => t.id === "general-checkin")!;
}
