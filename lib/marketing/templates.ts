/**
 * Marketing Templates Generator
 * Creates compliant marketing materials for orphaned client outreach
 */

import type {
  MarketOpportunity,
  MailerTemplate,
  AdCopyTemplate,
  TalkingPoint,
} from "@/types/opportunities";

/**
 * Generate mailer content for a market opportunity
 */
export function generateMailerContent(opportunity: MarketOpportunity): MailerTemplate {
  const primaryCarrier = opportunity.exitingCarriers[0]?.carrier || "Your current carrier";
  const hasMultipleCarriers = opportunity.exitingCarriers.length > 1;

  const carrierText = hasMultipleCarriers
    ? `${primaryCarrier} and ${opportunity.exitingCarriers.length - 1} other carrier${opportunity.exitingCarriers.length > 2 ? "s" : ""}`
    : primaryCarrier;

  const alternativeCount = opportunity.totalAlternativePlans;
  const savingsText = opportunity.premiumSavingsOpportunity && opportunity.premiumSavingsOpportunity > 0
    ? `Many alternatives offer lower premiums - potential savings of $${opportunity.premiumSavingsOpportunity.toFixed(0)}/month on average.`
    : "Comparable coverage options are available at competitive rates.";

  // Use member count for more impactful messaging
  const impactText = opportunity.estimatedOrphanedMembers
    ? `This affects approximately ${opportunity.estimatedOrphanedMembers.toLocaleString()} Medicare Advantage members in your area.`
    : `This affects ${opportunity.totalTerminatedPlans} plan${opportunity.totalTerminatedPlans > 1 ? "s" : ""} in your area.`;

  return {
    subject: `Important: Medicare Advantage Plan Changes in ${opportunity.county} County`,
    headline: opportunity.estimatedOrphanedMembers
      ? `${opportunity.estimatedOrphanedMembers.toLocaleString()} ${opportunity.county} County Residents Need New Medicare Plans`
      : `Your Medicare Advantage Plan May Be Changing`,
    body: `Dear ${opportunity.county} County Resident,

${carrierText} has announced changes to Medicare Advantage coverage in ${opportunity.county} County, ${opportunity.state} for 2026. ${impactText}

If you're currently enrolled in one of these plans, you have options:
• You may be automatically moved to a different plan
• You can choose from ${alternativeCount} alternative plans available in your county
• You can switch to Original Medicare with a supplement

${savingsText}

As a licensed Medicare broker, I can help you:
✓ Understand exactly how these changes affect your coverage
✓ Compare all available alternatives side-by-side
✓ Find a plan that fits your doctors, medications, and budget
✓ Handle all the paperwork at no cost to you

Don't wait until the last minute. Contact me today for a free, no-obligation consultation.

Sincerely,
[Your Name]
Licensed Medicare Agent
[Phone] | [Email]

This is a solicitation for insurance. A licensed agent may contact you.`,
    callToAction: "Schedule Your Free Medicare Review Today",
    variables: {
      county: opportunity.county,
      state: opportunity.state,
      carrierName: primaryCarrier,
      terminatedPlanCount: opportunity.totalTerminatedPlans,
      alternativePlanCount: alternativeCount,
      estimatedOrphanedMembers: opportunity.estimatedOrphanedMembers,
    },
  };
}

/**
 * Generate ad copy for different platforms
 */
export function generateAdCopy(
  opportunity: MarketOpportunity,
  platform: "facebook" | "google" | "generic" = "generic"
): AdCopyTemplate {
  const primaryCarrier = opportunity.exitingCarriers[0]?.carrier || "Your carrier";

  switch (platform) {
    case "facebook":
      // Use member count for more impactful messaging if available
      const fbImpactText = opportunity.estimatedOrphanedMembers
        ? `Over ${opportunity.estimatedOrphanedMembers.toLocaleString()} local residents are affected.`
        : `${opportunity.totalTerminatedPlans} plan${opportunity.totalTerminatedPlans > 1 ? "s are" : " is"} affected.`;

      return {
        platform: "facebook",
        headline: opportunity.estimatedOrphanedMembers
          ? `${opportunity.estimatedOrphanedMembers.toLocaleString()} ${opportunity.county} County Residents Affected`
          : `${opportunity.county} County Medicare Alert`,
        primaryText: `⚠️ Attention ${opportunity.county} County residents: ${primaryCarrier} is making changes to Medicare Advantage plans in your area for 2026.

${fbImpactText} If you're enrolled, you have options - but you need to act during the enrollment period.

I'm a local Medicare specialist who can help you:
✅ Understand your options
✅ Compare ${opportunity.totalAlternativePlans}+ alternative plans
✅ Find coverage that fits YOUR needs
✅ No cost for my services

Don't get stuck in a plan you didn't choose. Click below to schedule a free review.`,
        description: "Free Medicare Plan Review - No Obligation",
        callToAction: "Learn More",
      };

    case "google":
      return {
        platform: "google",
        headline: `${opportunity.county} Medicare Plan Changes 2026`,
        primaryText: `${primaryCarrier} changing plans in ${opportunity.county} County. Compare ${opportunity.totalAlternativePlans}+ alternatives. Free Medicare review from local licensed agent.`,
        description: `${opportunity.totalTerminatedPlans} plans affected. Get help choosing the right Medicare Advantage plan for 2026.`,
        callToAction: "Get Free Review",
      };

    default:
      return {
        platform: "generic",
        headline: `Medicare Advantage Changes in ${opportunity.county} County`,
        primaryText: `${primaryCarrier} is making changes to Medicare Advantage coverage in ${opportunity.county} County for 2026. ${opportunity.totalTerminatedPlans} plan${opportunity.totalTerminatedPlans > 1 ? "s are" : " is"} affected.

As a licensed Medicare agent, I can help you compare ${opportunity.totalAlternativePlans} alternative plans and find the right fit for your needs - at no cost to you.

Contact me today for a free Medicare plan review.`,
        callToAction: "Schedule Free Review",
      };
  }
}

