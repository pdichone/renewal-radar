/**
 * Convert CMS Medicare Advantage Plan Crosswalk to JSON
 *
 * Source: CMS 2026 Plan Crosswalk (PlanCrosswalk2026_10012025.txt)
 *
 * Status values in source:
 * - "Renewal Plan" - Plan continues unchanged
 * - "Consolidated Renewal Plan" - Merged into another plan (crosswalked)
 * - "Terminated/Non-renewed Contract" - Plan discontinued (orphaned)
 * - "Renewal Plan with SAR" - Service Area Reduction
 * - "Renewal Plan with SAE" - Service Area Expansion
 * - "New Plan" - New plan offering
 * - "Initial Contract" - New contract
 *
 * Usage:
 *   npx tsx scripts/convert-ma-crosswalk.ts \
 *     --input ~/Downloads/plan-crosswalk-2026/PlanCrosswalk2026_10012025.txt \
 *     --output ./public/data/ma/crosswalk
 */

import * as fs from "fs";
import * as path from "path";
import { updateMetadataTimestamp, markMACrosswalkAvailable } from "./utils/update-metadata";

interface CrosswalkEntry {
  previousContractId: string;
  previousPlanId: string;
  previousPlanName: string;
  currentContractId: string | null;
  currentPlanId: string | null;
  currentPlanName: string | null;
  status: "terminated" | "crosswalked" | "service_area_reduction" | "service_area_expansion" | "renewed";
  priority: 1 | 2 | 3 | 4 | 5;
  rawStatus: string;
}

// Map CMS status to our simplified status and priority
function mapStatus(rawStatus: string): { status: CrosswalkEntry["status"]; priority: CrosswalkEntry["priority"] } {
  const status = rawStatus.trim().toLowerCase();

  if (status.includes("terminated") || status.includes("non-renewed")) {
    return { status: "terminated", priority: 1 }; // URGENT - orphaned
  }
  if (status.includes("consolidated")) {
    return { status: "crosswalked", priority: 2 }; // HIGH - auto-moved
  }
  if (status.includes("sar") || status.includes("service area reduction")) {
    return { status: "service_area_reduction", priority: 3 }; // MEDIUM - may lose coverage
  }
  if (status.includes("sae") || status.includes("service area expansion")) {
    return { status: "service_area_expansion", priority: 4 }; // LOW - good news
  }
  // "Renewal Plan", "New Plan", "Initial Contract"
  return { status: "renewed", priority: 5 }; // SKIP - no action needed
}

function parseArgs(): { input: string; output: string } {
  const args = process.argv.slice(2);
  let input = "";
  let output = "./public/data/ma/crosswalk";

  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--input" && args[i + 1]) {
      input = args[i + 1];
      i++;
    } else if (args[i] === "--output" && args[i + 1]) {
      output = args[i + 1];
      i++;
    }
  }

  if (!input) {
    console.error("Usage: npx tsx scripts/convert-ma-crosswalk.ts --input <path-to-txt> [--output <output-dir>]");
    process.exit(1);
  }

  return { input, output };
}

function parseCrosswalkTSV(content: string): CrosswalkEntry[] {
  const lines = content.split("\n");
  const entries: CrosswalkEntry[] = [];

  // Skip header row
  for (let i = 1; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;

    const columns = line.split("\t");
    if (columns.length < 11) continue;

    const [
      previousContractId,
      previousPlanId,
      previousPlanName,
      _previousSnpType,
      _previousSnpInstitutional,
      currentContractId,
      currentPlanId,
      currentPlanName,
      _currentSnpType,
      _currentSnpInstitutional,
      rawStatus,
    ] = columns;

    const { status, priority } = mapStatus(rawStatus);

    entries.push({
      previousContractId: previousContractId.trim(),
      previousPlanId: previousPlanId.trim(),
      previousPlanName: previousPlanName.trim(),
      currentContractId: currentContractId === "TERMINATED" ? null : currentContractId.trim(),
      currentPlanId: currentPlanId === "TERMINATED" ? null : currentPlanId.trim(),
      currentPlanName: currentPlanName === "TERMINATED" ? null : currentPlanName.trim(),
      status,
      priority,
      rawStatus: rawStatus.trim(),
    });
  }

  return entries;
}

async function main() {
  const { input, output } = parseArgs();

  console.log(`Reading crosswalk from: ${input}`);

  // Read the TSV file
  const content = fs.readFileSync(input, "utf-8");
  const entries = parseCrosswalkTSV(content);

  console.log(`Parsed ${entries.length} crosswalk entries`);

  // Count by status
  const statusCounts = entries.reduce((acc, e) => {
    acc[e.status] = (acc[e.status] || 0) + 1;
    return acc;
  }, {} as Record<string, number>);

  console.log("\nStatus breakdown:");
  Object.entries(statusCounts)
    .sort((a, b) => b[1] - a[1])
    .forEach(([status, count]) => {
      console.log(`  ${status}: ${count}`);
    });

  // Count by priority
  const priorityCounts = entries.reduce((acc, e) => {
    acc[e.priority] = (acc[e.priority] || 0) + 1;
    return acc;
  }, {} as Record<number, number>);

  console.log("\nPriority breakdown:");
  const priorityLabels: Record<number, string> = {
    1: "URGENT (terminated)",
    2: "HIGH (crosswalked)",
    3: "MEDIUM (service area reduction)",
    4: "LOW (service area expansion)",
    5: "SKIP (renewed)",
  };
  Object.entries(priorityCounts)
    .sort((a, b) => Number(a[0]) - Number(b[0]))
    .forEach(([priority, count]) => {
      console.log(`  Priority ${priority} - ${priorityLabels[Number(priority)]}: ${count}`);
    });

  // Create output directory
  fs.mkdirSync(output, { recursive: true });

  // Write full crosswalk JSON
  const outputPath = path.join(output, "2025-2026-crosswalk.json");
  fs.writeFileSync(outputPath, JSON.stringify(entries, null, 2));
  console.log(`\nWrote full crosswalk to: ${outputPath}`);

  // Also create a filtered version with only actionable entries (priority 1-3)
  const actionableEntries = entries.filter(e => e.priority <= 3);
  const actionablePath = path.join(output, "2025-2026-crosswalk-actionable.json");
  fs.writeFileSync(actionablePath, JSON.stringify(actionableEntries, null, 2));
  console.log(`Wrote actionable crosswalk (${actionableEntries.length} entries) to: ${actionablePath}`);

  // Create a lookup map by contract_plan_id for fast lookups
  const lookupMap: Record<string, CrosswalkEntry> = {};
  entries.forEach(e => {
    const key = `${e.previousContractId}_${e.previousPlanId}`;
    lookupMap[key] = e;
  });
  const lookupPath = path.join(output, "2025-2026-crosswalk-lookup.json");
  fs.writeFileSync(lookupPath, JSON.stringify(lookupMap, null, 2));
  console.log(`Wrote lookup map to: ${lookupPath}`);

  // Update metadata.json with new timestamp and crosswalk info
  await markMACrosswalkAvailable([2025, 2026]);
  await updateMetadataTimestamp();
  console.log("Data version updated - clients will need re-analysis.");
}

main().catch(console.error);
