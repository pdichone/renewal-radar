/**
 * Script utility to update metadata.json after successful data conversion
 */

import { promises as fs } from "fs";
import path from "path";

interface DataMetadata {
  lastUpdated: string;
  dataVersion: string;
  aca: {
    states: string[];
    years: number[];
    hasCrosswalk: boolean;
    crosswalkYears: number[];
  };
  ma: {
    states: string[];
    years: number[];
    hasCrosswalk: boolean;
    crosswalkYears: number[];
  };
}

const METADATA_PATH = path.join(process.cwd(), "public/data/metadata.json");

export async function loadMetadata(): Promise<DataMetadata> {
  try {
    const content = await fs.readFile(METADATA_PATH, "utf-8");
    return JSON.parse(content) as DataMetadata;
  } catch (error) {
    // Return default if file doesn't exist
    return {
      lastUpdated: new Date().toISOString(),
      dataVersion: "1.0.0",
      aca: { states: [], years: [], hasCrosswalk: false, crosswalkYears: [] },
      ma: { states: [], years: [], hasCrosswalk: false, crosswalkYears: [] },
    };
  }
}

export async function saveMetadata(metadata: DataMetadata): Promise<void> {
  await fs.writeFile(METADATA_PATH, JSON.stringify(metadata, null, 2));
}

/**
 * Update the lastUpdated timestamp in metadata.json
 * Call this after successful data conversion to mark the data as fresh
 */
export async function updateMetadataTimestamp(): Promise<void> {
  const metadata = await loadMetadata();
  metadata.lastUpdated = new Date().toISOString();
  await saveMetadata(metadata);
  console.log(`\nMetadata updated: lastUpdated = ${metadata.lastUpdated}`);
}

/**
 * Update metadata to include a state for MA data
 */
export async function addMAState(state: string, year: number): Promise<void> {
  const metadata = await loadMetadata();

  if (!metadata.ma.states.includes(state)) {
    metadata.ma.states.push(state);
    metadata.ma.states.sort();
  }

  if (!metadata.ma.years.includes(year)) {
    metadata.ma.years.push(year);
    metadata.ma.years.sort((a, b) => b - a); // Sort descending
  }

  await saveMetadata(metadata);
}

/**
 * Update metadata to include a state for ACA data
 */
export async function addACAState(state: string, year: number): Promise<void> {
  const metadata = await loadMetadata();

  if (!metadata.aca.states.includes(state)) {
    metadata.aca.states.push(state);
    metadata.aca.states.sort();
  }

  if (!metadata.aca.years.includes(year)) {
    metadata.aca.years.push(year);
    metadata.aca.years.sort((a, b) => b - a);
  }

  await saveMetadata(metadata);
}

/**
 * Mark that MA crosswalk data is available
 */
export async function markMACrosswalkAvailable(years: number[]): Promise<void> {
  const metadata = await loadMetadata();
  metadata.ma.hasCrosswalk = true;
  metadata.ma.crosswalkYears = years;
  await saveMetadata(metadata);
}
