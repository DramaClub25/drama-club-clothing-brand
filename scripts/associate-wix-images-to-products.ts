
import fs from "node:fs";
import path from "node:path";
import { loadEnvConfig } from "@next/env";
import { createClient } from "@supabase/supabase-js";

loadEnvConfig(process.cwd());

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SUPABASE_SECRET_KEY = process.env.SUPABASE_SECRET_KEY;

const MANIFEST_PATH = path.join(
  process.cwd(),
  "tmp/wix-images/master-upload-manifest.json"
);

const EXPECTED_PRODUCTS = 373;
const EXECUTE = process.argv.includes("--execute");

if (!SUPABASE_URL || !SUPABASE_SECRET_KEY) {
  throw new Error("Missing Supabase environment variables.");
}

if (!fs.existsSync(MANIFEST_PATH)) {
  throw new Error(`Master manifest not found: ${MANIFEST_PATH}`);
}

const supabase = createClient(
  SUPABASE_URL,
  SUPABASE_SECRET_KEY,
  {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  }
);

type ManifestImage = {
  filename: string;
  url: string | null;
  storagePath: string | null;
  status: string;
};

type ManifestProduct = {
  id: string;
  name: string;
  slug: string;
  category: string;
  images: ManifestImage[];
};

type MasterManifest = {
  totalProducts: number;
  totalUniqueImages: number;
  failed: number;
  products: Record<string, ManifestProduct>;
};

type DatabaseProduct = {
  id: string;
  name: string;
  image: string | null;
  images: Array<{
    src: string;
    label?: string;
  }> | null;
};

