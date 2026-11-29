
import fs from "node:fs";
import path from "node:path";
import { loadEnvConfig } from "@next/env";
import { createClient } from "@supabase/supabase-js";

loadEnvConfig(process.cwd());

type WixProduct = {
  id: string;
  name: string;
  slug: string;
  category: string | null;
  price: number | null;
  reviewRequired: boolean;
  reviewReasons: string[];
};

type ExistingProduct = {
  id: string;
  name: string;
  slug: string;
  category: string | null;
  price: number | null;
  is_active: boolean;
};

function normalizeName(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

function looseName(value: string): string {
  return normalizeName(value).replace(/[^a-z0-9]/g, "");
}

async function main() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secretKey = process.env.SUPABASE_SECRET_KEY;

  if (!supabaseUrl || !secretKey) {
    throw new Error(
      "Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SECRET_KEY."
    );
  }

  const previewPath = path.resolve("tmp/wix-import-preview.json");
  const outputPath = path.resolve("tmp/wix-duplicate-check.json");

  if (!fs.existsSync(previewPath)) {
    throw new Error(
      "Wix preview not found. Run the existing import preview script first."
    );
  }

  const wixProducts = JSON.parse(
    fs.readFileSync(previewPath, "utf8")
  ) as WixProduct[];

  const supabase = createClient(supabaseUrl, secretKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });

  // Read all existing products in batches.
  const existingProducts: ExistingProduct[] = [];
  const pageSize = 1000;

  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await supabase
      .from("products")
      .select("id, name, slug, category, price, is_active")
      .range(offset, offset + pageSize - 1);

    if (error) {
      throw new Error(`Supabase read failed: ${error.message}`);
    }

    const batch = (data || []) as ExistingProduct[];
    existingProducts.push(...batch);

    if (batch.length < pageSize) break;
  }

  const report = wixProducts.map((wixProduct) => {
    const exactMatches = existingProducts.filter(
      (existing) =>
        normalizeName(existing.name) ===
        normalizeName(wixProduct.name)
    );

    const possibleMatches =
      exactMatches.length === 0
        ? existingProducts.filter(
            (existing) =>
              looseName(existing.name) ===
              looseName(wixProduct.name)
          )
        : [];

    let status: string;

    if (exactMatches.length > 0) {
      status = "EXACT_NAME_MATCH";
    } else if (possibleMatches.length > 0) {
      status = "POSSIBLE_NAME_MATCH";
    } else {
      status = "NEW";
    }

    return {
      wixProduct: {
        name: wixProduct.name,
        slug: wixProduct.slug,
        category: wixProduct.category,
        price: wixProduct.price,
        reviewRequired: wixProduct.reviewRequired,
        reviewReasons: wixProduct.reviewReasons,
      },
      status,
      existingMatches: exactMatches.length
        ? exactMatches
        : possibleMatches,
    };
  });

  const summary = {
    wixProducts: wixProducts.length,
    existingSupabaseProducts: existingProducts.length,
    exactMatches: report.filter(
      (item) => item.status === "EXACT_NAME_MATCH"
    ).length,
    possibleMatches: report.filter(
      (item) => item.status === "POSSIBLE_NAME_MATCH"
    ).length,
    newProducts: report.filter(
      (item) => item.status === "NEW"
    ).length,
  };

  fs.writeFileSync(
    outputPath,
    JSON.stringify({ summary, report }, null, 2)
  );

  console.log("\nWIX / SUPABASE DUPLICATE CHECK");
  console.log("--------------------------------");
  console.log(`Wix products: ${summary.wixProducts}`);
  console.log(
    `Existing Supabase products: ${summary.existingSupabaseProducts}`
  );
  console.log(`Exact name matches: ${summary.exactMatches}`);
  console.log(`Possible name matches: ${summary.possibleMatches}`);
  console.log(`New products: ${summary.newProducts}`);
  console.log(`\nReport saved to: ${outputPath}`);

  console.log("\nMATCHES TO REVIEW");
  console.log("-----------------");

  for (const item of report.filter(
    (entry) => entry.status !== "NEW"
  )) {
    console.log(`\n${item.status}: ${item.wixProduct.name}`);

    for (const match of item.existingMatches) {
      console.log(
        `  Supabase: ${match.name} | ID: ${match.id} | Category: ${match.category}`
      );
    }
  }

  console.log("\nRead-only check complete. No database records changed.");
}

main().catch((error) => {
  console.error("\nComparison failed:");
  console.error(error);
  process.exit(1);
});
