
import fs from "node:fs";
import path from "node:path";
import { parse } from "csv-parse/sync";

type WixRow = Record<string, string>;

const inputFile = process.argv[2] || "catalog_products.csv";
const outputFile = "tmp/wix-import-preview.json";

const categoryMap: Record<string, string> = {
  "T Shirts": "T-Shirts",
  "Womens'": "Femme",
  Hoodies: "Hoodies",
  Shirts: "Shirts",
  Accessories: "Accessories",
  Jackets: "Jackets",
  Bottoms: "Bottoms",
  "Knit Sweaters": "Knit Sweaters",
  Kids: "Kids",
};

// Product-specific category assignments for products
// that do not have a Wix collection assigned.
const productCategoryOverrides: Record<string, string> = {
  "unisex denim jacket": "Jackets",
  "unisex premium t-shirt": "T-Shirts",
  "unisex button shirt": "Shirts",
  "unisex bomber jacket": "Jackets",
  "knitted crew neck sweater": "Knit Sweaters",
  "wide-leg joggers": "Bottoms",
  "men's t-shirt": "T-Shirts",
  "youth short sleeve t-shirt": "T-Shirts",
  'drama club "big face" bandana (white)': "Accessories",
  'drama club brand "graphic schematic"hoodie': "Hoodies",
  "men's premium polo": "Shirts",
  "drama club brand eagle head hoodie": "Hoodies",
  "unisex hoodie": "Hoodies",
  "drama club classic hip hop hoodie vol. 16-respect bob's lion":
    "Hoodies",
  "classic drama club hoodie": "Hoodies",
  "drama club s*** stink pink sweat shirt": "Femme",
  "drama club brand s*** stink pink sweat pants": "Femme",
  '"it\'s time" classic sweatshirt by drama club brand': "Shirts",
  'the "muted ghost white" drama club hoodie': "Hoodies",
  "drama club purple eyes utility pack": "Accessories",
  'the drama club "prestigious" embroidered backpack': "Accessories",
  "drama club laptop sleeve": "Accessories",
  "drama club backpack-midnight sunset": "Accessories",
  "the commemorative joe gans collection drama club hoodie (black))":
    "Hoodies",
  "the commemorative joe gans drama club hoodie": "Hoodies",
  "respect bob's lion! drama club classic hip hop edition tee":
    "T-Shirts",
};

const validSizes = new Set([
  "3XS",
  "2XS",
  "XS",
  "S",
  "M",
  "L",
  "XL",
  "2XL",
  "3XL",
  "4XL",
  "5XL",
  "6XL",
]);

function normalizeName(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, " ");
}

function getCategory(collection: string, name: string): string | null {
  const normalizedProductName = normalizeName(name);

  // Product-specific assignments take priority.
  const override = productCategoryOverrides[normalizedProductName];

  if (override) {
    return override;
  }

  const collections = collection
    .split(";")
    .map((item) => item.trim())
    .filter(Boolean);

  // Women's products go into Femme.
  if (collections.includes("Womens'")) {
    return "Femme";
  }

  // Handle products with one collection.
  if (collections.length === 1) {
    return categoryMap[collections[0]] || null;
  }

  return null;
}

function getSizes(row: WixRow): string[] {
  const sizes = new Set<string>();

  for (let i = 1; i <= 6; i++) {
    const optionName = row[`productOptionName${i}`]?.trim();
    const optionDescription =
      row[`productOptionDescription${i}`] || "";

    // Only import sizes. Colors are intentionally ignored.
    if (optionName?.toLowerCase() !== "size") {
      continue;
    }

    optionDescription
      .split(";")
      .map((size) => size.trim().toUpperCase())
      .filter((size) => validSizes.has(size))
      .forEach((size) => sizes.add(size));
  }

  return [...sizes];
}

function makeSlug(name: string, handle: string): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

  const suffix = handle
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "")
    .slice(-8);

  return `${base || "product"}-${suffix}`;
}

