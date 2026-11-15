const LEGACY_JOB_FEED_URL =
  "https://raw.githubusercontent.com/ashishtiwari03/work-in-germany/main/data/jobs.json";
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/+$/, "");

const SUPABASE_JOB_FEED_URL = SUPABASE_URL
  ? `${SUPABASE_URL}/storage/v1/object/public/job-feed/jobs.json.gz`
  : null;
export const JOB_FEED_URL = SUPABASE_JOB_FEED_URL ?? LEGACY_JOB_FEED_URL;
export const JOB_FEED_IS_COMPRESSED = SUPABASE_JOB_FEED_URL !== null;
export const LEGACY_JOB_FEED_FALLBACK_URL = LEGACY_JOB_FEED_URL;

export type Job = {
  id: string;
  title: string;
  company: string;
  location: string;
  city: string;
  state: string;
  url: string;
  postedAt: string;
  category: string;
  language: string;
  visa: string;
  source: string;
  employmentType: string;
};

type RawJob = Record<string, unknown>;

const STATE_NAMES: Record<string, string> = {
  BW: "Baden-Württemberg",
  BY: "Bavaria",
  BE: "Berlin",
  BB: "Brandenburg",
  HB: "Bremen",
  HH: "Hamburg",
  HE: "Hesse",
  MV: "Mecklenburg-Vorpommern",
  NI: "Lower Saxony",
  NW: "North Rhine-Westphalia",
  RP: "Rhineland-Palatinate",
  SL: "Saarland",
  SN: "Saxony",
  ST: "Saxony-Anhalt",
  SH: "Schleswig-Holstein",
  TH: "Thuringia",
  "Baden-Württemberg": "Baden-Württemberg",
  Bavaria: "Bavaria",
  Bayern: "Bavaria",
  Berlin: "Berlin",
  Brandenburg: "Brandenburg",
  Bremen: "Bremen",
  Hamburg: "Hamburg",
  Hesse: "Hesse",
  Hessen: "Hesse",
  "Mecklenburg-Vorpommern": "Mecklenburg-Vorpommern",
  "Lower Saxony": "Lower Saxony",
  Niedersachsen: "Lower Saxony",
  "North Rhine-Westphalia": "North Rhine-Westphalia",
  "Nordrhein-Westfalen": "North Rhine-Westphalia",
  "Rhineland-Palatinate": "Rhineland-Palatinate",
  "Rheinland-Pfalz": "Rhineland-Palatinate",
  Saarland: "Saarland",
  Saxony: "Saxony",
  Sachsen: "Saxony",
  "Saxony-Anhalt": "Saxony-Anhalt",
  "Sachsen-Anhalt": "Saxony-Anhalt",
  "Schleswig-Holstein": "Schleswig-Holstein",
  Thuringia: "Thuringia",
  Thüringen: "Thuringia",
};

function asText(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function normalizeState(value: string): string {
  const exact = STATE_NAMES[value];
  if (exact) return exact;
  const matchingName = Object.entries(STATE_NAMES).find(
    ([name]) => name.toLocaleLowerCase("en") === value.toLocaleLowerCase("en"),
  );
  return matchingName?.[1] ?? value;
}

function inferEmploymentType(title: string): string {
  const text = title.toLocaleLowerCase("en");
  const typeRules: { pattern: RegExp; label: string }[] = [
    { pattern: /werkstudent|working student/, label: "Werkstudent" },
    { pattern: /praktikum|intern(ship)?\b/, label: "Internship" },
    { pattern: /ausbildung|duales studium/, label: "Ausbildung" },
    { pattern: /minijob/, label: "Minijob" },
    { pattern: /teilzeit|part[- ]time/, label: "Part-time" },
    { pattern: /vollzeit|full[- ]time/, label: "Full-time" },
    { pattern: /\btrainee\b/, label: "Trainee" },
  ];
  const detectedTypes = typeRules.filter(({ pattern }) => pattern.test(text));

  return detectedTypes.length === 1 ? detectedTypes[0].label : "Not specified";
}

function parseLocation(location: string): { city: string; state: string } {
  const parts = location.split(",").map((part) => part.trim()).filter(Boolean);
  while (parts.length > 1 && ["DE", "DEU", "GERMANY", "DEUTSCHLAND"].includes((parts.at(-1) ?? "").toLocaleUpperCase("en"))) {
    parts.pop();
  }
  const last = parts.at(-1) ?? "";
  const state = normalizeState(last);
  const isKnownState = Object.entries(STATE_NAMES).some(
    ([name, normalized]) =>
      name.toLocaleLowerCase("en") === last.toLocaleLowerCase("en") ||
      normalized.toLocaleLowerCase("en") === last.toLocaleLowerCase("en"),
  );

  if (parts.length < 2 || !isKnownState) {
    return { city: location, state: "" };
  }

  let city = parts.slice(0, -1).join(", ");
  const stateVariants = Object.entries(STATE_NAMES)
    .filter(([, normalized]) => normalized === state)
    .map(([name]) => name)
    .sort((a, b) => b.length - a.length);
  for (const variant of stateVariants) {
    const suffix = ` in ${variant}`;
    if (city.toLocaleLowerCase("en").endsWith(suffix.toLocaleLowerCase("en"))) {
      city = city.slice(0, -suffix.length).trim();
      break;
    }
  }

  return { city, state };
}

export function normalizeJob(raw: RawJob): Job | null {
  const id = asText(raw.id);
  const title = asText(raw.title);
  const company = asText(raw.company);
  const url = asText(raw.url);
  const location = asText(raw.location);

  if (!id || !title || !company || !location) return null;

  try {
    const parsedUrl = new URL(url);
    if (parsedUrl.protocol !== "https:" && parsedUrl.protocol !== "http:") return null;
  } catch {
    return null;
  }

  const category = asText(raw.category) || "Other";
  const parsedLocation = parseLocation(location);

  return {
    id,
    title,
    company,
    location,
    city: parsedLocation.city,
    state: parsedLocation.state,
    url,
    postedAt: asText(raw.posted_at),
    category,
    language: asText(raw.language) || "unknown",
    visa: asText(raw.visa) || "unknown",
    source: asText(raw.source) || "Public job listing",
    employmentType: inferEmploymentType(title),
  };
}

export function displayLanguage(value: string): string {
  const labels: Record<string, string> = {
    en_required: "English required",
    en_preferred: "English preferred",
    de_required: "German required",
    de_preferred: "German preferred",
    unknown: "Language not specified",
  };
  return labels[value.toLocaleLowerCase("en")] ?? "Language not specified";
}

export function displayVisa(value: string): string {
  const labels: Record<string, string> = {
    sponsor: "Sponsorship available",
    no_sponsor: "No sponsorship indicated",
    unknown: "Sponsorship not specified",
  };
  return labels[value.toLocaleLowerCase("en")] ?? "Sponsorship not specified";
}
