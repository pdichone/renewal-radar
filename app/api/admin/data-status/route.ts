import { NextResponse } from "next/server";
import { promises as fs } from "fs";
import path from "path";

interface DataStatus {
  landscape: {
    lastUpdated: string | null;
    planCounts: { wa: number; id: number; or: number } | null;
  };
  crosswalk: {
    lastUpdated: string | null;
    totalEntries: number | null;
    actionableEntries: number | null;
  };
  enrollment: {
    lastUpdated: string | null;
    monthYear: string | null;
  };
  metadata: {
    lastUpdated: string | null;
  };
}

export async function GET() {
  try {
    const dataDir = path.join(process.cwd(), "public", "data");
    const status: DataStatus = {
      landscape: { lastUpdated: null, planCounts: null },
      crosswalk: { lastUpdated: null, totalEntries: null, actionableEntries: null },
      enrollment: { lastUpdated: null, monthYear: null },
      metadata: { lastUpdated: null },
    };

    // Check metadata.json
    try {
      const metadataPath = path.join(dataDir, "metadata.json");
      const metadataContent = await fs.readFile(metadataPath, "utf-8");
      const metadata = JSON.parse(metadataContent);
      status.metadata.lastUpdated = metadata.lastUpdated || null;
    } catch {
      // metadata.json doesn't exist
    }

    // Check landscape data
    try {
      const statsPath = path.join(dataDir, "ma", "2026", "stats.json");
      const statsContent = await fs.readFile(statsPath, "utf-8");
      const stats = JSON.parse(statsContent);
      status.landscape.lastUpdated = stats.generatedAt || null;
      status.landscape.planCounts = {
        wa: stats.byState?.WA || 0,
        id: stats.byState?.ID || 0,
        or: stats.byState?.OR || 0,
      };
    } catch {
      // stats.json doesn't exist
    }

    // Check crosswalk data
    try {
      const crosswalkPath = path.join(dataDir, "ma", "crosswalk", "2025-2026-crosswalk.json");
      const crosswalkStat = await fs.stat(crosswalkPath);
      status.crosswalk.lastUpdated = crosswalkStat.mtime.toISOString();

      const crosswalkContent = await fs.readFile(crosswalkPath, "utf-8");
      const crosswalk = JSON.parse(crosswalkContent);
      status.crosswalk.totalEntries = Array.isArray(crosswalk) ? crosswalk.length : 0;

      // Check actionable
      try {
        const actionablePath = path.join(dataDir, "ma", "crosswalk", "2025-2026-crosswalk-actionable.json");
        const actionableContent = await fs.readFile(actionablePath, "utf-8");
        const actionable = JSON.parse(actionableContent);
        status.crosswalk.actionableEntries = Array.isArray(actionable) ? actionable.length : 0;
      } catch {
        // actionable doesn't exist
      }
    } catch {
      // crosswalk doesn't exist
    }

    // Check enrollment data
    try {
      const enrollmentDir = path.join(dataDir, "ma", "enrollment");
      const files = await fs.readdir(enrollmentDir);
      const cpscFiles = files.filter(f => f.startsWith("cpsc-") && f.endsWith(".json"));

      if (cpscFiles.length > 0) {
        // Get the most recent one
        const sorted = cpscFiles.sort().reverse();
        const latestFile = sorted[0];
        const match = latestFile.match(/cpsc-(\d{4})-(\d{2})\.json/);
        if (match) {
          status.enrollment.monthYear = `${match[1]}-${match[2]}`;
        }

        const filePath = path.join(enrollmentDir, latestFile);
        const fileStat = await fs.stat(filePath);
        status.enrollment.lastUpdated = fileStat.mtime.toISOString();
      }
    } catch {
      // enrollment doesn't exist
    }

    return NextResponse.json(status);
  } catch (error) {
    console.error("Error getting data status:", error);
    return NextResponse.json(
      { error: "Failed to get data status" },
      { status: 500 }
    );
  }
}