function main() {
  const csvPath = path.resolve(inputFile);

  if (!fs.existsSync(csvPath)) {
    throw new Error(
      `CSV not found: ${csvPath}\n` +
        "Place catalog_products.csv in the project root or pass its path."
    );
  }

  const csv = fs.readFileSync(csvPath, "utf8");

  const rows = parse(csv, {
    columns: true,
    skip_empty_lines: true,
    bom: true,
    relax_column_count: true,
    trim: true,
  }) as WixRow[];

  // Only parent product rows are imported.
  const products = rows.filter(
    (row) => row.fieldType?.trim() === "Product"
  );

  const preview = products.map((row) => {
    const handle = row.handleId?.trim() || "";
    const name = row.name?.trim() || "";
    const collection = row.collection?.trim() || "";

    const mappedCategory = getCategory(collection, name);

    const imageReferences = (row.productImageUrl || "")
      .split(";")
      .map((image) => image.trim())
      .filter(Boolean);

    const reviewReasons: string[] = [];

    if (!mappedCategory) {
      reviewReasons.push(
        collection
          ? `Unmapped category: ${collection}`
          : "Missing category"
      );
    }

    if (normalizeName(name) === "i'm a product") {
      reviewReasons.push("Generic product name needs client review");
    }

    if (imageReferences.length === 0) {
      reviewReasons.push("Missing product image");
    }

    if (!handle) {
      reviewReasons.push("Missing Wix product handle");
    }

    const price = Number(row.price);

    if (!Number.isFinite(price)) {
      reviewReasons.push("Invalid price");
    }

    const slug = makeSlug(name, handle);

    return {
      source: "Wix",
      wixHandle: handle,
      id: slug,
      name,
      slug,
      description: row.description || "",
      price: Number.isFinite(price) ? price : null,

      // Image references are Wix source filenames, not usable URLs yet.
      image: null,
      images: [],
      imageReferences,

      category: mappedCategory,
      originalCollection: collection,

      // Sizes only. Colors are excluded.
      sizes: getSizes(row),

      // Preserve Wix visibility.
      is_active: row.visible?.toLowerCase() === "true",

      // Stock quantities are intentionally not imported.
      stock_quantity: 0,

      reviewRequired: reviewReasons.length > 0,
      reviewReasons,
    };
  });

  // Check for duplicate generated slugs.
  const seenSlugs = new Set<string>();

  for (const product of preview) {
    if (seenSlugs.has(product.slug)) {
      product.reviewRequired = true;
      product.reviewReasons.push("Duplicate generated slug");
    }

    seenSlugs.add(product.slug);
  }

  // Save preview JSON.
  fs.mkdirSync(path.dirname(outputFile), { recursive: true });

  fs.writeFileSync(
    outputFile,
    JSON.stringify(preview, null, 2)
  );

  const reviewProducts = preview.filter(
    (product) => product.reviewRequired
  );

  const readyProducts = preview.filter(
    (product) => !product.reviewRequired
  );

  console.log("\nWIX IMPORT PREVIEW");
  console.log("------------------");
  console.log(`CSV rows: ${rows.length}`);
  console.log(`Products found: ${preview.length}`);
  console.log(`Products needing review: ${reviewProducts.length}`);
  console.log(`Products ready for review: ${readyProducts.length}`);
  console.log(`Preview saved to: ${outputFile}`);

  console.log("\nCATEGORY SUMMARY");
  console.log("----------------");

  const categoryCounts = new Map<string, number>();

  for (const product of preview) {
    const category = product.category || "Needs category review";

    categoryCounts.set(
      category,
      (categoryCounts.get(category) || 0) + 1
    );
  }

  for (const [category, count] of categoryCounts) {
    console.log(`${category}: ${count}`);
  }

  console.log("\nFLAGGED PRODUCTS");
console.log("----------------");

    preview
    .filter((product) => product.reviewRequired)
    .forEach((product, index) => {
        console.log(
        `${index + 1}. ${product.name} | Category: ${
            product.category || "Needs review"
        } | Issues: ${product.reviewReasons.join(", ")}`
        );
    });

  console.log("\nREVIEW SUMMARY");
  console.log("--------------");

  const reasonCounts = new Map<string, number>();

  for (const product of reviewProducts) {
    for (const reason of product.reviewReasons) {
      reasonCounts.set(
        reason,
        (reasonCounts.get(reason) || 0) + 1
      );
    }
  }

  for (const [reason, count] of reasonCounts) {
    console.log(`${reason}: ${count}`);
  }

  console.log("\nNo database records were created or changed.");
}

main();
