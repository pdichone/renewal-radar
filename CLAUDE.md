# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

RenewalRadar is a Next.js application for insurance brokers to track Medicare Advantage and ACA plan changes between renewal years (2025→2026). It provides two core features:

1. **Danger Detection** - Flags existing clients whose plans are discontinued, have premium hikes >20%, or are affected by county exits
2. **Orphaned Client Leads** - Identifies market opportunities where carriers are exiting counties, showing estimated affected members and alternative plans

## Tech Stack

- **Framework:** Next.js 14+ (App Router)
- **Database:** Supabase Postgres with Drizzle ORM
- **UI:** shadcn/ui + Tailwind CSS
- **CSV Parsing:** papaparse
- **PDF Generation:** @react-pdf/renderer
- **Validation:** Zod + react-hook-form

## Commands

```bash
# Development
npm run dev          # Start dev server on localhost:3000

# Database
npm run db:generate  # Generate Drizzle migrations
npm run db:push      # Push schema changes to database
npm run db:studio    # Open Drizzle Studio for DB management
npm run db:seed      # Seed database with mock data

# Data Conversion Scripts
npx tsx scripts/convert-ma-landscape.ts --input <CSV> --states WA,ID,OR --output ./public/data/ma/2026
npx tsx scripts/convert-enrollment-cpsc.ts --input <CSV> --states WA,ID,OR --output ./public/data/ma/enrollment
npx tsx scripts/convert-ma-crosswalk.ts --input <TXT> --output ./public/data/ma/crosswalk

# Build & Deploy
npm run build        # Production build
npm run lint         # Run ESLint
```

---

# DATA SOURCES & ACQUISITION

## 1. Medicare Advantage Plan Data (Landscape File)

**What:** All MA plans available in 2026 with premiums, star ratings, benefits, and county coverage.

**Source:** CMS Medicare Plan Finder
- **URL:** https://www.cms.gov/data-research/statistics-trends-and-reports/medicare-advantagepart-d-contract-and-enrollment-data/ma-landscape-files
- **File:** `CY2026 MA Landscape Source File` (CSV, ~200MB)
- **Direct Download:** Look for "Landscape Source PUF" ZIP file

**How to Refresh:**
1. Download the latest Landscape CSV from CMS
2. Run: `npx tsx scripts/convert-ma-landscape.ts --input ~/Downloads/CY2026_Landscape.csv --states WA,ID,OR --output ./public/data/ma/2026`

**Output Files:**
- `public/data/ma/2026/wa-plans.json`
- `public/data/ma/2026/id-plans.json`
- `public/data/ma/2026/or-plans.json`
- `public/data/ma/2026/stats.json`

**Key Fields Used:**
| CSV Column | JSON Field | Description |
|------------|-----------|-------------|
| Contract ID | contractId | 5-char identifier (e.g., H0028) |
| Plan ID | planId | 3-digit plan number |
| Plan Name | planName | Marketing name |
| Organization Marketing Name | carrier | Insurance company |
| Plan Type | planType | HMO, PPO, PFFS, etc. |
| Part C Premium | partCPremium | Monthly premium |
| Overall Star Rating | overallStarRating | 1-5 stars |
| In Network MOOP | inNetworkMOOP | Max out-of-pocket |
| County | countyName | Service county |
| State | state | State abbreviation |

---

## 2. Plan Crosswalk Data (Terminations & Renewals)

**What:** Mapping of 2025 plans to their 2026 status - whether they renew, terminate, or crosswalk to a different plan.

**Source:** CMS Plan Crosswalks
- **URL:** https://www.cms.gov/data-research/statistics-trends-and-reports/medicare-advantagepart-d-contract-and-enrollment-data/plan-crosswalks
- **File:** `PlanCrosswalk2026_MMDDYYYY.txt` (Tab-separated)

**How to Refresh:**
1. Download the latest crosswalk TXT from CMS
2. Run: `npx tsx scripts/convert-ma-crosswalk.ts --input ~/Downloads/PlanCrosswalk2026.txt --output ./public/data/ma/crosswalk`

**Output Files:**
- `public/data/ma/crosswalk/2025-2026-crosswalk.json` - Full crosswalk
- `public/data/ma/crosswalk/2025-2026-crosswalk-actionable.json` - Only terminated/crosswalked
- `public/data/ma/crosswalk/2025-2026-crosswalk-lookup.json` - Quick lookup by contract_plan

