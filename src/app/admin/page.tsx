import { getAccount, getUser } from "@/admin/account";
import { Editor } from "@/admin/Editor";
import { Login } from "@/admin/Login";
import { listVersions, readContent } from "@/content/store";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const user = await getUser();
  if (!user) return <Login ready={Boolean(await getAccount())} />;
  const { content, revision } = await readContent();
  return <Editor user={user} initial={content} revision={revision} versions={await listVersions()} />;
}
