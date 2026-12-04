import { getChatGPTUser } from "../../chatgpt-auth";
import { getImage, identity, readWorkspace } from "../../../lib/workspace";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const user = await getChatGPTUser();
  if (!user) return new Response(null, { status: 401 });
  const params = new URL(request.url).searchParams;
  const id = params.get("id");
  if (!id || !/^[a-f0-9-]{36}-(photo|ticket|before|after)$/.test(id)) return new Response(null, { status: 404 });
  const { person, role } = identity(params.get("role"), params.get("person"));
  const { state } = await readWorkspace(user.userId);
  const inReport = state.reports.some((report) =>
    (role === "moderator" || role === "organizer" || (role === "resident" && person === report.person)) &&
      report.files.some((file) => file.id === id));
  const organizerFile = Object.entries(state.organizerPhotos).some(([key, photos]) =>
    (role === "organizer" || role === "moderator" || key.endsWith(":" + person)) && photos.some((file) => file.id === id));
  if (!inReport && !organizerFile) return new Response(null, { status: 404 });
  const object = await getImage(user.userId, id);
  if (!object) return new Response(null, { status: 404 });
  return new Response(object.body, {
    headers: {
      "Content-Type": object.httpMetadata?.contentType ?? "application/octet-stream",
      "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff",
    },
  });
}
