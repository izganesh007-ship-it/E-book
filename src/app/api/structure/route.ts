import { structureText } from "@/lib/structurer";
import { NextRequest } from "next/server";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { text, title, author } = body as {
      text: string;
      title?: string;
      author?: string;
    };

    if (!text || !text.trim()) {
      return Response.json({ error: "No text provided" }, { status: 400 });
    }

    const bookData = structureText(text, title || "", author || "");
    return Response.json(bookData);
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Unknown error";
    return Response.json({ error: msg }, { status: 500 });
  }
}
