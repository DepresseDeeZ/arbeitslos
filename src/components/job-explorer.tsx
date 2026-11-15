"use client";

import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import type { AuthChangeEvent, Session, User } from "@supabase/supabase-js";
import { APPLICATION_STATUSES, loadAccountData, type ApplicationStatus, type TrackedApplication } from "@/lib/account-data";
import { displayLanguage, displayVisa, type Job } from "@/lib/jobs";
import { getSupabaseBrowserClient, isSupabaseConfigured } from "@/lib/supabase/client";

const STORAGE_EVENT = "aufwind:storage";
const STORAGE_ERROR_EVENT = "aufwind:storage-error";

type View = "jobs" | "saved" | "applications" | "guide";
type Filters = {
  q: string;
  location: string;
  category: string;
  type: string;
  language: string;
  visa: string;
};
const FILTER_KEYS: (keyof Filters)[] = ["q", "location", "category", "type", "language", "visa"];
type FeedResponse = {
  jobs: Job[];
  total: number;
  page: number;
  pageSize: number;
  categories: { name: string; count: number }[];
  updatedAt: string | null;
  indexedTotal: number;
  stale: boolean;
};
type AccountSnapshot = {
  userId: string | null;
  savedJobs: Job[];
  applications: TrackedApplication[];
  loading: boolean;
  error: string;
};

const EMPTY_ACCOUNT_SNAPSHOT: AccountSnapshot = {
  userId: null,
  savedJobs: [],
  applications: [],
  loading: false,
  error: "",
};

const EMPTY_FILTERS: Filters = {
  q: "",
  location: "",
  category: "",
  type: "",
  language: "",
  visa: "",
};
const LOCATION_SUGGESTIONS = [
  "Berlin", "Munich", "München", "Hamburg", "Cologne", "Köln", "Nuremberg", "Nürnberg",
  "Düsseldorf", "Frankfurt", "Stuttgart", "Leipzig", "Dresden", "Hannover",
  "Baden-Württemberg", "Bayern", "Brandenburg", "Bremen", "Hessen", "Mecklenburg-Vorpommern",
  "Niedersachsen", "Nordrhein-Westfalen", "Rheinland-Pfalz", "Saarland", "Sachsen",
  "Sachsen-Anhalt", "Schleswig-Holstein", "Thüringen", "Bavaria", "Hesse", "Lower Saxony",
  "North Rhine-Westphalia", "Rhineland-Palatinate", "Saxony", "Saxony-Anhalt", "Thuringia",
];

function isApplicationStatus(value: string): value is ApplicationStatus {
  return APPLICATION_STATUSES.some((status) => status === value);
}

function useLocalStorageValue<T>(key: string, fallback: T): [T, (next: T | ((current: T) => T)) => void] {
  const serverSnapshot = JSON.stringify(fallback);
  const subscribe = useCallback((callback: () => void) => {
    window.addEventListener("storage", callback);
    window.addEventListener(STORAGE_EVENT, callback);
    return () => {
      window.removeEventListener("storage", callback);
      window.removeEventListener(STORAGE_EVENT, callback);
    };
  }, []);
  const getSnapshot = useCallback(() => {
    try {
      return localStorage.getItem(key) ?? serverSnapshot;
    } catch {
      return serverSnapshot;
    }
  }, [key, serverSnapshot]);
  const raw = useSyncExternalStore(subscribe, getSnapshot, () => serverSnapshot);
  const value = useMemo(() => {
    try {
      return JSON.parse(raw) as T;
    } catch {
      return fallback;
    }
  }, [fallback, raw]);
  const setValue = useCallback((next: T | ((current: T) => T)) => {
    const updated = typeof next === "function"
      ? (next as (current: T) => T)(value)
      : next;
    try {
      localStorage.setItem(key, JSON.stringify(updated));
      window.dispatchEvent(new Event(STORAGE_EVENT));
    } catch {
      window.dispatchEvent(new CustomEvent(STORAGE_ERROR_EVENT, { detail: "Your browser could not save this change." }));
    }
  }, [key, value]);
  return [value, setValue];
}

function Icon({
  name,
  size = 18,
  className = "",
}: {
  name: "search" | "bookmark" | "arrow" | "pin" | "close" | "sun" | "moon" | "briefcase" | "clock" | "external" | "sparkles" | "check" | "send" | "calendar" | "menu" | "user";
  size?: number;
  className?: string;
}) {
  const common = {
    width: size,
    height: size,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.8,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true as const,
    className,
  };
  const paths = {
    search: <><circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" /></>,
    bookmark: <><path d="M6 4.75A1.75 1.75 0 0 1 7.75 3h8.5A1.75 1.75 0 0 1 18 4.75V21l-6-4-6 4z" /></>,
    arrow: <><path d="M7 17 17 7M7 7h10v10" /></>,
    pin: <><path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z" /><circle cx="12" cy="10" r="2.5" /></>,
    close: <><path d="m18 6-12 12M6 6l12 12" /></>,
    sun: <><circle cx="12" cy="12" r="4" /><path d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42" /></>,
    moon: <><path d="M20.5 14.5A8.5 8.5 0 0 1 9.5 3.5 8.5 8.5 0 1 0 20.5 14.5Z" /></>,
    briefcase: <><rect x="3" y="7" width="18" height="14" rx="2" /><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2m-13 5h18m-11 0v2h4v-2" /></>,
    clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
    external: <><path d="M14 3h7v7m0-7L10 14" /><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" /></>,
    sparkles: <><path d="m12 3 1.9 5.8L20 11l-6.1 2.2L12 19l-2-5.8L4 11l6-2.2L12 3Z" /><path d="m19 14 1.2 2.8L23 18l-2.8 1.2L19 22l-1.2-2.8L15 18l2.8-1.2L19 14Z" /></>,
    check: <><path d="m5 12 4 4L19 6" /></>,
    send: <><path d="m22 2-7 20-4-9-9-4Z" /><path d="M22 2 11 13" /></>,
    calendar: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M16 3v4M8 3v4M3 10h18" /></>,
    menu: <><path d="M4 7h16M4 12h16M4 17h16" /></>,
    user: <><circle cx="12" cy="8" r="4" /><path d="M5 21v-2a7 7 0 0 1 14 0v2" /></>,
  };

  return <svg {...common}>{paths[name]}</svg>;
}