/**
 * Generate talking points for phone outreach
 */
export function generateTalkingPoints(opportunity: MarketOpportunity): TalkingPoint[] {
  const primaryCarrier = opportunity.exitingCarriers[0]?.carrier || "Your current carrier";
  const points: TalkingPoint[] = [];

  // Opening hook - use member count if available
  const impactContext = opportunity.estimatedOrphanedMembers
    ? `${primaryCarrier} has announced changes affecting approximately ${opportunity.estimatedOrphanedMembers.toLocaleString()} Medicare Advantage members in your area.`
    : `${primaryCarrier} has announced changes affecting ${opportunity.totalTerminatedPlans} plan${opportunity.totalTerminatedPlans > 1 ? "s" : ""} in your area.`;

  points.push({
    topic: "Opening",
    point: `I'm reaching out to ${opportunity.county} County residents about important Medicare Advantage changes for 2026.`,
    context: impactContext,
  });

  // The problem
  points.push({
    topic: "The Situation",
    point: `If you're enrolled in one of the affected plans, you may be automatically moved to a different plan - one you didn't choose.`,
    context: "Many people don't realize they have options until it's too late to make a change.",
  });

  // Available alternatives
  points.push({
    topic: "Your Options",
    point: `There are ${opportunity.totalAlternativePlans} alternative plans available in ${opportunity.county} County for 2026.`,
    context: opportunity.alternativeCarriers.length > 0
      ? `Top carriers include ${opportunity.alternativeCarriers.slice(0, 3).map(c => c.carrier).join(", ")}.`
      : "I can help you compare all available options.",
  });

  // Premium angle (if applicable)
  if (opportunity.premiumSavingsOpportunity && opportunity.premiumSavingsOpportunity > 0) {
    points.push({
      topic: "Potential Savings",
      point: `Alternative plans in your area average $${opportunity.premiumSavingsOpportunity.toFixed(0)} less per month than the plans being discontinued.`,
      context: "This could mean significant savings over the year while maintaining quality coverage.",
    });
  }

  // Star ratings (if good alternatives exist)
  const highRatedCarriers = opportunity.alternativeCarriers.filter(
    c => c.avgStarRating && c.avgStarRating >= 4
  );
  if (highRatedCarriers.length > 0) {
    points.push({
      topic: "Quality Options",
      point: `Several 4+ star rated plans are available in your area.`,
      context: `${highRatedCarriers.map(c => c.carrier).join(", ")} offer${highRatedCarriers.length === 1 ? "s" : ""} highly-rated plans.`,
    });
  }

  // Value proposition
  points.push({
    topic: "How I Can Help",
    point: "As a licensed Medicare agent, I can compare all your options and help you find the best fit - at no cost to you.",
    context: "My services are free because insurance companies compensate me directly.",
  });

  // Urgency
  points.push({
    topic: "Timing",
    point: "The Annual Enrollment Period is the best time to make changes to your Medicare coverage.",
    context: "Acting now gives you time to review all options and make an informed decision.",
  });

  // Close
  points.push({
    topic: "Next Step",
    point: "I'd like to schedule a brief call to review your current coverage and show you what alternatives are available.",
    context: "It takes about 15-20 minutes and there's no obligation.",
  });

  return points;
}

/**
 * Get compliance disclaimer text
 */
export function getComplianceDisclaimer(): string {
  return `This is a solicitation for insurance. A licensed insurance agent may contact you.
Medicare has neither reviewed nor endorsed this information. Not connected with or endorsed by
the United States government or the federal Medicare program. We do not offer every plan
available in your area. Any information we provide is limited to those plans we do offer in
your area. Please contact Medicare.gov or 1-800-MEDICARE to get information on all of your options.`;
}

/**
 * Get SMS/text message template (short form)
 */
export function generateSmsTemplate(opportunity: MarketOpportunity): string {
  const primaryCarrier = opportunity.exitingCarriers[0]?.carrier || "Your Medicare plan";

  return `${opportunity.county} County Medicare Alert: ${primaryCarrier} is making plan changes for 2026. ${opportunity.totalAlternativePlans} alternatives available. Free help comparing options from local licensed agent. Reply YES for info or call [PHONE]. Msg rates may apply.`;
}
