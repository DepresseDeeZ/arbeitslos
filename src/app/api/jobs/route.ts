import { gunzipSync } from "node:zlib";
import { NextRequest, NextResponse } from "next/server";
import {
  JOB_FEED_IS_COMPRESSED,
  JOB_FEED_URL,
  LEGACY_JOB_FEED_FALLBACK_URL,
  normalizeJob,
  type Job,
} from "@/lib/jobs";

type Feed = {
  metadata?: { total?: number; last_updated?: string };
  jobs: unknown[];
};

type NormalizedFeed = {
  jobs: Job[];
  categories: { name: string; count: number }[];
  updatedAt: string | null;
  indexedTotal: number;
};

type FeedSnapshot = NormalizedFeed & { stale: boolean };
type LoadedFeed = { feed: NormalizedFeed; usedFallback: boolean };

const PAGE_SIZE = 12;
const FEED_CACHE_TTL = 21_600_000;
const FAILED_REFRESH_RETRY = 60_000;
let cachedFeed: NormalizedFeed | null = null;
let cacheExpiresAt = 0;
let retryRefreshAt = 0;
let feedRefresh: Promise<FeedSnapshot> | null = null;
const STATE_ALIASES: Record<string, string> = {
  bw: "baden wuerttemberg",
  "baden wuerttemberg": "baden wuerttemberg",
  by: "bavaria",
  bavaria: "bavaria",
  bayern: "bavaria",
  be: "berlin",
  berlin: "berlin",
  bb: "brandenburg",
  brandenburg: "brandenburg",
  hb: "bremen",
  bremen: "bremen",
  hh: "hamburg",
  hamburg: "hamburg",
  he: "hesse",
  hesse: "hesse",
  hessen: "hesse",
  mv: "mecklenburg vorpommern",
  "mecklenburg vorpommern": "mecklenburg vorpommern",
  ni: "lower saxony",
  "lower saxony": "lower saxony",
  niedersachsen: "lower saxony",
  nw: "north rhine westphalia",
  "north rhine westphalia": "north rhine westphalia",
  "nordrhein westfalen": "north rhine westphalia",
  rp: "rhineland palatinate",
  "rhineland palatinate": "rhineland palatinate",
  "rheinland pfalz": "rhineland palatinate",
  sl: "saarland",
  saarland: "saarland",
  sn: "saxony",
  saxony: "saxony",
  sachsen: "saxony",
  st: "saxony anhalt",
  "saxony anhalt": "saxony anhalt",
  "sachsen anhalt": "saxony anhalt",
  sh: "schleswig holstein",
  "schleswig holstein": "schleswig holstein",
  th: "thuringia",
  thuringia: "thuringia",
  thueringen: "thuringia",
};
const CITY_ALIASES: Record<string, string[]> = {
  munich: ["munich", "munchen", "muenchen"],
  munchen: ["munich", "munchen", "muenchen"],
  muenchen: ["munich", "munchen", "muenchen"],
  cologne: ["cologne", "koln", "koeln"],
  koln: ["cologne", "koln", "koeln"],
  koeln: ["cologne", "koln", "koeln"],
  nuremberg: ["nuremberg", "nurnberg", "nuernberg"],
  nurnberg: ["nuremberg", "nurnberg", "nuernberg"],
  nuernberg: ["nuremberg", "nurnberg", "nuernberg"],
  dusseldorf: ["dusseldorf", "duesseldorf"],
  duesseldorf: ["dusseldorf", "duesseldorf"],
};

function normalizeText(value: string): string {
  return value
    .toLocaleLowerCase("en")
    .replace(/ä/g, "ae")
    .replace(/ö/g, "oe")
    .replace(/ü/g, "ue")
    .replace(/ß/g, "ss")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function locationMatches(job: Job, query: string): boolean {
  const search = normalizeText(query);
  const stateAlias = STATE_ALIASES[search];
  if (stateAlias && normalizeText(job.state) === stateAlias) return true;
  const terms = CITY_ALIASES[search] ?? [search];
  const haystack = normalizeText(`${job.location} ${job.city} ${job.state}`);
  return terms.some((term) => haystack.includes(term));
}

function languageMatches(job: Job, filter: string): boolean {
  const language = job.language.toLocaleLowerCase("en");
  if (filter === "english") return language.startsWith("en_");
  if (filter === "german") return language.startsWith("de_");
  if (filter === "unspecified") return language === "unknown";
  return true;
}

function isValidFeed(value: unknown): value is Feed {
  return typeof value === "object" && value !== null && "jobs" in value && Array.isArray(value.jobs);
}

async function loadNormalizedFeedFromUrl(url: string, compressed: boolean): Promise<NormalizedFeed> {
  const response = await fetch(url, {
    cache: "no-store",
    headers: { Accept: "application/json" },
  });
  if (!response.ok) {
    throw new Error(`The job feed returned HTTP ${response.status}.`);
  }

  const body = Buffer.from(await response.arrayBuffer());
  let payload: unknown;
  try {
    const json = compressed ? gunzipSync(body).toString("utf8") : body.toString("utf8");
    payload = JSON.parse(json);
  } catch (error) {
    throw new Error(
      `The job feed could not be decoded: ${error instanceof Error ? error.message : "unknown error"}`,
    );
  }

  if (!isValidFeed(payload)) {
    throw new Error("The job feed returned an unexpected data structure.");
  }

  const jobs = payload.jobs
    .filter((record): record is Record<string, unknown> => typeof record === "object" && record !== null)
    .map(normalizeJob)
    .filter((job): job is Job => job !== null);

  if (payload.jobs.length > 0 && jobs.length === 0) {
    throw new Error("The job feed contained no usable listings.");
  }

  const categoryCounts = new Map<string, number>();
  for (const job of jobs) {
    categoryCounts.set(job.category, (categoryCounts.get(job.category) ?? 0) + 1);
  }

  return {
    jobs,
    categories: [...categoryCounts.entries()]
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)),
    updatedAt: payload.metadata?.last_updated ?? null,
    indexedTotal: typeof payload.metadata?.total === "number" ? payload.metadata.total : jobs.length,
  };
}

