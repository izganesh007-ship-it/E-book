export interface ContentBlock {
  type: "paragraph" | "blockquote" | "code" | "list_item" | "heading";
  content: string;
}

export interface Chapter {
  title: string;
  content: ContentBlock[];
}

export interface BookData {
  title: string;
  author: string;
  chapters: Chapter[];
  metadata: {
    wordCount: number;
    chapterCount: number;
    estimatedPages: number;
    generatedAt: string;
  };
}

export function structureText(
  rawText: string,
  title: string,
  author: string
): BookData {
  const lines = rawText.trim().split("\n");

  if (!title && lines.length > 0) {
    const firstLine = lines[0].trim();
    if (firstLine.length < 100 && !firstLine.startsWith("#")) {
      title = firstLine;
      lines.shift();
    }
  }

  if (!title) title = "Untitled eBook";
  if (!author) author = "Anonymous";

  const chapters: Chapter[] = [];
  let currentChapter: { title: string; content: string[] } = {
    title: "Introduction",
    content: [],
  };

  const chapterPatterns = [
    /^(?:Chapter|CHAPTER|Ch\.|CH\.)\s*(\d+|[IVXivx]+|[A-Z])\s*[.:\-]?\s*(.*)$/,
    /^(?:Part|PART|Section|SECTION)\s*(\d+)\s*[.:\-]?\s*(.*)$/,
    /^#{1,2}\s+(.+)$/,
    /^(\d+)\.\s+([A-Z][^a-z]{0,50})$/,
    /^\*\*\*\s*$/,
  ];

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;

    let isChapterHeader = false;
    let chapterTitle = "";

    for (const pattern of chapterPatterns) {
      const match = trimmed.match(pattern);
      if (match) {
        isChapterHeader = true;
        if (match.length > 2 && match[2]) {
          chapterTitle = match[2].trim() || `Chapter ${match[1]}`;
        } else if (match[1]) {
          chapterTitle = match[1].trim();
        } else {
          chapterTitle = "New Section";
        }
        break;
      }
    }

    if (isChapterHeader) {
      if (currentChapter.content.length > 0) {
        chapters.push(processRawChapter(currentChapter));
      }
      currentChapter = { title: chapterTitle, content: [] };
    } else {
      currentChapter.content.push(trimmed);
    }
  }

  if (currentChapter.content.length > 0) {
    chapters.push(processRawChapter(currentChapter));
  }

  if (chapters.length === 0) {
    const paragraphs = rawText
      .split("\n\n")
      .map((p) => p.trim())
      .filter(Boolean);
    const mid = Math.max(1, Math.floor(paragraphs.length / 2));
    chapters.push(
      processRawChapter({ title: "Part One", content: paragraphs.slice(0, mid) }),
      processRawChapter({ title: "Part Two", content: paragraphs.slice(mid) })
    );
  }

  const wordCount = chapters.reduce(
    (total, ch) =>
      total +
      ch.content.reduce(
        (sum, block) => sum + block.content.split(/\s+/).length,
        0
      ),
    0
  );

  return {
    title,
    author,
    chapters,
    metadata: {
      wordCount,
      chapterCount: chapters.length,
      estimatedPages: Math.max(1, Math.floor(wordCount / 250)),
      generatedAt: new Date().toLocaleDateString("en-US", {
        year: "numeric",
        month: "long",
        day: "numeric",
      }),
    },
  };
}

function processRawChapter(raw: {
  title: string;
  content: string[];
}): Chapter {
  const blocks: ContentBlock[] = [];

  for (const para of raw.content) {
    const trimmed = para.trim();
    if (!trimmed) continue;

    if (trimmed.startsWith("> ")) {
      blocks.push({ type: "blockquote", content: trimmed.slice(2) });
    } else if (trimmed.startsWith("```") || trimmed.startsWith("    ")) {
      blocks.push({
        type: "code",
        content: trimmed.startsWith("```")
          ? trimmed.slice(3).trim()
          : trimmed.slice(4),
      });
    } else if (/^(\d+\.|[-*+])\s/.test(trimmed)) {
      blocks.push({ type: "list_item", content: trimmed });
    } else if (/^###?\s/.test(trimmed)) {
      blocks.push({
        type: "heading",
        content: trimmed.replace(/^#+\s*/, ""),
      });
    } else {
      blocks.push({ type: "paragraph", content: trimmed });
    }
  }

  return { title: raw.title, content: blocks };
}
