// supabase/functions/smartagentsdr-backup-upload
//
// Receives encrypted SmartAgentSDR database backups from the Beam pod and stores them
// in Supabase Storage bucket smartagentsdr-go-db-backups under backups/<filename>.
// Auth is via a custom upload token: Authorization: Bearer <BACKUP_UPLOAD_TOKEN>.
// Never logs or returns the upload token or the service role key.
// verify_jwt = false
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

// Environment validation at the top (stay in Supabase, not in Beam)
const SUPABASE_URL = Deno.env.get("SUPABASE_URL");
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
const BACKUP_UPLOAD_TOKEN = Deno.env.get("BACKUP_UPLOAD_TOKEN");

if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY || !BACKUP_UPLOAD_TOKEN) {
  console.error("[smartagentsdr-backup-upload] Missing required environment variables");
}

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
};

const BUCKET = "smartagentsdr-go-db-backups";
const BACKUP_FILENAME_PATTERN = /^agentsdr-\d{8}-\d{6}\.sql\.gz\.enc$/;

function jsonBody(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function log(message: string, meta?: Record<string, unknown>) {
  const entry = meta ? `${message} ${JSON.stringify(meta)}` : message;
  console.log(`[smartagentsdr-backup-upload] ${entry}`);
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders });
  }

  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY || !BACKUP_UPLOAD_TOKEN) {
    return jsonBody(500, { error: "Server configuration error" });
  }

  // Auth: custom upload token sent as Authorization: Bearer <token>
  const authHeader = req.headers.get("Authorization");
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return jsonBody(401, { error: "Unauthorized", message: "Missing Authorization header" });
  }

  const token = authHeader.slice("Bearer ".length).trim();
  if (token !== BACKUP_UPLOAD_TOKEN) {
    log("Rejected request: invalid upload token");
    return jsonBody(401, { error: "Unauthorized", message: "Invalid upload token" });
  }

  if (req.method !== "POST") {
    return jsonBody(405, { error: "Method not allowed", message: "Only POST is accepted" });
  }

  const contentType = req.headers.get("Content-Type") || "";
  if (!contentType.startsWith("multipart/form-data")) {
    return jsonBody(400, { error: "Invalid request", message: "Expected multipart/form-data" });
  }

  try {
    const formData = await req.formData();
    const file = formData.get("backup");
    const filenameValue = formData.get("filename");

    if (!(file instanceof File) || !file) {
      return jsonBody(400, { error: "Invalid request", message: "Missing form field: backup" });
    }

    const filename = typeof filenameValue === "string" ? filenameValue : "";
    if (!filename) {
      return jsonBody(400, { error: "Invalid request", message: "Missing form field: filename" });
    }

    // Reject path traversal (e.g. '..') and enforce expected name pattern
    if (filename.includes("..") || filename.includes("/") || filename.includes("\\")) {
      return jsonBody(400, { error: "Invalid filename", message: "Filename must not contain path separators" });
    }

    if (!BACKUP_FILENAME_PATTERN.test(filename)) {
      return jsonBody(400, {
        error: "Invalid filename",
        message: "Filename must match agentsdr-<timestamp>.sql.gz.enc",
      });
    }

    const arrayBuffer = await file.arrayBuffer();
    const size = arrayBuffer.byteLength;
    const path = `backups/${filename}`;

    const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
      auth: { persistSession: false },
    });

    const { error: uploadError } = await supabase.storage
      .from(BUCKET)
      .upload(path, arrayBuffer, {
        contentType: file.type || "application/octet-stream",
        upsert: false,
      });

    if (uploadError) {
      console.error("[smartagentsdr-backup-upload] Upload error:", uploadError.message);
      return jsonBody(500, { error: "Upload failed", message: uploadError.message });
    }

    const uploadedAt = new Date().toISOString();
    log("Backup uploaded", { bucket: BUCKET, path, size });

    return jsonBody(200, {
      ok: true,
      bucket: BUCKET,
      path,
      size,
      uploaded_at: uploadedAt,
    });
  } catch (error) {
    console.error("[smartagentsdr-backup-upload] Error:", error instanceof Error ? error.message : String(error));
    return jsonBody(500, { error: "Internal server error" });
  }
});