**Status Values (Priority for Brokers):**
| Status | Priority | Meaning |
|--------|----------|---------|
| Terminated/Non-renewed Contract | 🔴 URGENT | Plan is gone - client MUST pick new plan |
| Consolidated Renewal Plan | 🟠 HIGH | Auto-crosswalked to different plan |
| Renewal Plan with SAR | 🟡 MEDIUM | Service Area Reduction - may lose coverage |
| Renewal Plan with SAE | 🟢 LOW | Service Area Expansion - good news |
| Renewal Plan | ⚪ SKIP | No action needed |

---

## 3. Enrollment Data (Member Counts by Plan/County)

**What:** How many members are enrolled in each plan, broken down by county. This powers the "~8,681 members affected" estimates.

**Source:** CMS Monthly Enrollment by CPSC (Contract/Plan/State/County)
- **URL:** https://www.cms.gov/data-research/statistics-trends-and-reports/medicare-advantagepart-d-contract-and-enrollment-data/monthly-enrollment-contract-plan-state-county
- **File:** `CPSC_Enrollment_Info_YYYY_MM.csv` (inside ZIP)
- **Update Frequency:** Monthly (around 15th of each month)

**How to Refresh:**
1. Download latest CPSC ZIP from CMS
2. Extract the CSV
3. Run: `npx tsx scripts/convert-enrollment-cpsc.ts --input ~/Downloads/CPSC_Enrollment_Info_2025_11.csv --states WA,ID,OR --output ./public/data/ma/enrollment`

**Output Files:**
- `public/data/ma/enrollment/cpsc-2025-11.json` - Enrollment data indexed by plan and county
- `public/data/ma/enrollment/county-fips-map.json` - County name → FIPS code lookup

**Data Structure:**
```typescript
{
  byPlan: {
    "H0028_001": {
      contractId: "H0028",
      planId: "001",
      counties: [{ fipsCode: "53033", enrollment: 1250, ... }],
      totalEnrollment: 5000
    }
  },
  byCounty: {
    "53033": {
      fipsCode: "53033",
      county: "King",
      state: "WA",
      plans: [{ contractId: "H0028", planId: "001", enrollment: 1250 }],
      totalEnrollment: 45000
    }
  }
}
```

**Privacy Note:** CMS suppresses enrollment for plans with 10 or fewer members (shows "*")

---

## 4. ZIP Code to County Mapping (For Mailer Targeting)

**What:** Maps ZIP codes to county FIPS codes with residential ratios. Used to estimate which ZIPs have the most affected members.

**Source:** HUD USPS ZIP Code Crosswalk API
- **API URL:** `https://www.huduser.gov/hudapi/public/usps?type=2&query={STATE}`
- **Docs:** https://www.huduser.gov/portal/dataset/uspszip-api.html
- **Auth:** Bearer token (requires free HUD API key)

**How to Get API Key:**
1. Go to: https://www.huduser.gov/hudapi/public/register
2. Create free account
3. Get API token
4. Add to `.env`: `HUD_API_KEY=your_token_here`

**How Data is Cached:**
- First request calls HUD API and saves to `public/data/geo/zip-county-cache.json`
- Subsequent requests load from cache file
- Cache includes all ZIPs for WA, ID, OR (~1,795 total)

**Response Structure:**
```json
{
  "WA": [
    {
      "zip": "98101",
      "countyFips": "53033",
      "city": "Seattle",
      "state": "WA",
      "residentialRatio": 0.95,
      "businessRatio": 0.03,
      "totalRatio": 1.0
    }
  ]
}
```

**To Manually Preload Cache:**
```bash
npx tsx -e 'import { preloadZipData } from "./lib/data/zip-county"; preloadZipData(["WA", "ID", "OR"]);'
```

---

## 5. ACA Plan Data (Under 65 Marketplace)

**What:** Individual/Family marketplace plans from Healthcare.gov

**Source:** CMS Plan Attributes PUF
- **URL:** https://www.cms.gov/marketplace/resources/data/public-use-files
- **Files:** `{STATE}Plans.csv`, `{STATE}Rates.csv`, `{STATE}ServiceAreas.csv`

