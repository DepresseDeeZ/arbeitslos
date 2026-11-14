import type { Job } from "@/lib/jobs";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

export const APPLICATION_STATUSES = ["Planning", "Applied", "Interview", "Offer", "Closed"] as const;
export type ApplicationStatus = (typeof APPLICATION_STATUSES)[number];

export type TrackedApplication = {
  job: Job;
  status: ApplicationStatus;
  addedAt: string;
  notes: string;
};

const LEGACY_SAVED_JOBS_KEY = "aufwind:saved-jobs";
const LEGACY_APPLICATIONS_KEY = "aufwind:applications";

function isJob(value: unknown): value is Job {
  if (!value || typeof value !== "object") return false;
  const record = value as Record<string, unknown>;
  return [
    "id",
    "title",
    "company",
    "location",
    "city",
    "state",
    "url",
    "postedAt",
    "category",
    "language",
    "visa",
    "source",
    "employmentType",
  ].every((key) => typeof record[key] === "string");
}

function isApplicationStatus(value: unknown): value is ApplicationStatus {
  return APPLICATION_STATUSES.some((status) => status === value);
}

function readLegacyList(key: string): unknown[] {
  const raw = window.localStorage.getItem(key);
  if (!raw) return [];

  const value: unknown = JSON.parse(raw);
  if (!Array.isArray(value)) {
    throw new Error("Old browser data was not in the expected format.");
  }
  return value;
}

function isLegacyApplication(value: unknown): value is {
  job: Job;
  status: ApplicationStatus;
  addedAt: string;
  notes?: string;
} {
  if (!value || typeof value !== "object") return false;
  const record = value as Record<string, unknown>;
  return isJob(record.job) &&
    isApplicationStatus(record.status) &&
    typeof record.addedAt === "string" &&
    (record.notes === undefined || typeof record.notes === "string");
}

export async function loadAccountData(userId: string): Promise<{
  savedJobs: Job[];
  applications: TrackedApplication[];
  migrationWarning: string | null;
}> {
  const supabase = getSupabaseBrowserClient();
  if (!supabase) throw new Error("Account storage is not configured.");

  let migrationWarning: string | null = null;
  const migrationKey = `aufwind:cloud-migrated:${userId}`;

  try {
    if (window.localStorage.getItem(migrationKey) !== "done") {
      const savedValues = readLegacyList(LEGACY_SAVED_JOBS_KEY);
      const applicationValues = readLegacyList(LEGACY_APPLICATIONS_KEY);
      const legacyJobs = savedValues.filter(isJob);
      const legacyApplications = applicationValues.filter(isLegacyApplication);
      const invalidCount =
        savedValues.length - legacyJobs.length +
        applicationValues.length - legacyApplications.length;

      if (legacyJobs.length) {
        const { error } = await supabase.from("saved_jobs").upsert(
          legacyJobs.map((job) => ({ user_id: userId, job_id: job.id, job_data: job })),
          { onConflict: "user_id,job_id", ignoreDuplicates: true },
        );
        if (error) throw error;
      }

      if (legacyApplications.length) {
        const { error } = await supabase.from("applications").upsert(
          legacyApplications.map((application) => ({
            user_id: userId,
            job_id: application.job.id,
            job_data: application.job,
            status: application.status,
            notes: application.notes ?? "",
            added_at: application.addedAt,
          })),
          { onConflict: "user_id,job_id", ignoreDuplicates: true },
        );
        if (error) throw error;
      }

      window.localStorage.setItem(migrationKey, "done");
      window.localStorage.removeItem(LEGACY_SAVED_JOBS_KEY);
      window.localStorage.removeItem(LEGACY_APPLICATIONS_KEY);

      if (invalidCount > 0) {
        migrationWarning = `${invalidCount} old item${invalidCount === 1 ? " was" : "s were"} skipped because the data was incomplete.`;
      }
    }
  } catch (error) {
    migrationWarning = error instanceof Error
      ? `Some older browser data could not be imported: ${error.message}`
      : "Some older browser data could not be imported.";
  }

  const [savedResult, applicationsResult] = await Promise.all([
    supabase
      .from("saved_jobs")
      .select("job_data")
      .eq("user_id", userId)
      .order("saved_at", { ascending: false }),
    supabase
      .from("applications")
      .select("job_data,status,added_at,notes")
      .eq("user_id", userId)
      .order("added_at", { ascending: false }),
  ]);

  if (savedResult.error) throw new Error(`Could not load saved jobs: ${savedResult.error.message}`);
  if (applicationsResult.error) {
    throw new Error(`Could not load applications: ${applicationsResult.error.message}`);
  }

  const savedJobs: Job[] = [];
  for (const row of savedResult.data) {
    if (isJob(row.job_data)) savedJobs.push(row.job_data);
    else migrationWarning ??= "Some saved job data could not be displayed.";
  }

  const applications: TrackedApplication[] = [];
  for (const row of applicationsResult.data) {
    if (isJob(row.job_data) && isApplicationStatus(row.status)) {
      applications.push({
        job: row.job_data,
        status: row.status,
        addedAt: row.added_at,
        notes: row.notes,
      });
    } else {
      migrationWarning ??= "Some application data could not be displayed.";
    }
  }

  return { savedJobs, applications, migrationWarning };
}
