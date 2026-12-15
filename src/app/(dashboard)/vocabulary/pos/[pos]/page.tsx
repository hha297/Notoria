import { notFound } from "next/navigation";
import { VocabularyDictionary } from "@/components/vocabulary/vocabulary-dictionary";
import { canonicalPartOfSpeech } from "@/lib/vocabulary/display";
import { getActiveWorkspace } from "@/lib/workspace";

export default async function VocabularyPosDictionaryPage({
  params,
}: {
  params: Promise<{ pos: string }>;
}) {
  const { pos } = await params;
  const key = canonicalPartOfSpeech(decodeURIComponent(pos));
  if (!key) notFound();

  const workspace = await getActiveWorkspace();
  if (!workspace) notFound();

  return (
    <VocabularyDictionary
      pos={key}
      workspaceId={workspace.id}
      workspaceName={workspace.name}
    />
  );
}
