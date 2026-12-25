import { AccessForm } from "@/app/access/access-form";

type AccessPageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function safeNextPath(value: string | string[] | undefined) {
  const candidate = Array.isArray(value) ? value[0] : value;
  return candidate?.startsWith("/") && !candidate.startsWith("//") ? candidate : "/";
}

export default async function AccessPage({ searchParams }: AccessPageProps) {
  const query = await searchParams;
  return <AccessForm nextPath={safeNextPath(query.next)} />;
}
