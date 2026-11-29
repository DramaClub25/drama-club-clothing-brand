
import fs from "node:fs";
import path from "node:path";

type Product = {
  id: string;
  name: string;
  slug: string;
  category: string;
  imageReferences: string[];
};

const CONCURRENCY = 5;
const RETRIES = 2;

function safeFilename(value: string) {
  return value.replace(/[^a-zA-Z0-9._-]/g, "_");
}

function getImageUrl(reference: string) {
  if (reference.startsWith("https://")) return reference;

  return `https://static.wixstatic.com/media/${reference}`;
}

async function downloadImage(
  url: string,
  outputPath: string
) {
  for (let attempt = 0; attempt <= RETRIES; attempt++) {
    try {
      const response = await fetch(url);

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const contentType = response.headers.get("content-type");

      if (!contentType?.startsWith("image/")) {
        throw new Error(`Unexpected content type: ${contentType}`);
      }

      const buffer = Buffer.from(await response.arrayBuffer());

      if (buffer.length === 0) {
        throw new Error("Downloaded file is empty");
      }

      fs.writeFileSync(outputPath, buffer);
      return buffer.length;
    } catch (error) {
      if (attempt === RETRIES) throw error;

      await new Promise((resolve) =>
        setTimeout(resolve, 1000 * (attempt + 1))
      );
    }
  }

  throw new Error("Download failed");
}

async function main() {
  const category = process.argv[2];

  if (!category) {
    throw new Error(
      'Please provide a category, e.g. "Shirts"'
    );
  }

  const manifestPath = path.join(
    process.cwd(),
    "tmp/wix-import-manifest.json"
  );

  const products: Product[] = JSON.parse(
    fs.readFileSync(manifestPath, "utf8")
  );

  const categoryProducts = products.filter(
    (product) => product.category === category
  );

  if (categoryProducts.length === 0) {
    throw new Error(`No approved products found in "${category}"`);
  }

  const outputDir = path.join(
    process.cwd(),
    "tmp/wix-images",
    safeFilename(category)
  );

  fs.mkdirSync(outputDir, { recursive: true });

  const downloads = new Map<
    string,
    { url: string; filename: string }
  >();

  const productRecords = categoryProducts.map((product) => {
    const references = [...new Set(product.imageReferences || [])];

    const localFiles = references.map((reference) => {
      const filename = safeFilename(path.basename(reference));

      if (!downloads.has(filename)) {
        downloads.set(filename, {
          url: getImageUrl(reference),
          filename,
        });
      }

      return filename;
    });

    return {
      id: product.id,
      name: product.name,
      slug: product.slug,
      category: product.category,
      imageReferences: references,
      localFiles,
    };
  });

  const imageList = [...downloads.values()];
  let completed = 0;
  let failed = 0;
  let totalBytes = 0;

  console.log("\nWIX CATEGORY IMAGE DOWNLOAD");
  console.log("---------------------------");
  console.log("Category:", category);
  console.log("Approved products:", categoryProducts.length);
  console.log("Unique images:", imageList.length);
  console.log("Output:", outputDir);
  console.log("Concurrency:", CONCURRENCY);
  console.log("\nStarting downloads...\n");

  for (let i = 0; i < imageList.length; i += CONCURRENCY) {
    const batch = imageList.slice(i, i + CONCURRENCY);

    const results = await Promise.all(
      batch.map(async (image) => {
        const outputPath = path.join(
          outputDir,
          image.filename
        );

        if (fs.existsSync(outputPath)) {
          return { filename: image.filename, status: "existing", bytes: 0 };
        }

        try {
          const bytes = await downloadImage(
            image.url,
            outputPath
          );

          return {
            filename: image.filename,
            status: "downloaded",
            bytes,
          };
        } catch (error) {
          return {
            filename: image.filename,
            status: "failed",
            bytes: 0,
            error:
              error instanceof Error
                ? error.message
                : String(error),
          };
        }
      })
    );

    for (const result of results) {
      completed++;

      if (result.status === "failed") {
        failed++;
        console.error(
          `FAILED: ${result.filename} — ${result.error}`
        );
      } else {
        totalBytes += result.bytes;
      }
    }

    console.log(
      `Processed ${completed}/${imageList.length} images`
    );
  }

  const downloadManifest = {
    category,
    productCount: categoryProducts.length,
    uniqueImageCount: imageList.length,
    successfulDownloads: completed - failed,
    failedDownloads: failed,
    products: productRecords,
  };

  fs.writeFileSync(
    path.join(outputDir, "download-manifest.json"),
    JSON.stringify(downloadManifest, null, 2)
  );

  console.log("\nDOWNLOAD SUMMARY");
  console.log("----------------");
  console.log("Products:", categoryProducts.length);
  console.log("Unique images:", imageList.length);
  console.log("Processed:", completed);
  console.log("Failed:", failed);
  console.log(
    "Downloaded size:",
    (totalBytes / 1024 / 1024).toFixed(2),
    "MB"
  );
  console.log("Manifest saved.");
  console.log("Folder:", outputDir);

  if (failed > 0) {
    process.exitCode = 1;
  }
}

main().catch((error) => {
  console.error("\nERROR:", error.message);
  process.exit(1);
});