async function loadNormalizedFeed(): Promise<LoadedFeed> {
  try {
    return {
      feed: await loadNormalizedFeedFromUrl(JOB_FEED_URL, JOB_FEED_IS_COMPRESSED),
      usedFallback: false,
    };
  } catch (error) {
    if (JOB_FEED_URL === LEGACY_JOB_FEED_FALLBACK_URL) throw error;
    console.error("Supabase job snapshot unavailable; trying the legacy public feed.", error);
    return {
      feed: await loadNormalizedFeedFromUrl(LEGACY_JOB_FEED_FALLBACK_URL, false),
      usedFallback: true,
    };
  }
}

async function getNormalizedFeed(): Promise<FeedSnapshot> {
  const now = Date.now();
  if (cachedFeed && now < cacheExpiresAt) return { ...cachedFeed, stale: false };
  if (cachedFeed && now < retryRefreshAt) return { ...cachedFeed, stale: true };
  if (feedRefresh) return feedRefresh;

  feedRefresh = (async () => {
    try {
      const { feed, usedFallback } = await loadNormalizedFeed();
      cachedFeed = feed;
      cacheExpiresAt = usedFallback ? Date.now() : Date.now() + FEED_CACHE_TTL;
      retryRefreshAt = usedFallback ? Date.now() + FAILED_REFRESH_RETRY : 0;
      return { ...feed, stale: usedFallback };
    } catch (error) {
      console.error("Job feed refresh failed.", error);
      if (cachedFeed) {
        retryRefreshAt = Date.now() + FAILED_REFRESH_RETRY;
        return { ...cachedFeed, stale: true };
      }
      throw error;
    } finally {
      feedRefresh = null;
    }
  })();

  return feedRefresh;
}

export async function GET(request: NextRequest) {
  let feed: FeedSnapshot;
  try {
    feed = await getNormalizedFeed();
  } catch {
    return NextResponse.json(
      { error: "Could not load current job listings. Please try again shortly." },
      { status: 502 },
    );
  }

  const { jobs, categories } = feed;
  const params = request.nextUrl.searchParams;
  const keyword = normalizeText(params.get("q") ?? "");
  const location = params.get("location")?.trim() ?? "";
  const category = params.get("category") ?? "";
  const employmentType = params.get("type") ?? "";
  const language = params.get("language") ?? "";
  const visa = params.get("visa") ?? "";

  const matching = jobs.filter((job) => {
    return (
      (!keyword || normalizeText(
        `${job.title} ${job.company} ${job.category} ${job.location} ${job.employmentType}`,
      ).includes(keyword)) &&
      (!location || locationMatches(job, location)) &&
      (!category || job.category === category) &&
      (!employmentType || job.employmentType === employmentType) &&
      (!language || languageMatches(job, language)) &&
      (!visa || job.visa.toLocaleLowerCase("en") === visa)
    );
  });

  matching.sort((a, b) => b.postedAt.localeCompare(a.postedAt));
  const requestedPage = Number(params.get("page") ?? "1");
  const page = Number.isFinite(requestedPage) ? Math.max(1, Math.floor(requestedPage)) : 1;
  const start = (page - 1) * PAGE_SIZE;

  return NextResponse.json({
    jobs: matching.slice(start, start + PAGE_SIZE),
    total: matching.length,
    page,
    pageSize: PAGE_SIZE,
    categories,
    updatedAt: feed.updatedAt,
    indexedTotal: feed.indexedTotal,
    stale: feed.stale,
  });
}
