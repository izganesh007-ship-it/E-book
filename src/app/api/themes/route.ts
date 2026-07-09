import { THEMES } from "@/lib/themes";
import { POSTERS } from "@/lib/posters";

export async function GET() {
  return Response.json({ themes: THEMES, posters: POSTERS });
}