function formatDate(value: string): string {
  if (!value) return "Recently listed";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return "Recently listed";
  return new Intl.DateTimeFormat("en", { day: "numeric", month: "short", year: "numeric" }).format(parsed);
}

function companyMark(company: string): string {
  return company
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toLocaleUpperCase("en"))
    .join("");
}

function formatLocation(job: Job): string {
  return job.state ? `${job.city}, ${job.state}` : job.location;
}

function JobCard({
  job,
  saved,
  busy = false,
  onSave,
  onOpen,
}: {
  job: Job;
  saved: boolean;
  busy?: boolean;
  onSave: (job: Job) => void;
  onOpen: (job: Job) => void;
}) {
  return (
    <article className="job-card">
      <div className="company-mark" aria-hidden="true">{companyMark(job.company)}</div>
      <div className="job-card-content">
        <div className="job-card-topline">
          <span className="job-category">{job.category}</span>
          <button
            className={`icon-button save-button${saved ? " is-saved" : ""}`}
            type="button"
            aria-label={saved ? `Remove ${job.title} from saved jobs` : `Save ${job.title}`}
            aria-pressed={saved}
            disabled={busy}
            onClick={() => onSave(job)}
          >
            <Icon name="bookmark" size={17} />
          </button>
        </div>
        <button className="job-title-link" type="button" onClick={() => onOpen(job)}>
          {job.title}
        </button>
        <p className="job-company">{job.company}</p>
        <div className="job-meta">
          <span><Icon name="pin" size={15} />{formatLocation(job)}</span>
          <span><Icon name="briefcase" size={15} />{job.employmentType}</span>
          <span><Icon name="clock" size={15} />{formatDate(job.postedAt)}</span>
        </div>
      </div>
      <button className="card-open" type="button" onClick={() => onOpen(job)} aria-label={`View ${job.title}`}>
        <Icon name="arrow" size={18} />
      </button>
    </article>
  );
}

function EmptyState({ title, body, action }: { title: string; body: string; action?: React.ReactNode }) {
  return (
    <div className="empty-state">
      <span className="empty-icon"><Icon name="briefcase" size={22} /></span>
      <h3>{title}</h3>
      <p>{body}</p>
      {action}
    </div>
  );
}

