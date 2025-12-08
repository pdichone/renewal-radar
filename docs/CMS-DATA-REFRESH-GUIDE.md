# CMS Data Refresh Guide

This guide explains how to download and update the CMS data files that power Renewal Radar's danger detection and market opportunity features.

---

## Overview

Renewal Radar uses three main data sources from CMS (Centers for Medicare & Medicaid Services):

| Data | Purpose | Update Frequency |
|------|---------|-----------------|
| MA Landscape | Plan details, premiums, star ratings | Annually (October) |
| Plan Crosswalk | Plan terminations & renewals | Annually (October) |
| CPSC Enrollment | Member counts by plan/county | Monthly (~15th) |

Plus one supplementary source:
| Data | Purpose | Update Frequency |
|------|---------|-----------------|
| HUD ZIP Crosswalk | ZIP code to county mapping | Auto-cached |

---

## 1. MA Landscape File (Plan Details)

### What It Contains
- All Medicare Advantage plans available for the plan year
- Premiums (Part C and Part D)
- Star ratings
- Plan types (HMO, PPO, etc.)
- County coverage
- Benefits summary

### Where to Download

**URL:** https://www.cms.gov/medicare/coverage/prescription-drug-coverage

1. Navigate to the page above
2. Look for **"CY2026 Landscape"** in the Downloads section
3. Download the ZIP file
4. Extract the CSV file (contains both MA and Part D landscape data)

### How to Process

```bash
npx tsx scripts/convert-ma-landscape.ts \
  --input ~/Downloads/CY2026_Landscape.csv \
  --states WA,ID,OR \
  --output ./public/data/ma/2026
```

### Output Files
- `public/data/ma/2026/wa-plans.json`
- `public/data/ma/2026/id-plans.json`
- `public/data/ma/2026/or-plans.json`
- `public/data/ma/2026/stats.json`

### When to Update
- **Once per year** in October when CMS releases next year's plan data
- CMS typically releases preliminary data in late September, final in October

---

## 2. Plan Crosswalk File (Terminations & Renewals)

### What It Contains
- Mapping of current year plans to next year status
- Which plans are terminated (no successor)
- Which plans are crosswalked (auto-enrolled to different plan)
- Service area reductions/expansions

### Where to Download

**URL:** https://www.cms.gov/data-research/statistics-trends-and-reports/medicare-advantagepart-d-contract-and-enrollment-data/plan-crosswalks

1. Navigate to the page above
2. Look for **"PlanCrosswalk2026"** (or current transition year)
3. Download the TXT file (tab-separated format)

### How to Process

```bash
npx tsx scripts/convert-ma-crosswalk.ts \
  --input ~/Downloads/PlanCrosswalk2026.txt \
  --output ./public/data/ma/crosswalk
```

### Output Files
- `public/data/ma/crosswalk/2025-2026-crosswalk.json` - Full crosswalk
- `public/data/ma/crosswalk/2025-2026-crosswalk-actionable.json` - Only terminated/crosswalked
- `public/data/ma/crosswalk/2025-2026-crosswalk-lookup.json` - Quick lookup by contract_plan

### Crosswalk Status Values

| Status | Priority | What It Means |
|--------|----------|---------------|
| Terminated/Non-renewed Contract | URGENT | Plan is gone - client MUST pick new plan |
| Consolidated Renewal Plan | HIGH | Auto-crosswalked to different plan |
| Renewal Plan with SAR | MEDIUM | Service Area Reduction - may lose coverage |
| Renewal Plan with SAE | LOW | Service Area Expansion - good news |
| Renewal Plan | SKIP | No action needed |

### When to Update
- **Once per year** in October
- CMS releases crosswalk data around the same time as landscape files

---

## 3. CPSC Enrollment File (Member Counts)

### What It Contains
- Number of members enrolled in each plan
- Broken down by Contract, Plan, State, and County (CPSC)
- Used to calculate "X members affected" estimates

### Where to Download

**URL:** https://www.cms.gov/data-research/statistics-trends-and-reports/medicare-advantagepart-d-contract-and-enrollment-data/monthly-enrollment-contract/plan/state/county

1. Navigate to the page above
2. Look for the most recent month's file (e.g., **"Monthly Enrollment by CPSC 2025 11"**)
3. Download the ZIP file
4. Extract the CSV file (named like `CPSC_Enrollment_Info_2025_11.csv`)

### How to Process