**How to Refresh:**
```bash
npx tsx scripts/convert-aca-puf.ts \
  --plans ~/Downloads/WAPlans.csv \
  --rates ~/Downloads/WARates.csv \
  --service-areas ~/Downloads/WAServiceAreas.csv \
  --state WA --year 2025 --output ./public/data/aca/2025
```

**Output Files:**
- `public/data/aca/2025/wa-plans.json`
- `public/data/aca/2025/wa-service-areas.json`

---

# APPLICATION FEATURES & LOGIC

## Feature 1: Market Opportunities (Orphaned Client Leads)

**Purpose:** Identify counties where carriers are exiting or terminating plans, showing brokers where to find new clients.

**Page:** `/opportunities`
**API:** `GET /api/opportunities?states=WA,ID,OR`

### How It Works:

1. **Load Crosswalk Data** - Get all plans that are terminated or crosswalked
2. **Match to County** - Find which counties each terminated plan served
3. **Get Enrollment** - Look up member counts for each terminated plan
4. **Find Alternatives** - Get active plans still available in that county
5. **Calculate Score** - Rank opportunities by impact

### Opportunity Score Algorithm:

```typescript
function calculateOpportunityScore(
  orphanedMembers: number,
  terminatedPlanCount: number,
  alternativePlanCount: number,
  premiumSavingsOpportunity: number
): number {
  let score = 0;

  // Member count is primary driver (50 pts max)
  if (orphanedMembers >= 5000) score += 50;
  else if (orphanedMembers >= 2000) score += 40;
  else if (orphanedMembers >= 1000) score += 30;
  else if (orphanedMembers >= 500) score += 20;
  else if (orphanedMembers >= 100) score += 10;

  // Plan count fallback if no enrollment data (30 pts max)
  if (terminatedPlanCount >= 5) score += 30;
  else if (terminatedPlanCount >= 3) score += 25;
  // ...

  // Alternatives available (20 pts max)
  if (alternativePlanCount >= 5) score += 20;
  // ...

  return Math.min(score, 100);
}
```

### Key Files:
- `lib/analysis/opportunity-detector.ts` - Core detection logic
- `lib/data/enrollment-loader.ts` - Loads enrollment data
- `app/api/opportunities/route.ts` - API endpoint
- `app/(dashboard)/opportunities/page.tsx` - UI

---

## Feature 2: Marketing Templates

**Purpose:** Generate compliant marketing materials for orphaned client outreach.

### Templates Generated:

1. **Mailer Content** - Physical mail piece with carrier exit info
2. **Facebook Ad Copy** - Social media ad text
3. **Google Ad Copy** - Search ad text
4. **Talking Points** - Phone script for cold calls
5. **SMS Template** - Short text message

### Key File: `lib/marketing/templates.ts`

```typescript
// Generate mailer for an opportunity
generateMailerContent(opportunity: MarketOpportunity): MailerTemplate

// Generate ad copy
generateAdCopy(opportunity: MarketOpportunity, platform: "facebook" | "google"): AdCopyTemplate

// Generate phone script
generateTalkingPoints(opportunity: MarketOpportunity): TalkingPoint[]

// Get compliance disclaimer (required on all materials)
getComplianceDisclaimer(): string
```

---

## Feature 3: ZIP Code Targeting

**Purpose:** Identify top ZIP codes within a county for targeted mailer campaigns.

### How It Works:

1. **Get County ZIPs** - Fetch all ZIPs in a county from HUD data
2. **Get Residential Ratios** - Each ZIP has a % of addresses that are residential
3. **Estimate Distribution** - Distribute county enrollment proportionally by residential ratio
4. **Return Top ZIPs** - Show highest-enrollment ZIPs for targeting

### Key File: `lib/data/zip-county.ts`

```typescript
// Get all ZIPs in a county
getZipsInCounty(countyFips: string, state: string): Promise<ZipCountyMapping[]>

// Estimate enrollment per ZIP
estimateZipEnrollment(totalEnrollment: number, zips: ZipCountyMapping[]): Map<string, number>

// Get top ZIPs for targeting
getTopZipsInCounty(countyFips: string, state: string, totalEnrollment: number, limit: number)
```

---

## Feature 4: Danger Detection (Existing Client Risk)

**Purpose:** Flag existing clients whose plans are at risk.

**Page:** `/danger-list`
**API:** `GET /api/danger`

### Danger Types:

