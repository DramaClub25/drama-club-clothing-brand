
import fs from "node:fs";
import path from "node:path";
import { loadEnvConfig } from "@next/env";
import { createClient } from "@supabase/supabase-js";

loadEnvConfig(process.cwd());

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SUPABASE_SECRET_KEY = process.env.SUPABASE_SECRET_KEY;

const BUCKET = "product-images";
const STORAGE_ROOT = "wix-migration";
const LOCAL_ROOT = path.join(process.cwd(), "tmp/wix-images");
const OUTPUT_PATH = path.join(
  LOCAL_ROOT,
  "master-upload-manifest.json"
);

const CONCURRENCY = 5;
const PAGE_SIZE = 500;

if (!SUPABASE_URL || !SUPABASE_SECRET_KEY) {
  throw new Error("Missing Supabase environment variables.");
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

type DownloadManifest = {
  category: string;
  productCount: number;
  uniqueImageCount: number;
  successfulDownloads: number;
  failedDownloads: number;
  products: {
    id: string;
    name: string;
    slug: string;
    category: string;
    imageReferences: string[];
    localFiles: string[];
  }[];
};

type UploadResult = {
  filename: string;
  storagePath: string;
  publicUrl: string;
  status: "uploaded" | "existing" | "failed";
  error?: string;
};

function getContentType(filename: string) {
  const extension = path.extname(filename).toLowerCase();

  const types: Record<string, string> = {
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".png": "image/png",
    ".webp": "image/webp",
    ".gif": "image/gif",
  };

  return types[extension] || "application/octet-stream";
}

async function listExistingFiles(folder: string) {
  const existing = new Set<string>();
  let offset = 0;

  while (true) {
    const { data, error } = await supabase.storage
      .from(BUCKET)
      .list(folder, {
        limit: PAGE_SIZE,
        offset,
      });

    if (error) {
      throw new Error(
        `Could not list Storage folder "${folder}": ${error.message}`
      );
    }

    for (const item of data || []) {
      if (item.name) existing.add(item.name);
    }

    if (!data || data.length < PAGE_SIZE) break;

    offset += PAGE_SIZE;
  }

  return existing;
}

async function main() {
  if (!fs.existsSync(LOCAL_ROOT)) {
    throw new Error(`Image folder not found: ${LOCAL_ROOT}`);
  }

  const categoryFolders = fs
    .readdirSync(LOCAL_ROOT, { withFileTypes: true })
    .filter(
      (entry) =>
        entry.isDirectory() &&
        fs.existsSync(
          path.join(LOCAL_ROOT, entry.name, "download-manifest.json")
        )
    )
    .map((entry) => entry.name);

  if (categoryFolders.length === 0) {
    throw new Error("No category download manifests found.");
  }

  console.log("\nWIX IMAGE SUPABASE UPLOAD");
  console.log("------------------------");
  console.log("Bucket:", BUCKET);
  console.log("Storage folder:", STORAGE_ROOT);
  console.log("Categories:", categoryFolders.length);
  console.log("Concurrency:", CONCURRENCY);

  const masterProducts: Record<string, any> = {};
  const allResults: UploadResult[] = [];

  let totalProducts = 0;
  let totalImages = 0;
  let totalUploaded = 0;
  let totalExisting = 0;
  let totalFailed = 0;

  for (const category of categoryFolders) {
    const categoryDir = path.join(LOCAL_ROOT, category);
    const manifestPath = path.join(
      categoryDir,
      "download-manifest.json"
    );

    const manifest: DownloadManifest = JSON.parse(
      fs.readFileSync(manifestPath, "utf8")
    );

    const storageFolder = `${STORAGE_ROOT}/${category}`;

    console.log(`\nCATEGORY: ${category}`);
    console.log("------------------------------");
    console.log("Products:", manifest.productCount);
    console.log("Unique images:", manifest.uniqueImageCount);

    const filenames = [
      ...new Set(
        manifest.products.flatMap((product) => product.localFiles)
      ),
    ];

    const existingFiles = await listExistingFiles(storageFolder);

    const pending = filenames.filter(
      (filename) => !existingFiles.has(filename)
    );

    console.log("Already in Storage:", existingFiles.size);
    console.log("Need uploading:", pending.length);

    const results = new Map<string, UploadResult>();

    // Existing files still receive their public URL in the mapping.
    for (const filename of filenames) {
      if (existingFiles.has(filename)) {
        const storagePath = `${storageFolder}/${filename}`;
        const { data } = supabase.storage
          .from(BUCKET)
          .getPublicUrl(storagePath);

        results.set(filename, {
          filename,
          storagePath,
          publicUrl: data.publicUrl,
          status: "existing",
        });
      }
    }

    let processed = 0;

    for (let i = 0; i < pending.length; i += CONCURRENCY) {
      const batch = pending.slice(i, i + CONCURRENCY);

      const batchResults = await Promise.all(
        batch.map(async (filename): Promise<UploadResult> => {
          const localPath = path.join(categoryDir, filename);
          const storagePath = `${storageFolder}/${filename}`;

          if (!fs.existsSync(localPath)) {
            return {
              filename,
              storagePath,
              publicUrl: "",
              status: "failed",
              error: "Local file not found",
            };
          }

          try {
            const fileBuffer = fs.readFileSync(localPath);

            const { error } = await supabase.storage
              .from(BUCKET)
              .upload(storagePath, fileBuffer, {
                contentType: getContentType(filename),
                upsert: false,
              });

            if (error) {
              throw new Error(error.message);
            }

            const { data } = supabase.storage
              .from(BUCKET)
              .getPublicUrl(storagePath);

            return {
              filename,
              storagePath,
              publicUrl: data.publicUrl,
              status: "uploaded",
            };
          } catch (error) {
            return {
              filename,
              storagePath,
              publicUrl: "",
              status: "failed",
              error:
                error instanceof Error
                  ? error.message
                  : String(error),
            };
          }
        })
      );

      for (const result of batchResults) {
        results.set(result.filename, result);
        allResults.push(result);
      }

      processed += batch.length;

      console.log(
        `Processed ${processed}/${pending.length} new uploads`
      );
    }

    for (const result of results.values()) {
      if (result.status === "uploaded") totalUploaded++;
      if (result.status === "existing") totalExisting++;
      if (result.status === "failed") totalFailed++;
    }

    for (const product of manifest.products) {
      const productImages = product.localFiles.map((filename) => {
        const result = results.get(filename);

        return {
          filename,
          url: result?.publicUrl || null,
          storagePath: result?.storagePath || null,
          status: result?.status || "failed",
        };
      });

      masterProducts[product.id] = {
        id: product.id,
        name: product.name,
        slug: product.slug,
        category: product.category,
        images: productImages,
      };
    }

    totalProducts += manifest.productCount;
    totalImages += filenames.length;

    console.log(
      `Category complete: ${results.size} images processed`
    );
  }

  const masterManifest = {
    generatedAt: new Date().toISOString(),
    bucket: BUCKET,
    storageRoot: STORAGE_ROOT,
    totalProducts,
    totalUniqueImages: totalImages,
    uploaded: totalUploaded,
    alreadyExisted: totalExisting,
    failed: totalFailed,
    products: masterProducts,
    failures: allResults.filter(
      (result) => result.status === "failed"
    ),
  };

  fs.writeFileSync(
    OUTPUT_PATH,
    JSON.stringify(masterManifest, null, 2)
  );

  console.log("\nUPLOAD SUMMARY");
  console.log("------------------------");
  console.log("Products:", totalProducts);
  console.log("Unique images:", totalImages);
  console.log("New uploads:", totalUploaded);
  console.log("Already existed:", totalExisting);
  console.log("Failed:", totalFailed);
  console.log("\nMaster manifest saved:");
  console.log(OUTPUT_PATH);

  if (totalFailed > 0) {
    process.exitCode = 1;
  } else {
    console.log("\nALL IMAGE UPLOADS COMPLETED SUCCESSFULLY.");
  }

  console.log(
    "\nNo products table records were changed."
  );
}

main().catch((error) => {
  console.error("\nUPLOAD ERROR:", error.message);
  process.exit(1);
});
