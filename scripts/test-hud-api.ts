/**
 * Test HUD API Integration
 * Run: npx tsx scripts/test-hud-api.ts
 */

import "dotenv/config";

async function testHudApi() {
  const apiKey = process.env.HUD_API_KEY;

  if (!apiKey) {
    console.error("❌ HUD_API_KEY not found in environment variables");
    console.log("Make sure your .env file contains: HUD_API_KEY=your_key_here");
    process.exit(1);
  }

  console.log("✓ HUD_API_KEY found");
  console.log(`  Key preview: ${apiKey.substring(0, 8)}...`);

  // Test with Washington state
  const state = "WA";
  const url = `https://www.huduser.gov/hudapi/public/usps?type=2&query=${state}`;

  console.log(`\nFetching ZIP-County data for ${state}...`);
  console.log(`URL: ${url}`);

  try {
    const response = await fetch(url, {
      headers: {
        Authorization: `Bearer ${apiKey}`,
      },
    });

    console.log(`\nResponse status: ${response.status} ${response.statusText}`);

    if (!response.ok) {
      const errorText = await response.text();
      console.error("❌ API Error:", errorText);
      return;
    }

    const data = await response.json();

    // Check response structure
    console.log("\n=== Response Structure ===");
    console.log("Top-level keys:", Object.keys(data));
    if (data.data) {
      console.log("data.data keys:", Object.keys(data.data));
    }

    // HUD API nests results under data.data.results
    const results = data.data?.results;
    if (results) {
      console.log(`✓ Found ${results.length} ZIP records`);

      // Show first 5 records
      console.log("\n=== Sample Records (first 5) ===");
      for (const record of results.slice(0, 5)) {
        console.log(`  ZIP: ${record.zip}, County FIPS: ${record.geoid}, City: ${record.city}, State: ${record.state}`);
        console.log(`    Residential Ratio: ${record.res_ratio}, Business Ratio: ${record.bus_ratio}`);
      }

      // Show King County ZIPs (FIPS 53033)
      const kingCountyZips = results.filter(
        (r: { geoid: string }) => r.geoid && r.geoid.startsWith("53033")
      );
      console.log(`\n=== King County (FIPS 53033) ===`);
      console.log(`Found ${kingCountyZips.length} ZIPs`);
      console.log("Sample ZIPs:", kingCountyZips.slice(0, 10).map((z: { zip: string; city: string }) => `${z.zip} (${z.city})`).join(", "));

      console.log("\n✅ HUD API integration working correctly!");
    } else {
      console.error("❌ No 'results' field in response");
      console.log("Response:", JSON.stringify(data, null, 2).substring(0, 500));
    }

  } catch (error) {
    console.error("❌ Error:", error);
  }
}

testHudApi();
