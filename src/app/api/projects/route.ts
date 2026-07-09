import { db } from "@/db";
import { ebookProjects } from "@/db/schema";
import { desc } from "drizzle-orm";
import { NextRequest } from "next/server";

export async function GET() {
  try {
    const projects = await db
      .select()
      .from(ebookProjects)
      .orderBy(desc(ebookProjects.createdAt))
      .limit(50);
    return Response.json(projects);
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Unknown error";
    return Response.json({ error: msg }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { title, author, theme, subTheme, poster, bookData, wordCount, chapterCount } = body;

    const [project] = await db
      .insert(ebookProjects)
      .values({
        title: title || "Untitled",
        author: author || "Anonymous",
        theme: theme || "novel",
        subTheme: subTheme || "classic",
        poster: poster || "midnight-luxe",
        bookData: bookData || null,
        wordCount: wordCount || 0,
        chapterCount: chapterCount || 0,
      })
      .returning();

    return Response.json(project);
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Unknown error";
    return Response.json({ error: msg }, { status: 500 });
  }
}
