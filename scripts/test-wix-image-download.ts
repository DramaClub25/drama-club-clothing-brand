
import fs from "node:fs";
import path from "node:path";

type WixProduct = {
  name: string;
  slug: string;
  category: string;
  imageReferences: string[];
};

async function main() {
  const previewPath = path.join(
    process.cwd(),
    "tmp/wix-import-preview.json"
  );

  const products: WixProduct[] = JSON.parse(
    fs.readFileSync(previewPath, "utf8")
  );

  const product = products.find(
    (item) =>
      item.category === "Shirts" &&
      item.imageReferences?.length > 0
  );

  if (!product) {
    throw new Error("No Shirts product with image references found.");
  }

  const filename = product.imageReferences[0];
  const imageUrl = `https://static.wixstatic.com/media/${filename}`;

  console.log("\nWIX IMAGE DOWNLOAD TEST");
  console.log("-----------------------");
  console.log("Product:", product.name);
  console.log("Slug:", product.slug);
  console.log("Image filename:", filename);
  console.log("URL:", imageUrl);

  const response = await fetch(imageUrl);

  if (!response.ok) {
    throw new Error(
      `Wix returned HTTP ${response.status}`
    );
  }

  const contentType = response.headers.get("content-type");

  if (!contentType?.startsWith("image/")) {
    throw new Error(
      `Unexpected content type: ${contentType}`
    );
  }

  const buffer = Buffer.from(await response.arrayBuffer());

  const outputDir = path.join(
    process.cwd(),
    "tmp/wix-images-test"
  );

  fs.mkdirSync(outputDir, { recursive: true });

  const outputPath = path.join(outputDir, filename);

  fs.writeFileSync(outputPath, buffer);

  console.log("\nDOWNLOAD SUCCESSFUL");
  console.log("Content type:", contentType);
  console.log("File size:", buffer.length, "bytes");
  console.log("Saved to:", outputPath);
}

main().catch((error) => {
  console.error("\nDOWNLOAD FAILED:", error.message);
  process.exit(1);
});
