import { NextRequest, NextResponse } from "next/server";
import { promises as fs } from "fs";
import path from "path";
import { exec } from "child_process";
import { promisify } from "util";

const execAsync = promisify(exec);

type DataType = "landscape" | "crosswalk" | "enrollment";

interface ProcessResult {
  success: boolean;
  message: string;
  details?: string;
  duration?: number;
}

export async function POST(request: NextRequest) {
  const startTime = Date.now();

  try {
    const formData = await request.formData();
    const file = formData.get("file") as File | null;
    const dataType = formData.get("dataType") as DataType | null;
    const states = formData.get("states") as string | null; // comma-separated

    if (!file) {
      return NextResponse.json(
        { error: "No file provided" },
        { status: 400 }
      );
    }

    if (!dataType || !["landscape", "crosswalk", "enrollment"].includes(dataType)) {
      return NextResponse.json(
        { error: "Invalid dataType. Must be: landscape, crosswalk, or enrollment" },
        { status: 400 }
      );
    }

    // Create temp directory if it doesn't exist
    const tempDir = path.join(process.cwd(), "temp");
    await fs.mkdir(tempDir, { recursive: true });

    // Save uploaded file to temp
    const buffer = Buffer.from(await file.arrayBuffer());
    const tempFilePath = path.join(tempDir, file.name);
    await fs.writeFile(tempFilePath, buffer);

    let command: string;
    let outputPath: string;
    const stateList = states || "WA,ID,OR";

    switch (dataType) {
      case "landscape":
        outputPath = path.join(process.cwd(), "public", "data", "ma", "2026");
        command = `npx tsx scripts/convert-ma-landscape.ts --input "${tempFilePath}" --states ${stateList} --output "${outputPath}"`;
        break;

      case "crosswalk":
        outputPath = path.join(process.cwd(), "public", "data", "ma", "crosswalk");
        command = `npx tsx scripts/convert-ma-crosswalk.ts --input "${tempFilePath}" --output "${outputPath}"`;
        break;

      case "enrollment":
        outputPath = path.join(process.cwd(), "public", "data", "ma", "enrollment");
        command = `npx tsx scripts/convert-enrollment-cpsc.ts --input "${tempFilePath}" --states ${stateList} --output "${outputPath}"`;
        break;

      default:
        throw new Error("Invalid data type");
    }

    // Run the conversion script
    try {
      const { stdout, stderr } = await execAsync(command, {
        cwd: process.cwd(),
        timeout: 300000, // 5 minute timeout
      });

      // Clean up temp file
      await fs.unlink(tempFilePath).catch(() => {});

      const duration = Date.now() - startTime;

      const result: ProcessResult = {
        success: true,
        message: `Successfully processed ${dataType} data`,
        details: stdout || stderr || "Processing complete",
        duration,
      };

      return NextResponse.json(result);
    } catch (execError) {
      // Clean up temp file on error too
      await fs.unlink(tempFilePath).catch(() => {});

      const error = execError as { stdout?: string; stderr?: string; message?: string };
      return NextResponse.json(
        {
          success: false,
          message: `Failed to process ${dataType} data`,
          details: error.stderr || error.stdout || error.message,
        },
        { status: 500 }
      );
    }
  } catch (error) {
    console.error("Error processing data:", error);
    return NextResponse.json(
      {
        success: false,
        message: "Failed to process uploaded file",
        details: error instanceof Error ? error.message : "Unknown error",
      },
      { status: 500 }
    );
  }
}
