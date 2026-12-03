import { NextResponse } from "next/server";
import { getChatGPTUser } from "../../chatgpt-auth";
import { evidenceLabels, type Evidence } from "../../../lib/platform";
import {
  createActionRunner, envelope, identity, InputError, mutateWorkspace, projectView, readWorkspace, type Uploaded,
} from "../../../lib/workspace";

export const dynamic = "force-dynamic";
const photoTypes = ["image/jpeg", "image/png", "image/webp"];
const maxFile = 2_500_000;
const maxPayload = 13_000_000;

export async function GET(request: Request) {
  const user = await getChatGPTUser();
  if (!user) return NextResponse.json({ error: "Сначала войдите в демо." }, { status: 401 });
  const url = new URL(request.url);
  const { person, role } = identity(url.searchParams.get("role"), url.searchParams.get("person"));
  const { state } = await readWorkspace(user.userId);
  return NextResponse.json(projectView(state, role, person), { headers: { "Cache-Control": "no-store" } });
}

async function parseRequest(request: Request) {
  if (Number(request.headers.get("content-length")) > maxPayload) throw new InputError("Файлы слишком большие.", 413);
  if (!request.headers.get("content-type")?.startsWith("multipart/form-data")) {
    return { raw: await request.json(), files: [] as { slot: Evidence; blob: File }[] };
  }
  const form = await request.formData();
  const raw = JSON.parse(String(form.get("payload") ?? ""));
  const files: { slot: Evidence; blob: File }[] = [];
  for (const [key, file] of form.entries()) {
    if (!key.startsWith("file:")) continue;
    const slot = key.slice(5) as Evidence;
    if (!(slot in evidenceLabels) || files.some((item) => item.slot === slot) || typeof file === "string" ||
        !photoTypes.includes(file.type) || file.size < 8 || file.size > maxFile) {
      throw new InputError("Используйте по одному фото JPEG, PNG или WebP до 2,5 МБ на поле.");
    }
    const header = new Uint8Array(await file.slice(0, 12).arrayBuffer());
    const ascii = new TextDecoder().decode(header);
    const valid = file.type === "image/jpeg" ? header[0] === 255 && header[1] === 216 && header[2] === 255
      : file.type === "image/png" ? header[0] === 137 && ascii.slice(1, 4) === "PNG"
      : ascii.startsWith("RIFF") && ascii.slice(8, 12) === "WEBP";
    if (!valid) throw new InputError("Файл не соответствует формату изображения.");
    files.push({ slot, blob: file });
  }
  if (files.length > 4) throw new InputError("Можно прикрепить до четырёх изображений.");
  return { raw, files };
}

export async function POST(request: Request) {
  const user = await getChatGPTUser();
  if (!user) return NextResponse.json({ error: "Сначала войдите в демо." }, { status: 401 });
  const origin = request.headers.get("origin");
  if (origin && new URL(origin).host !== new URL(request.url).host) {
    return NextResponse.json({ error: "Этот запрос должен быть отправлен со страницы сервиса." }, { status: 403 });
  }
  try {
    const { raw, files } = await parseRequest(request);
    const parsed = envelope.safeParse(raw);
    if (!parsed.success) throw new InputError("Проверьте обязательные поля и формат данных.");
    const { id, role, person, action } = parsed.data;
    const uploads: Uploaded[] = files.map(({ slot, blob }) => ({
      entry: { id: id + "-" + slot, slot, by: role === "organizer" ? "organizer" : "resident" },
      blob,
    }));
    const state = await mutateWorkspace(user.userId, id, createActionRunner(user.userId, id, role, person, action, uploads));
    return NextResponse.json(projectView(state, role, person), { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof InputError) return NextResponse.json({ error: error.message }, { status: error.status });
    if (error instanceof SyntaxError) return NextResponse.json({ error: "Запрос не удалось прочитать." }, { status: 400 });
    console.error("Platform operation failed", error instanceof Error ? error.name : "UnknownError");
    return NextResponse.json({ error: "Операция недоступна. Попробуйте ещё раз." }, { status: 500 });
  }
}