async function main() {
  const manifest: MasterManifest = JSON.parse(
    fs.readFileSync(MANIFEST_PATH, "utf8")
  );

  const products = Object.values(manifest.products);

  console.log("\nWIX IMAGE ASSOCIATION");
  console.log("-----------------------------");
  console.log("Mode:", EXECUTE ? "LIVE UPDATE" : "DRY RUN");
  console.log("Manifest products:", products.length);
  console.log("Manifest images:", manifest.totalUniqueImages);
  console.log("Manifest failures:", manifest.failed);

  // Validate the master manifest before touching the database.
  if (products.length !== EXPECTED_PRODUCTS) {
    throw new Error(
      `Expected ${EXPECTED_PRODUCTS} products, found ${products.length}.`
    );
  }

  if (manifest.totalProducts !== EXPECTED_PRODUCTS) {
    throw new Error(
      `Manifest totalProducts is ${manifest.totalProducts}, not ${EXPECTED_PRODUCTS}.`
    );
  }

  if (manifest.failed !== 0) {
    throw new Error(
      `Manifest reports ${manifest.failed} failed uploads.`
    );
  }

  const productIds = new Set<string>();
  let totalImageAssociations = 0;

  for (const product of products) {
    if (!product.id || !product.name) {
      throw new Error("A manifest product is missing its ID or name.");
    }

    if (productIds.has(product.id)) {
      throw new Error(`Duplicate product ID: ${product.id}`);
    }

    productIds.add(product.id);

    if (!product.images?.length) {
      throw new Error(
        `No images found for ${product.name} (${product.id}).`
      );
    }

    for (const image of product.images) {
      if (
        image.status !== "uploaded" &&
        image.status !== "existing"
      ) {
        throw new Error(
          `Image is not uploaded: ${product.name} / ${image.filename}`
        );
      }

      if (
        !image.url ||
        !image.url.startsWith(`${SUPABASE_URL}/storage/v1/object/public/product-images/`)
      ) {
        throw new Error(
          `Invalid Supabase image URL: ${product.name} / ${image.filename}`
        );
      }

      if (!image.storagePath) {
        throw new Error(
          `Missing storage path: ${product.name} / ${image.filename}`
        );
      }

      totalImageAssociations++;
    }
  }

  console.log("Manifest validation: PASSED");
  console.log("Image associations:", totalImageAssociations);

  // Fetch the matching database records.
  const databaseProducts: DatabaseProduct[] = [];

  for (let i = 0; i < products.length; i += 100) {
    const ids = products
      .slice(i, i + 100)
      .map((product) => product.id);

    const { data, error } = await supabase
      .from("products")
      .select("id, name, image, images")
      .in("id", ids);

    if (error) {
      throw new Error(`Database lookup failed: ${error.message}`);
    }

    databaseProducts.push(...(data || []));
  }

  const databaseById = new Map(
    databaseProducts.map((product) => [product.id, product])
  );

  const updates: {
    id: string;
    name: string;
    image: string;
    images: { src: string; label: string }[];
  }[] = [];

  const protectedProducts: string[] = [];
  const missingProducts: string[] = [];

  for (const manifestProduct of products) {
    const databaseProduct = databaseById.get(manifestProduct.id);

    if (!databaseProduct) {
      missingProducts.push(manifestProduct.id);
      continue;
    }

    if (databaseProduct.name !== manifestProduct.name) {
      throw new Error(
        `Name mismatch for ${manifestProduct.id}: database="${databaseProduct.name}", manifest="${manifestProduct.name}"`
      );
    }

    const hasPrimaryImage = Boolean(databaseProduct.image);
    const hasGallery =
      Array.isArray(databaseProduct.images) &&
      databaseProduct.images.length > 0;

    // Never overwrite existing product photography.
    if (hasPrimaryImage || hasGallery) {
      protectedProducts.push(manifestProduct.id);
      continue;
    }

    const gallery = manifestProduct.images.map((image, index) => ({
      src: image.url!,
      label: `Image ${index + 1}`,
    }));

    updates.push({
      id: manifestProduct.id,
      name: manifestProduct.name,
      image: gallery[0].src,
      images: gallery,
    });
  }

  if (missingProducts.length > 0) {
    throw new Error(
      `Missing database products: ${missingProducts.join(", ")}`
    );
  }

  if (protectedProducts.length > 0) {
    throw new Error(
      `${protectedProducts.length} products already have images. Refusing to overwrite them. IDs: ${protectedProducts.join(", ")}`
    );
  }

  if (updates.length !== EXPECTED_PRODUCTS) {
    throw new Error(
      `Expected ${EXPECTED_PRODUCTS} updates, found ${updates.length}.`
    );
  }

  console.log("\nDATABASE VALIDATION");
  console.log("-----------------------------");
  console.log("Matching database products:", databaseProducts.length);
  console.log("Ready for image association:", updates.length);
  console.log("Existing products protected:", protectedProducts.length);
  console.log("Missing products:", missingProducts.length);

  if (!EXECUTE) {
    console.log("\nDRY RUN COMPLETE");
    console.log("-----------------------------");
    console.log("No database records changed.");
    console.log("Primary images ready:", updates.length);
    console.log("Gallery image associations:", totalImageAssociations);
    console.log("\nReview these results before using --execute.");
    return;
  }

  // Update only the two image fields.
  let completed = 0;

  for (const update of updates) {
    const { data, error } = await supabase
      .from("products")
      .update({
        image: update.image,
        images: update.images,
      })
      .eq("id", update.id)
      .is("image", null)
      .eq("images", "[]")
      .select("id");

    if (error) {
      throw new Error(
        `Update failed for ${update.name} (${update.id}): ${error.message}. ${completed} products updated before failure.`
      );
    }

    if (!data || data.length !== 1) {
      throw new Error(
        `Safety check stopped the update for ${update.id}. ${completed} products updated before failure.`
      );
    }

    completed++;

    if (completed % 25 === 0 || completed === updates.length) {
      console.log(
        `Associated images for ${completed}/${updates.length} products...`
      );
    }
  }

  console.log("\nIMAGE ASSOCIATION COMPLETE");
  console.log("-----------------------------");
  console.log("Products updated:", completed);
  console.log("Gallery image associations:", totalImageAssociations);
  console.log("Existing products overwritten: 0");
  console.log("Product names, prices and inventory changed: 0");
}

main().catch((error) => {
  console.error("\nASSOCIATION ERROR:", error.message);
  process.exit(1);
});