| Type | Trigger | Severity |
|------|---------|----------|
| `discontinued` | Plan terminated in crosswalk | 3 (High) |
| `premium_hike` | Premium increase >20% | 2-3 |
| `county_exit` | Plan exiting client's county | 3 (High) |
| `crosswalked` | Auto-enrolled to different plan | 2 (Medium) |
| `service_area_reduction` | Coverage area shrinking | 2 (Medium) |

### Key File: `lib/analysis/danger-detector.ts`

---

## Feature 5: Client CSV Upload

**Purpose:** Broker uploads their client list to analyze for risks.

**Page:** `/upload`
**API:** `POST /api/clients/upload`

### Expected CSV Columns:
- `name` - Client name
- `county` or `county_name` - County of residence
- `state` - State abbreviation
- `carrier` - Current insurance carrier
- `plan_name` - Current plan name

---

# DATA FILE STRUCTURE

```
public/data/
├── ma/                                    # Medicare Advantage
│   ├── 2026/                              # Plan year
│   │   ├── wa-plans.json                  # WA plans (3,500+ records)
│   │   ├── id-plans.json                  # ID plans
│   │   ├── or-plans.json                  # OR plans
│   │   └── stats.json                     # Summary statistics
│   ├── crosswalk/
│   │   ├── 2025-2026-crosswalk.json       # Full crosswalk data
│   │   ├── 2025-2026-crosswalk-actionable.json  # Terminated/crosswalked only
│   │   └── 2025-2026-crosswalk-lookup.json      # Quick lookup by ID
│   └── enrollment/
│       ├── cpsc-2025-11.json              # Member enrollment by plan/county
│       └── county-fips-map.json           # County name → FIPS lookup
├── aca/                                   # ACA Marketplace
│   └── 2025/
│       ├── wa-plans.json                  # WA ACA plans
│       ├── wa-service-areas.json          # WA service areas
│       ├── id-plans.json                  # ID ACA plans
│       └── id-service-areas.json          # ID service areas
├── geo/
│   └── zip-county-cache.json              # ZIP→County mapping (HUD API cache)
└── metadata.json                          # Data freshness info
```

---

# ENVIRONMENT VARIABLES

```bash
# Database (Required)
DATABASE_URL=postgresql://postgres:[PASSWORD]@db.[PROJECT].supabase.co:5432/postgres

# HUD API for ZIP code data (Required for ZIP targeting)
HUD_API_KEY=eyJ0eXAi...  # Get from https://www.huduser.gov/hudapi/public/register

# Optional
CMS_API_KEY=             # CMS Marketplace API key (if using live API)
ANTHROPIC_API_KEY=       # For AI-powered plan matching (future)
```

---

# DATA REFRESH SCHEDULE

| Data | Source | Refresh Frequency | When to Update |
|------|--------|-------------------|----------------|
| MA Landscape | CMS | Annually | October (when 2027 data releases) |
| Plan Crosswalk | CMS | Annually | October |
| Enrollment CPSC | CMS | Monthly | ~15th of each month |
| ZIP-County | HUD | Quarterly | Cache auto-updates |
| ACA Plans | CMS | Annually | November |

---

# TROUBLESHOOTING

### "No opportunities found"
- Check if crosswalk data exists: `ls public/data/ma/crosswalk/`
- Verify enrollment data: `ls public/data/ma/enrollment/`
- Ensure plan data matches crosswalk contract IDs

### "0 members affected"
- Enrollment data may not have that plan (suppressed or too recent)
- Check FIPS code mapping in `county-fips-map.json`

### "HUD API not working"
- Verify `HUD_API_KEY` is set in `.env`
- Check cache exists: `ls public/data/geo/zip-county-cache.json`
- Manually preload: `npx tsx -e 'import { preloadZipData } from "./lib/data/zip-county"; preloadZipData(["WA", "ID", "OR"]);'`

### "Plan not found in crosswalk"
- Crosswalk only includes plans that existed in 2025
- New 2026-only plans won't have crosswalk entries

---

# KEY THRESHOLDS

- Premium hike warning: >20%
- Premium hike severe: >35%
- Opportunity score thresholds: 80+ (hot), 60+ (medium), <60 (low)
- ZIP residential ratio minimum: 0.1 (10%)

---

# INITIAL SCOPE

- **States:** WA, ID, OR (Pacific Northwest)
- **Plan Types:** Medicare Advantage (MA), ACA Marketplace
- **Years:** 2025 → 2026 transition
