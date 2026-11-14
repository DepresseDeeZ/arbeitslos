import JobExplorer from "@/components/job-explorer";

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const read = (key: string) => {
    const value = params[key];
    return typeof value === "string" ? value : "";
  };

  return (
    <JobExplorer
      initialFilters={{
        q: read("q"),
        location: read("location"),
        category: read("category"),
        type: read("type"),
        language: read("language"),
        visa: read("visa"),
      }}
    />
  );
}