export default function JobExplorer({
  initialFilters,
  initialAuthError = false,
}: {
  initialFilters: Filters;
  initialAuthError?: boolean;
}) {
  const [view, setView] = useState<View>("jobs");
  const [filters, setFilters] = useState<Filters>(initialFilters);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [total, setTotal] = useState(0);
  const [categories, setCategories] = useState<FeedResponse["categories"]>([]);
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const [indexedTotal, setIndexedTotal] = useState(0);
  const [dataStale, setDataStale] = useState(false);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [accountData, setAccountData] = useState<AccountSnapshot>(EMPTY_ACCOUNT_SNAPSHOT);
  const [darkMode, setDarkMode] = useLocalStorageValue<boolean>("aufwind:dark-mode", false);
  const [selectedJob, setSelectedJob] = useState<Job | null>(null);
  const [toast, setToast] = useState(initialAuthError ? "Google sign-in could not be completed. Please try again." : "");
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(!isSupabaseConfigured());
  const [accountDialogOpen, setAccountDialogOpen] = useState(initialAuthError);
  const [authBusy, setAuthBusy] = useState(false);
  const [accountRefresh, setAccountRefresh] = useState(0);
  const [pendingActions, setPendingActions] = useState<Set<string>>(new Set());
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});
  const userId = user?.id ?? null;
  const savedJobs = useMemo(
    () => userId && accountData.userId === userId ? accountData.savedJobs : [],
    [userId, accountData.userId, accountData.savedJobs],
  );
  const applications = useMemo(
    () => userId && accountData.userId === userId ? accountData.applications : [],
    [userId, accountData.userId, accountData.applications],
  );
  const accountDataLoading = Boolean(userId && (accountData.userId !== userId || accountData.loading));
  const accountError = userId && accountData.userId === userId ? accountData.error : "";

  useEffect(() => {
    document.documentElement.dataset.theme = darkMode ? "dark" : "light";
  }, [darkMode]);

  useEffect(() => {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return;

    let active = true;
    const { data: { subscription } } = supabase.auth.onAuthStateChange((
      _event: AuthChangeEvent,
      session: Session | null,
    ) => {
      if (!active) return;
      const nextUser = session?.user ?? null;
      setUser(nextUser);
      setAuthReady(true);
      setNoteDrafts({});
      if (!nextUser) {
        setAccountData(EMPTY_ACCOUNT_SNAPSHOT);
      } else {
        setAccountData((current) => current.userId === nextUser.id
          ? current
          : { ...EMPTY_ACCOUNT_SNAPSHOT, userId: nextUser.id, loading: true });
      }
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!authReady || !userId) return;

    let active = true;
    void loadAccountData(userId)
      .then(({ savedJobs: nextSavedJobs, applications: nextApplications, migrationWarning }) => {
        if (!active) return;
        setAccountData({
          userId,
          savedJobs: nextSavedJobs,
          applications: nextApplications,
          loading: false,
          error: "",
        });
        if (migrationWarning) setToast(migrationWarning);
      })
      .catch((caught: unknown) => {
        if (!active) return;
        const message = caught instanceof Error ? caught.message : "Could not load your account data.";
        setAccountData({
          userId,
          savedJobs: [],
          applications: [],
          loading: false,
          error: message,
        });
        setToast(message);
      });

    return () => {
      active = false;
    };
  }, [authReady, userId, accountRefresh]);

  useEffect(() => {
    const reportStorageError = (event: Event) => {
      const detail = (event as CustomEvent<string>).detail;
      setToast(detail || "Your browser could not save this change.");
    };
    window.addEventListener(STORAGE_ERROR_EVENT, reportStorageError);
    return () => window.removeEventListener(STORAGE_ERROR_EVENT, reportStorageError);
  }, []);

  useEffect(() => {
    const params = new URLSearchParams();
    for (const key of FILTER_KEYS) {
      const value = filters[key];
      if (value) params.set(key, value);
    }
    const suffix = params.size ? `?${params.toString()}` : "";
    window.history.replaceState(null, "", `${window.location.pathname}${suffix}${window.location.hash}`);
  }, [filters]);

  useEffect(() => {
    const controller = new AbortController();
    const timeout = window.setTimeout(async () => {
      setLoading(true);
      setError("");
      const params = new URLSearchParams({ page: String(page) });
      for (const key of FILTER_KEYS) {
        const value = filters[key];
        if (value) params.set(key, value);
      }

      try {
        const response = await fetch(`/api/jobs?${params}`, { signal: controller.signal });
        const payload = (await response.json()) as FeedResponse & { error?: string };
        if (!response.ok) throw new Error(payload.error || "Could not load jobs.");
        if (!Array.isArray(payload.jobs)) throw new Error("The job service returned an unexpected response.");
        setJobs((current) => page === 1 ? payload.jobs : [...current, ...payload.jobs]);
        setTotal(payload.total);
        setCategories(payload.categories);
        setUpdatedAt(payload.updatedAt);
        setIndexedTotal(payload.indexedTotal);
        setDataStale(payload.stale === true);
      } catch (caught) {
        if (controller.signal.aborted) return;
        setError(caught instanceof Error ? caught.message : "Could not load jobs. Please try again.");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, 250);

    return () => {
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [filters, page]);

  useEffect(() => {
    if (!toast) return;
    const timeout = window.setTimeout(() => setToast(""), 2600);
    return () => window.clearTimeout(timeout);
  }, [toast]);

  useEffect(() => {
    if (!selectedJob && !accountDialogOpen) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setSelectedJob(null);
        setAccountDialogOpen(false);
      }
    };
    document.addEventListener("keydown", closeOnEscape);
    return () => document.removeEventListener("keydown", closeOnEscape);
  }, [selectedJob, accountDialogOpen]);

  const savedIds = useMemo(() => new Set(savedJobs.map((job) => job.id)), [savedJobs]);
  const activeFilters = FILTER_KEYS
    .filter((key) => filters[key])
    .map((key) => [key, filters[key]] as const);

  const updateFilter = useCallback((key: keyof Filters, value: string) => {
    setFilters((current) => ({ ...current, [key]: value }));
    setPage(1);
  }, []);

  function updateSavedJobs(update: (current: Job[]) => Job[]) {
    if (!userId) return;
    setAccountData((current) => current.userId === userId
      ? { ...current, savedJobs: update(current.savedJobs) }
      : current);
  }

  function updateApplications(update: (current: TrackedApplication[]) => TrackedApplication[]) {
    if (!userId) return;
    setAccountData((current) => current.userId === userId
      ? { ...current, applications: update(current.applications) }
      : current);
  }

  function retryAccountData() {
    if (!userId) return;
    setAccountData((current) => current.userId === userId
      ? { ...current, loading: true, error: "" }
      : { ...EMPTY_ACCOUNT_SNAPSHOT, userId, loading: true });
    setAccountRefresh((current) => current + 1);
  }

  function requireSignedInUser(): User | null {
    if (!authReady) {
      setToast("Checking your account. Please try again in a moment.");
      return null;
    }
    if (!user) {
      setAccountDialogOpen(true);
      return null;
    }
    if (accountDataLoading) {
      setToast("Your account data is still loading.");
      return null;
    }
    return user;
  }

  function setActionPending(key: string, pending: boolean) {
    setPendingActions((current) => {
      const next = new Set(current);
      if (pending) next.add(key);
      else next.delete(key);
      return next;
    });
  }

  async function signInWithGoogle() {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      setToast("Add your Supabase URL and publishable key to enable sign-in.");
      return;
    }

    setAuthBusy(true);
    try {
      const callback = new URL("/auth/callback", window.location.origin);
      const nextPath = `${window.location.pathname}${window.location.search}${window.location.hash}`;
      callback.searchParams.set("next", nextPath);
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo: callback.toString() },
      });
      if (error) setToast(`Google sign-in failed: ${error.message}`);
    } catch (caught) {
      setToast(caught instanceof Error ? caught.message : "Google sign-in could not be started.");
    } finally {
      setAuthBusy(false);
    }
  }

  async function signOut() {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return;

    setAuthBusy(true);
    try {
      const { error } = await supabase.auth.signOut();
      if (error) {
        setToast(`Could not sign out: ${error.message}`);
        return;
      }
      setAccountDialogOpen(false);
      setToast("You’ve signed out.");
    } catch (caught) {
      setToast(caught instanceof Error ? caught.message : "Could not sign out.");
    } finally {
      setAuthBusy(false);
    }
  }

  async function toggleSaved(job: Job) {
    const signedInUser = requireSignedInUser();
    const supabase = getSupabaseBrowserClient();
    if (!signedInUser || !supabase) return;

    const exists = savedIds.has(job.id);
    const actionKey = `saved:${job.id}`;
    if (pendingActions.has(actionKey)) return;
    setActionPending(actionKey, true);

    try {
      const { error } = exists
        ? await supabase.from("saved_jobs").delete().eq("user_id", signedInUser.id).eq("job_id", job.id)
        : await supabase.from("saved_jobs").insert({ user_id: signedInUser.id, job_id: job.id, job_data: job });
      if (error) throw new Error(error.message);

      updateSavedJobs((current) => exists
        ? current.filter((saved) => saved.id !== job.id)
        : [job, ...current]);
      setToast(exists ? "Removed from saved jobs" : "Job saved to your account");
    } catch (caught) {
      setToast(caught instanceof Error ? `Could not update saved jobs: ${caught.message}` : "Could not update saved jobs.");
    } finally {
      setActionPending(actionKey, false);
    }
  }

  async function trackApplication(job: Job) {
    const signedInUser = requireSignedInUser();
    const supabase = getSupabaseBrowserClient();
    if (!signedInUser || !supabase) return;

    if (applications.some((application) => application.job.id === job.id)) {
      setToast("This job is already in your tracker");
      return;
    }

    const actionKey = `application:${job.id}`;
    if (pendingActions.has(actionKey)) return;
    setActionPending(actionKey, true);
    const application: TrackedApplication = {
      job,
      status: "Planning",
      addedAt: new Date().toISOString(),
      notes: "",
    };

    try {
      const { error } = await supabase.from("applications").insert({
        user_id: signedInUser.id,
        job_id: job.id,
        job_data: job,
        status: application.status,
        notes: application.notes,
        added_at: application.addedAt,
      });
      if (error) throw new Error(error.message);

      updateApplications((current) => [application, ...current]);
      setToast("Added to your application tracker");
    } catch (caught) {
      setToast(caught instanceof Error ? `Could not add this application: ${caught.message}` : "Could not add this application.");
    } finally {
      setActionPending(actionKey, false);
    }
  }

  async function updateApplicationStatus(id: string, status: string) {
    const signedInUser = requireSignedInUser();
    const supabase = getSupabaseBrowserClient();
    if (!signedInUser || !supabase) return;
    if (!isApplicationStatus(status)) {
      setToast("That application status is not supported.");
      return;
    }

    const typedStatus = status;
    const actionKey = `application:${id}`;
    if (pendingActions.has(actionKey)) return;
    setActionPending(actionKey, true);
    try {
      const { error } = await supabase
        .from("applications")
        .update({ status: typedStatus, updated_at: new Date().toISOString() })
        .eq("user_id", signedInUser.id)
        .eq("job_id", id);
      if (error) throw new Error(error.message);

      updateApplications((current) => current.map((application) =>
        application.job.id === id ? { ...application, status: typedStatus } : application,
      ));
    } catch (caught) {
      setToast(caught instanceof Error ? `Could not update application: ${caught.message}` : "Could not update application.");
    } finally {
      setActionPending(actionKey, false);
    }
  }

  function updateApplicationNotesDraft(id: string, notes: string) {
    setNoteDrafts((current) => ({ ...current, [id]: notes }));
  }

  async function saveApplicationNotes(id: string, notes: string) {
    const signedInUser = requireSignedInUser();
    const supabase = getSupabaseBrowserClient();
    if (!signedInUser || !supabase) return;

    const actionKey = `notes:${id}`;
    if (pendingActions.has(actionKey)) return;
    setActionPending(actionKey, true);
    try {
      const { error } = await supabase
        .from("applications")
        .update({ notes, updated_at: new Date().toISOString() })
        .eq("user_id", signedInUser.id)
        .eq("job_id", id);
      if (error) throw new Error(error.message);
      updateApplications((current) => current.map((application) =>
        application.job.id === id ? { ...application, notes } : application,
      ));
      setNoteDrafts((current) => {
        const next = { ...current };
        delete next[id];
        return next;
      });
      setToast("Application notes saved");
    } catch (caught) {
      setToast(caught instanceof Error ? `Could not save notes: ${caught.message}` : "Could not save notes.");
    } finally {
      setActionPending(actionKey, false);
    }
  }

  async function removeApplication(id: string) {
    const signedInUser = requireSignedInUser();
    const supabase = getSupabaseBrowserClient();
    if (!signedInUser || !supabase) return;

    try {
      const { error } = await supabase
        .from("applications")
        .delete()
        .eq("user_id", signedInUser.id)
        .eq("job_id", id);
      if (error) throw new Error(error.message);
      updateApplications((current) => current.filter((application) => application.job.id !== id));
      setNoteDrafts((current) => {
        const next = { ...current };
        delete next[id];
        return next;
      });
      setToast("Removed from your application tracker");
    } catch (caught) {
      setToast(caught instanceof Error ? `Could not remove application: ${caught.message}` : "Could not remove application.");
    }
  }

  function clearFilters() {
    setFilters(EMPTY_FILTERS);
    setPage(1);
  }

  function goHome() {
    setView("jobs");
    setFilters((current) => FILTER_KEYS.some((key) => current[key]) ? EMPTY_FILTERS : current);
    setPage(1);
    setSelectedJob(null);
    setAccountDialogOpen(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function pickLocation(location: string) {
    setView("jobs");
    updateFilter("location", location);
    document.getElementById("job-results")?.scrollIntoView({ behavior: "smooth" });
  }

  async function copyListingLink(job: Job) {
    try {
      await navigator.clipboard.writeText(job.url);
      setToast("Original listing link copied");
    } catch {
      setToast("Could not copy the link on this device");
    }
  }

  const jobsForView = view === "saved" ? savedJobs : jobs;
  const applicationCounts = APPLICATION_STATUSES.reduce<Record<string, number>>((counts, status) => {
    counts[status] = applications.filter((application) => application.status === status).length;
    return counts;
  }, {});

  return (
    <div className="site-shell">
      <a className="skip-link" href="#main-content">Skip to content</a>
      <header className="site-header">
        <div className="header-inner">
          <button className="brand" type="button" onClick={goHome} aria-label="Arbeitslos, find jobs">
            <span className="brand-mark">A<span>.</span></span>
            <span>Arbeitslos</span>
          </button>
          <nav className="desktop-nav" aria-label="Main navigation">
            <button className={view === "jobs" ? "nav-link active" : "nav-link"} onClick={() => setView("jobs")}>Find jobs</button>
            <button className={view === "saved" ? "nav-link active" : "nav-link"} onClick={() => setView("saved")}>
              Saved <span className="nav-count">{savedJobs.length}</span>
            </button>
            <button className={view === "applications" ? "nav-link active" : "nav-link"} onClick={() => setView("applications")}>My applications</button>
            {/* <button className={view === "guide" ? "nav-link active" : "nav-link"} onClick={() => setView("guide")}>Career guide</button> */}
          </nav>
          <div className="header-actions">
            <button
              className="theme-toggle"
              type="button"
              onClick={() => setDarkMode((current) => !current)}
              aria-label={darkMode ? "Switch to light theme" : "Switch to dark theme"}
              title={darkMode ? "Light theme" : "Dark theme"}
            >
              <Icon name={darkMode ? "sun" : "moon"} size={18} />
            </button>
            <button
              className="account-button"
              type="button"
              aria-label={user ? "Open your account" : "Sign in with Google"}
              onClick={() => setAccountDialogOpen(true)}
            >
              <Icon name="user" size={17} />
              <span>{authReady ? user ? "Account" : "Sign in" : "Checking"}</span>
            </button>
            <button className="mobile-menu" type="button" onClick={() => setView("jobs")} aria-label="Go to job search">
              <Icon name="menu" size={20} />
            </button>
            <button className="header-cta" type="button" onClick={() => { setView("jobs"); document.getElementById("job-search")?.focus(); }}>
              Explore jobs <Icon name="arrow" size={16} />
            </button>
          </div>
        </div>
        <nav className="mobile-nav" aria-label="Mobile navigation">
          {([
            ["jobs", "Jobs"],
            ["saved", `Saved${savedJobs.length ? ` · ${savedJobs.length}` : ""}`],
            ["applications", "Tracker"],
            // ["guide", "Guide"],
          ] as [View, string][]).map(([item, label]) => (
            <button key={item} className={view === item ? "mobile-nav-link active" : "mobile-nav-link"} onClick={() => setView(item)}>
              {label}
            </button>
          ))}
        </nav>
      </header>

      <main id="main-content">
        {view === "jobs" && (
          <>
            <section className="hero-section">
              <div className="hero-content">
                <div className="eyebrow"><span className="eyebrow-dot" /> A better way to find your next role</div>
                <h1>Make your next move<br /><span>feel like yours.</span></h1>
                <p className="hero-copy">Thoughtful job discovery for life and work in Germany. Find a role that fits where you want to go.</p>
                <form
                  className="hero-search"
                  onSubmit={(event) => {
                    event.preventDefault();
                    setPage(1);
                    document.getElementById("job-results")?.scrollIntoView({ behavior: "smooth" });
                  }}
                >
                  <label className="search-field">
                    <Icon name="search" size={19} />
                    <span className="sr-only">Job title, company or keyword</span>
                    <input
                      id="job-search"
                      value={filters.q}
                      onChange={(event) => updateFilter("q", event.target.value)}
                      placeholder="Job title, company or keyword"
                    />
                  </label>
                  <span className="search-divider" />
                  <label className="search-field location-search">
                    <Icon name="pin" size={19} />
                    <span className="sr-only">City or region</span>
                    <input
                      value={filters.location}
                      onChange={(event) => updateFilter("location", event.target.value)}
                      placeholder="City or region"
                      list="location-suggestions"
                    />
                  </label>
                  <button className="search-submit" type="submit">Find a job <Icon name="arrow" size={16} /></button>
                  <datalist id="location-suggestions">
                    {LOCATION_SUGGESTIONS.map((location) => <option key={location} value={location} />)}
                  </datalist>
                </form>
                <div className="popular-searches">
                  <span>Popular:</span>
                  {["Berlin", "Munich", "Hamburg", "Werkstudent"].map((item) => (
                    <button
                      key={item}
                      type="button"
                      onClick={() => item === "Werkstudent" ? updateFilter("type", "Werkstudent") : pickLocation(item)}
                    >
                      {item}
                    </button>
                  ))}
                </div>
              </div>
              <div className="hero-visual" aria-hidden="true">
                <div className="sun-disc" />
                <div className="landscape landscape-back" />
                <div className="landscape landscape-front" />
                <div className="hero-note">
                  <span className="note-icon"><Icon name="sparkles" size={17} /></span>
                  <span><strong>A fresh start,</strong><br />one good role away.</span>
                </div>
                <span className="visual-caption">YOUR NEXT CHAPTER</span>
              </div>
            </section>

            <section className="stats-strip" aria-label="Job market overview">
              <div className="stat-item"><strong>{indexedTotal ? indexedTotal.toLocaleString("en") : "—"}</strong><span>listings indexed</span></div>
              <div className="stat-divider" />
              <div className="stat-item"><strong>{categories.length || "—"}</strong><span>career categories</span></div>
              <div className="stat-divider" />
              <div className="stat-item"><strong>16</strong><span>federal states</span></div>
              <div className="stats-note">
                <span className="live-dot" /> {dataStale ? "Showing last available data" : "Updated regularly"}
                {updatedAt && <span className="updated-date"> · {updatedAt.split(" ")[0]}</span>}
              </div>
            </section>

            <section className="explore-section section-wrap" id="job-results">
              <div className="section-heading">
                <div>
                  <span className="section-kicker">THE RIGHT OPPORTUNITY IS OUT THERE</span>
                  <h2>Find work that fits.</h2>
                  <p>Browse listings from across Germany, all in one place.</p>
                </div>
                <div className="results-count">{loading && !jobs.length ? "Finding roles…" : `${total.toLocaleString("en")} ${total === 1 ? "role" : "roles"}`}</div>
              </div>

              <div className="explore-layout">
                <aside className="filter-panel" aria-label="Filter jobs">
                  <div className="filter-heading"><span>Refine your search</span><span className="filter-icon"><Icon name="search" size={16} /></span></div>
                  <label className="filter-label" htmlFor="filter-category">Career area</label>
                  <select id="filter-category" value={filters.category} onChange={(event) => updateFilter("category", event.target.value)}>
                    <option value="">All career areas</option>
                    {categories.map((category) => <option key={category.name} value={category.name}>{category.name} · {category.count.toLocaleString("en")}</option>)}
                  </select>

                  <label className="filter-label" htmlFor="filter-type">Employment type</label>
                  <select id="filter-type" value={filters.type} onChange={(event) => updateFilter("type", event.target.value)}>
                    <option value="">Any employment type</option>
                    {["Werkstudent", "Internship", "Ausbildung", "Minijob", "Part-time", "Full-time", "Trainee"].map((type) => <option key={type}>{type}</option>)}
                  </select>

                  <label className="filter-label" htmlFor="filter-language">Language</label>
                  <select id="filter-language" value={filters.language} onChange={(event) => updateFilter("language", event.target.value)}>
                    <option value="">Any language</option>
                    <option value="english">English specified</option>
                    <option value="german">German specified</option>
                    <option value="unspecified">Not specified</option>
                  </select>

                  <label className="filter-label" htmlFor="filter-visa">Visa sponsorship</label>
                  <select id="filter-visa" value={filters.visa} onChange={(event) => updateFilter("visa", event.target.value)}>
                    <option value="">Any status</option>
                    <option value="sponsor">Sponsorship available</option>
                    <option value="no_sponsor">No sponsorship indicated</option>
                    <option value="unknown">Not specified</option>
                  </select>

                  <div className="filter-rule" />
                  <p className="filter-note"><Icon name="sparkles" size={15} /> Listings show only information provided by the original source.</p>
                </aside>

                <div className="job-results">
                  <div className="results-toolbar">
                    <div className="active-filter-list">
                      {activeFilters.length > 0 ? activeFilters.map(([key, value]) => (
                        <button key={key} className="filter-chip" onClick={() => updateFilter(key, "")}>
                          {key === "q" ? value : key === "location" ? value : key === "category" ? value : key === "type" ? value : key === "language" ? `${value} language` : `${value} visa`}
                          <Icon name="close" size={13} />
                        </button>
                      )) : <span className="all-results-label">Showing opportunities across Germany</span>}
                    </div>
                    {activeFilters.length > 0 && <button className="clear-filters" type="button" onClick={clearFilters}>Clear all</button>}
                  </div>

                  {error ? (
                    <div className="error-state" role="alert">
                      <strong>We couldn’t load the latest roles.</strong>
                      <p>{error}</p>
                      <button className="text-button" type="button" onClick={() => { setPage(1); setFilters((current) => ({ ...current })); }}>Try again</button>
                    </div>
                  ) : jobsForView.length > 0 ? (
                    <>
                      <div className={loading ? "job-list is-loading" : "job-list"}>
                        {jobsForView.map((job) => (
                          <JobCard
                            key={job.id}
                            job={job}
                            saved={savedIds.has(job.id)}
                            busy={pendingActions.has(`saved:${job.id}`)}
                            onSave={toggleSaved}
                            onOpen={setSelectedJob}
                          />
                        ))}
                      </div>
                      {view === "jobs" && jobs.length < total && (
                        <button className="load-more-button" type="button" disabled={loading} onClick={() => setPage((current) => current + 1)}>
                          {loading ? "Loading…" : "Show more opportunities"}
                        </button>
                      )}
                    </>
                  ) : loading ? (
                    <div className="loading-list" aria-label="Loading jobs">
                      {[1, 2, 3].map((item) => <div className="skeleton-card" key={item}><span /><div><i /><i /><i /></div></div>)}
                    </div>
                  ) : (
                    <EmptyState
                      title="No roles match those filters"
                      body="Try a different city or clear a filter to see more results."
                      action={<button className="text-button" type="button" onClick={clearFilters}>Clear your filters</button>}
                    />
                  )}
                  {!error && <p className="results-footnote">Job details and application links are provided by the original listing source.</p>}
                </div>
              </div>
            </section>

            <section className="discover-section section-wrap">
              <div className="discover-heading">
                <div><span className="section-kicker">A PLACE TO BEGIN</span><h2>Explore by location.</h2></div>
                <p>From busy city centres to quieter corners, find your place across Germany.</p>
              </div>
              <div className="city-grid">
                {[
                  ["Berlin", "Big ideas, open doors"],
                  ["Munich", "Technology & innovation"],
                  ["Hamburg", "A city with momentum"],
                  ["Cologne", "Creative by nature"],
                ].map(([city, subtitle], index) => (
                  <button className={`city-card city-card-${index + 1}`} key={city} type="button" onClick={() => pickLocation(city)}>
                    <span className="city-card-text"><strong>{city}</strong><small>{subtitle}</small></span>
                    <span className="city-card-arrow"><Icon name="arrow" size={18} /></span>
                  </button>
                ))}
              </div>
            </section>
          </>
        )}

        {view === "saved" && (
          <section className="subpage section-wrap">
            <span className="section-kicker">YOUR SHORTLIST</span>
            <h1 className="subpage-title">Saved jobs</h1>
            <p className="subpage-intro">Your shortlist is private to your account and available wherever you sign in.</p>
            {!authReady || accountDataLoading ? (
              <p className="account-loading" role="status">Loading your saved jobs…</p>
            ) : !user ? (
              <EmptyState
                title="Save roles to your account"
                body="Sign in with Google to keep your shortlist private and available across devices."
                action={<button className="primary-button" type="button" onClick={() => setAccountDialogOpen(true)}>Sign in with Google</button>}
              />
            ) : accountError ? (
              <div className="error-state" role="alert">
                <strong>Your saved jobs couldn’t be loaded.</strong>
                <p>{accountError}</p>
                <button className="text-button" type="button" onClick={retryAccountData}>Try again</button>
              </div>
            ) : savedJobs.length ? (
              <div className="job-list">
                {savedJobs.map((job) => (
                  <JobCard
                    key={job.id}
                    job={job}
                    saved
                    busy={pendingActions.has(`saved:${job.id}`)}
                    onSave={toggleSaved}
                    onOpen={setSelectedJob}
                  />
                ))}
              </div>
            ) : (
              <EmptyState title="A good role caught your eye?" body="Save a job from your search results and it’ll show up here." action={<button className="primary-button" type="button" onClick={() => setView("jobs")}>Browse open roles <Icon name="arrow" size={16} /></button>} />
            )}
          </section>
        )}

        {view === "applications" && (
          <section className="subpage section-wrap">
            <span className="section-kicker">YOUR NEXT CHAPTER, IN MOTION</span>
            <h1 className="subpage-title">Application tracker</h1>
            <p className="subpage-intro">Track each step, keep private notes, and pick up where you left off on any device.</p>
            {!authReady || accountDataLoading ? (
              <p className="account-loading" role="status">Loading your applications…</p>
            ) : !user ? (
              <EmptyState
                title="Keep your applications organised"
                body="Sign in with Google to track statuses and notes privately across devices."
                action={<button className="primary-button" type="button" onClick={() => setAccountDialogOpen(true)}>Sign in with Google</button>}
              />
            ) : accountError ? (
              <div className="error-state" role="alert">
                <strong>Your applications couldn’t be loaded.</strong>
                <p>{accountError}</p>
                <button className="text-button" type="button" onClick={retryAccountData}>Try again</button>
              </div>
            ) : (
              <>
                <div className="tracker-stats">
                  {APPLICATION_STATUSES.slice(0, 4).map((status) => <div className="tracker-stat" key={status}><strong>{applicationCounts[status] ?? 0}</strong><span>{status}</span></div>)}
                </div>
                {applications.length ? (
                  <div className="application-list">
                    {applications.map(({ job, status, addedAt, notes }) => (
                      <article className="application-card" key={job.id}>
                        <div className="company-mark" aria-hidden="true">{companyMark(job.company)}</div>
                        <div className="application-main">
                          <button className="job-title-link" type="button" onClick={() => setSelectedJob(job)}>{job.title}</button>
                          <p className="job-company">{job.company} <span>·</span> {formatLocation(job)}</p>
                          <small>Added {formatDate(addedAt)}</small>
                        </div>
                        <label className="status-control">
                          <span className="sr-only">Application status for {job.title}</span>
                          <select value={status} disabled={pendingActions.has(`application:${job.id}`)} onChange={(event) => void updateApplicationStatus(job.id, event.target.value)}>
                            {APPLICATION_STATUSES.map((item) => <option key={item}>{item}</option>)}
                          </select>
                        </label>
                        <button className="icon-button remove-application" type="button" aria-label={`Remove ${job.title} from tracker`} onClick={() => void removeApplication(job.id)}>
                          <Icon name="close" size={17} />
                        </button>
                        <label className="application-notes-label">
                          <span className="sr-only">Notes for {job.title}</span>
                          <textarea
                            className="application-notes"
                            value={noteDrafts[job.id] ?? notes}
                            placeholder="Add a private note…"
                            rows={2}
                            disabled={pendingActions.has(`notes:${job.id}`)}
                            onChange={(event) => updateApplicationNotesDraft(job.id, event.target.value)}
                            onBlur={(event) => {
                              if (event.currentTarget.value !== notes) {
                                void saveApplicationNotes(job.id, event.currentTarget.value);
                              }
                            }}
                          />
                          <span className="application-notes-hint">Notes save when you leave this field.</span>
                        </label>
                      </article>
                    ))}
                  </div>
                ) : (
                  <EmptyState title="Your tracker starts here" body="When you’re ready to follow up on a role, add it from the job details." action={<button className="primary-button" type="button" onClick={() => setView("jobs")}>Find a job <Icon name="arrow" size={16} /></button>} />
                )}
              </>
            )}
          </section>
        )}

        {view === "guide" && (
          <section className="subpage section-wrap">
            <span className="section-kicker">A LITTLE LOCAL KNOW-HOW</span>
            <h1 className="subpage-title">Your guide to working in Germany.</h1>
            <p className="subpage-intro">A few useful starting points for making your next career move with confidence.</p>
            <div className="guide-grid">
              <article className="guide-card"><span className="guide-number">01</span><h2>Make your CV easy to read</h2><p>Lead with the experience and skills most relevant to the role. Keep dates clear, use consistent formatting, and tailor your introduction to each application.</p><span className="guide-tag">APPLICATION BASICS</span></article>
              <article className="guide-card"><span className="guide-number">02</span><h2>Know your work options</h2><p>Werkstudent roles are designed for enrolled students. Ausbildung combines practical work with vocational study; internships may have different requirements.</p><span className="guide-tag">GERMAN WORKPLACE</span></article>
              <article className="guide-card"><span className="guide-number">03</span><h2>Check language expectations</h2><p>When an advert doesn’t mention a language, that isn’t a promise either way. Check the original listing or ask the hiring team before applying.</p><span className="guide-tag">LANGUAGE & CULTURE</span></article>
              <article className="guide-card"><span className="guide-number">04</span><h2>Understand work authorization</h2><p>Visa and work-permit requirements depend on your individual situation. Confirm details through official German government resources or a qualified adviser.</p><span className="guide-tag">WORK AUTHORIZATION</span></article>
            </div>
            <p className="guide-disclaimer">This guide is general information, not legal or immigration advice. Always check official sources for your circumstances.</p>
          </section>
        )}
      </main>

      <footer className="site-footer">
        <div className="footer-inner">
          <button className="brand footer-brand" type="button" onClick={goHome}><span className="brand-mark">A<span>.</span></span><span>Arbeitslos</span></button>
          <p>Make room for what’s next.</p>
          <span className="footer-note">Job information is provided by original listing sources.</span>
        </div>
      </footer>

      {selectedJob && (
        <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelectedJob(null); }}>
          <section className="job-modal" role="dialog" aria-modal="true" aria-labelledby="modal-title">
            <button className="modal-close icon-button" type="button" aria-label="Close job details" onClick={() => setSelectedJob(null)}><Icon name="close" size={19} /></button>
            <span className="job-category modal-category">{selectedJob.category}</span>
            <h2 id="modal-title">{selectedJob.title}</h2>
            <p className="modal-company">{selectedJob.company}</p>
            <div className="modal-meta">
              <span><Icon name="pin" size={16} />{selectedJob.location}</span>
              <span><Icon name="briefcase" size={16} />{selectedJob.employmentType}</span>
              <span><Icon name="calendar" size={16} />Posted {formatDate(selectedJob.postedAt)}</span>
            </div>
            <div className="detail-grid">
              <div><span>Career area</span><strong>{selectedJob.category}</strong></div>
              <div><span>Language</span><strong>{displayLanguage(selectedJob.language)}</strong></div>
              <div><span>Visa sponsorship</span><strong>{displayVisa(selectedJob.visa)}</strong></div>
              <div><span>Location</span><strong>{selectedJob.state || selectedJob.location}</strong></div>
            </div>
            <div className="source-note"><Icon name="sparkles" size={17} /><p>For the full description and requirements, view the original listing. Information not provided by the source is left unspecified.</p></div>
            <div className="modal-actions">
              <a className="primary-button" href={selectedJob.url} target="_blank" rel="noopener noreferrer" onClick={() => setToast("Opening the original application page")}>
                View original listing <Icon name="external" size={16} />
              </a>
              <button className="secondary-button" type="button" disabled={pendingActions.has(`saved:${selectedJob.id}`)} onClick={() => void toggleSaved(selectedJob)}>
                <Icon name="bookmark" size={16} />{savedIds.has(selectedJob.id) ? "Saved" : "Save job"}
              </button>
              <button className="secondary-button" type="button" disabled={pendingActions.has(`application:${selectedJob.id}`)} onClick={() => void trackApplication(selectedJob)}>
                <Icon name="check" size={16} />Track application
              </button>
            </div>
            <button className="copy-link-button" type="button" onClick={() => void copyListingLink(selectedJob)}>Copy original listing link</button>
            <p className="external-note">You’ll apply on the original employer or job-board website. Visiting it won’t mark this role as applied.</p>
          </section>
        </div>
      )}

      {accountDialogOpen && (
        <div
          className="modal-backdrop account-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setAccountDialogOpen(false);
          }}
        >
          <section className="account-modal" role="dialog" aria-modal="true" aria-labelledby="account-title">
            <button className="modal-close icon-button" type="button" aria-label="Close account dialog" onClick={() => setAccountDialogOpen(false)}>
              <Icon name="close" size={19} />
            </button>
            {user ? (
              <>
                <span className="account-avatar"><Icon name="user" size={23} /></span>
                <h2 id="account-title">Your account</h2>
                <p className="account-email">{user.email || "Signed in with Google"}</p>
                <p className="account-description">Your saved jobs, application statuses and private notes are stored securely with your account.</p>
                {accountDataLoading && <p className="account-loading" role="status">Syncing your account data…</p>}
                {accountError && (
                  <div className="error-state account-error" role="alert">
                    <p>{accountError}</p>
                    <button className="text-button" type="button" onClick={retryAccountData}>Try again</button>
                  </div>
                )}
                <button className="secondary-button account-signout" type="button" disabled={authBusy} onClick={() => void signOut()}>
                  {authBusy ? "Signing out…" : "Sign out"}
                </button>
              </>
            ) : (
              <>
                <span className="account-avatar"><Icon name="user" size={23} /></span>
                <h2 id="account-title">Keep your next move organised.</h2>
                <p className="account-description">Sign in to save jobs and track applications privately across your devices.</p>
                {isSupabaseConfigured() ? (
                  <button className="google-signin-button" type="button" disabled={authBusy} onClick={() => void signInWithGoogle()}>
                    <span aria-hidden="true">G</span>
                    {authBusy ? "Connecting to Google…" : "Continue with Google"}
                  </button>
                ) : (
                  <div className="account-setup-note" role="note">
                    <strong>Sign-in setup is not finished.</strong>
                    <p>Add <code>NEXT_PUBLIC_SUPABASE_URL</code> and <code>NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY</code> to <code>.env.local</code>, then configure Google sign-in in Supabase.</p>
                  </div>
                )}
                <p className="account-privacy-note">Your account data is visible only to you.</p>
              </>
            )}
          </section>
        </div>
      )}

      {toast && <div className="toast-message" role="status">{toast}</div>}
    </div>
  );
}
