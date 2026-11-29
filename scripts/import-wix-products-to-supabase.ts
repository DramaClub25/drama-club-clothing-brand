
import fs from "node:fs";
import path from "node:path";
import { loadEnvConfig } from "@next/env";
import { createClient } from "@supabase/supabase-js";

type ManifestProduct = {
  id: string;
  name: string;
  slug: string;
  description: string;
  price: number | null;
  image: string | null;
  images: unknown[];
  imageReferences: string[];
  category: string | null;
  sizes: string[];
  is_active: boolean;
  stock_quantity: number;
  reviewRequired: boolean;
  reviewReasons: string[];
};

type ExistingProduct = {
  id: string;
  slug: string;
};

const EXPECTED_MANIFEST_COUNT = 373;
const BATCH_SIZE = 50;

async function main() {
  const execute = process.argv.includes("--execute");

  // Load environment variables from .env.local.
  loadEnvConfig(process.cwd());

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseSecretKey = process.env.SUPABASE_SECRET_KEY;

  if (!supabaseUrl || !supabaseSecretKey) {
    throw new Error("Missing Supabase environment variables.");
  }

  const supabase = createClient(supabaseUrl, supabaseSecretKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });

  const manifestPath = path.resolve(
    "tmp/wix-import-manifest.json"
  );

  if (!fs.existsSync(manifestPath)) {
    throw new Error("Wix import manifest not found.");
  }

  const manifest = JSON.parse(
    fs.readFileSync(manifestPath, "utf8")
  ) as ManifestProduct[];

  if (manifest.length !== EXPECTED_MANIFEST_COUNT) {
    throw new Error(
      `Expected ${EXPECTED_MANIFEST_COUNT} products, found ${manifest.length}. Import stopped.`
    );
  }

  // Validate manifest before contacting the database.
  const seenIds = new Set<string>();
  const seenSlugs = new Set<string>();

  for (const product of manifest) {
    if (
      !product.id ||
      !product.slug ||
      !product.name?.trim() ||
      !product.category ||
      product.price === null ||
      !Number.isFinite(product.price) ||
      product.reviewRequired ||
      !product.imageReferences?.length
    ) {
      throw new Error(
        `Invalid or unapproved manifest product: ${product.name || product.id}`
      );
    }

    if (seenIds.has(product.id) || seenSlugs.has(product.slug)) {
      throw new Error(
        `Duplicate ID or slug inside manifest: ${product.slug}`
      );
    }

    seenIds.add(product.id);
    seenSlugs.add(product.slug);
  }

  // Read existing product IDs and slugs.
  const existingProducts: ExistingProduct[] = [];
  const pageSize = 1000;
  let offset = 0;

  while (true) {
    const { data, error } = await supabase
      .from("products")
      .select("id, slug")
      .range(offset, offset + pageSize - 1);

    if (error) {
      throw new Error(
        `Unable to read existing products: ${error.message}`
      );
    }

    const page = (data || []) as ExistingProduct[];
    existingProducts.push(...page);

    if (page.length < pageSize) break;

    offset += pageSize;
  }

  const existingIds = new Set(
    existingProducts.map((product) => product.id)
  );

  const existingSlugs = new Set(
    existingProducts.map((product) => product.slug)
  );

  // Never overwrite existing products.
  const skipped: ManifestProduct[] = [];
  const ready: ManifestProduct[] = [];

  for (const product of manifest) {
    if (
      existingIds.has(product.id) ||
      existingSlugs.has(product.slug)
    ) {
      skipped.push(product);
    } else {
      ready.push(product);
    }
  }

  // Prepare database records.
  const records = ready.map((product) => ({
    id: product.id,
    name: product.name,
    slug: product.slug,
    description: product.description,
    price: product.price,
    image: null,
    images: [],
    category: product.category,
    sizes: product.sizes,
    colors: [],
    is_active: product.is_active,
    stock_quantity: 0,
  }));

  console.log("\nWIX SUPABASE IMPORT");
  console.log("-------------------");
  console.log(`Manifest products: ${manifest.length}`);
  console.log(`Existing Supabase products: ${existingProducts.length}`);
  console.log(`Ready to insert: ${records.length}`);
  console.log(`Skipped because already exist: ${skipped.length}`);
  console.log(`Batch size: ${BATCH_SIZE}`);
  console.log(`Mode: ${execute ? "LIVE IMPORT" : "DRY RUN"}`);

  if (skipped.length > 0) {
    console.log("\nSKIPPED PRODUCTS");
    for (const product of skipped) {
      console.log(`${product.name} | ${product.slug}`);
    }
  }

  if (!execute) {
    console.log("\nDry run complete. No database records changed.");
    console.log("Review the counts before running with --execute.");
    return;
  }

  let inserted = 0;

  for (let i = 0; i < records.length; i += BATCH_SIZE) {
    const batch = records.slice(i, i + BATCH_SIZE);

    const { data, error } = await supabase
      .from("products")
      .insert(batch)
      .select("id");

    if (error) {
      console.error(
        `Import stopped at batch ${Math.floor(i / BATCH_SIZE) + 1}:`,
        error.message
      );
      throw new Error(
        `${inserted} products inserted before the error. Review Supabase before retrying.`
      );
    }

    inserted += data?.length || 0;

    console.log(
      `Inserted ${inserted} of ${records.length} products...`
    );
  }

  console.log("\nIMPORT COMPLETE");
  console.log("----------------");
  console.log(`Inserted: ${inserted}`);
  console.log(`Skipped: ${skipped.length}`);
  console.log(`Existing products preserved: ${existingProducts.length}`);
  console.log("No existing products were updated or deleted.");
}

main().catch((error) => {
  console.error("\nIMPORT ERROR:", error.message);
  process.exitCode = 1;
});
