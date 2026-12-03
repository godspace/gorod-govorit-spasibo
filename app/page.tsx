import { requireChatGPTUser } from "./chatgpt-auth";
import { projectView, readWorkspace } from "../lib/workspace";
import CivicApp from "./civic-app";

export const dynamic = "force-dynamic";

export default async function Page() {
  const user = await requireChatGPTUser("/");
  const { state } = await readWorkspace(user.userId);
  return <CivicApp initial={projectView(state, "resident", "anna")} />;
}
