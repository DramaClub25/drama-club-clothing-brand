
import fs from "node:fs";
import path from "node:path";

type WixProduct = {
  id: string;
  wixHandle: string;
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

type DuplicateCheck = {
  report: {
    wixProduct: {
      slug: string;
    };
    status: string;
  }[];
};

function main() {
  const previewPath = path.resolve("tmp/wix-import-preview.json");
  const duplicatePath = path.resolve("tmp/wix-duplicate-check.json");
  const outputPath = path.resolve("tmp/wix-import-manifest.json");

  if (!fs.existsSync(previewPath) || !fs.existsSync(duplicatePath)) {
    throw new Error(
      "Missing preview or duplicate-check file. Run both earlier scripts first."
    );
  }

  const products = JSON.parse(
    fs.readFileSync(previewPath, "utf8")
  ) as WixProduct[];

  const duplicateCheck = JSON.parse(
    fs.readFileSync(duplicatePath, "utf8")
  ) as DuplicateCheck;

  // Only products with no existing Supabase name match.
  const newSlugs = new Set(
    duplicateCheck.report
      .filter((item) => item.status === "NEW")
      .map((item) => item.wixProduct.slug)
  );

  const newProducts = products.filter((product) =>
    newSlugs.has(product.slug)
  );

  // Exclude products with unresolved catalog issues.
  const approvedProducts = newProducts.filter(
    (product) =>
      !product.reviewRequired &&
      Boolean(product.name.trim()) &&
      Boolean(product.category) &&
      product.price !== null &&
      Number.isFinite(product.price) &&
      product.imageReferences.length > 0
  );

  const excludedProducts = newProducts.filter(
    (product) => !approvedProducts.includes(product)
  );

  fs.writeFileSync(
    outputPath,
    JSON.stringify(approvedProducts, null, 2)
  );

  console.log("\nWIX IMPORT MANIFEST");
  console.log("-------------------");
  console.log(`Total Wix products: ${products.length}`);
  console.log(`Existing products protected: ${
    duplicateCheck.report.filter(
      (item) => item.status !== "NEW"
    ).length
  }`);
  console.log(`New products identified: ${newProducts.length}`);
  console.log(`Approved for manifest: ${approvedProducts.length}`);
  console.log(`Excluded for review: ${excludedProducts.length}`);

  console.log(`\nManifest saved to: ${outputPath}`);

  if (excludedProducts.length > 0) {
    console.log("\nEXCLUDED PRODUCTS");
    console.log("-----------------");

    for (const product of excludedProducts) {
      console.log(
        `${product.name} | ${product.reviewReasons.join(", ") || "Missing required information"}`
      );
    }
  }

  console.log(
    "\nManifest created. No database records were created or changed."
  );
}

main();