```bash
npx tsx scripts/convert-enrollment-cpsc.ts \
  --input ~/Downloads/CPSC_Enrollment_Info_2025_11.csv \
  --states WA,ID,OR \
  --output ./public/data/ma/enrollment
```

### Output Files
- `public/data/ma/enrollment/cpsc-2025-11.json` - Enrollment data indexed by plan and county
- `public/data/ma/enrollment/county-fips-map.json` - County name to FIPS code lookup

### Privacy Note
CMS suppresses enrollment for plans with 10 or fewer members (shows "*" in the data). These are counted as 0 in our system.

### When to Update
- **Monthly** - CMS releases new data around the 15th of each month
- During AEP season (Oct 15 - Dec 7), consider updating weekly for freshest data

---

## 4. HUD ZIP Code Crosswalk (Auto-Cached)

### What It Contains
- Maps ZIP codes to county FIPS codes
- Residential vs business address ratios
- Used for direct mail targeting in Opportunities

### Setup (One Time)

1. Register for a free API key at: https://www.huduser.gov/hudapi/public/register
2. Add to your `.env` file:
   ```
   HUD_API_KEY=your_token_here
   ```

### How It Works
- Data is automatically fetched and cached on first use
- Cache file: `public/data/geo/zip-county-cache.json`
- Refreshes automatically when cache is stale (quarterly)

### Manual Preload (Optional)

```bash
npx tsx -e 'import { preloadZipData } from "./lib/data/zip-county"; preloadZipData(["WA", "ID", "OR"]);'
```

---

## Complete Refresh Workflow

### Annual Refresh (October)

Run these commands after downloading the new year's files:

```bash
# 1. Update landscape data (new 2027 plans, for example)
npx tsx scripts/convert-ma-landscape.ts \
  --input ~/Downloads/CY2027_Landscape.csv \
  --states WA,ID,OR \
  --output ./public/data/ma/2027

# 2. Update crosswalk data (2026→2027 transitions)
npx tsx scripts/convert-ma-crosswalk.ts \
  --input ~/Downloads/PlanCrosswalk2027.txt \
  --output ./public/data/ma/crosswalk

# 3. Update enrollment data (latest month)
npx tsx scripts/convert-enrollment-cpsc.ts \
  --input ~/Downloads/CPSC_Enrollment_Info_2025_10.csv \
  --states WA,ID,OR \
  --output ./public/data/ma/enrollment
```

### Monthly Refresh (During AEP)

```bash
# Update enrollment only
npx tsx scripts/convert-enrollment-cpsc.ts \
  --input ~/Downloads/CPSC_Enrollment_Info_2025_11.csv \
  --states WA,ID,OR \
  --output ./public/data/ma/enrollment
```

---

## After Running Scripts

1. **metadata.json is auto-updated** with new `lastUpdated` timestamp
2. **Brokers see "X clients need re-analysis"** on their dashboards
3. **Click "Re-analyze"** to update danger flags with latest data

---

## Troubleshooting

### "No opportunities found"
- Check if crosswalk data exists: `ls public/data/ma/crosswalk/`
- Verify enrollment data: `ls public/data/ma/enrollment/`
- Ensure plan data matches crosswalk contract IDs

### "0 members affected"
- Enrollment data may not have that plan (suppressed or too recent)
- Check FIPS code mapping in `county-fips-map.json`

### "Plan not found in crosswalk"
- Crosswalk only includes plans that existed in previous year
- New plans for the current year won't have crosswalk entries

### Script fails with parse error
- Check CSV/TXT file encoding (should be UTF-8)
- Verify file isn't corrupted (re-download if needed)
- Check column headers match expected format

---

## File Locations Summary

```
public/data/
├── ma/
│   ├── 2026/                    # Plan year data
│   │   ├── wa-plans.json
│   │   ├── id-plans.json
│   │   ├── or-plans.json
│   │   └── stats.json
│   ├── crosswalk/
│   │   ├── 2025-2026-crosswalk.json
│   │   ├── 2025-2026-crosswalk-actionable.json
│   │   └── 2025-2026-crosswalk-lookup.json
│   └── enrollment/
│       ├── cpsc-2025-11.json
│       └── county-fips-map.json
├── geo/
│   └── zip-county-cache.json
└── metadata.json                 # Data freshness tracking
```

---

## Support

If you encounter issues with CMS data files or processing scripts, check:
1. This documentation
2. The `CLAUDE.md` file for additional context
3. Script source code in `scripts/` directory
