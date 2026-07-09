"use client";

import { useState, useCallback, useRef, useEffect, useMemo } from "react";
import { THEMES, getSubTheme } from "@/lib/themes";
import type { SubTheme, Theme } from "@/lib/themes";
import { POSTERS } from "@/lib/posters";
import type { PosterDesign } from "@/lib/posters";
import { generatePosterSVG, getBookHTML } from "@/lib/pdf-generator";
import type { BookData, Chapter } from "@/lib/structurer";

type Step = 1 | 2 | 3 | 4 | 5;

export default function HomePage() {
  // Core state
  const [step, setStep] = useState<Step>(1);
  const [files, setFiles] = useState<{ name: string; content: string }[]>([]);
  const [manualText, setManualText] = useState("");
  const [title, setTitle] = useState("");
  const [author, setAuthor] = useState("");
  const [tagline, setTagline] = useState("");
  const [selectedTheme, setSelectedTheme] = useState<string>("literary");
  const [selectedSubTheme, setSelectedSubTheme] = useState<string>("penguin-classic");
  const [selectedPoster, setSelectedPoster] = useState<string>("obsidian-gold");
  const [bookData, setBookData] = useState<BookData | null>(null);
  const [loading, setLoading] = useState(false);
  const [toast, setToast] = useState<{ msg: string; type: "success" | "error" | "info" } | null>(null);
  const [previewHTML, setPreviewHTML] = useState("");
  const [dragOver, setDragOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Advanced features
  const [editingChapter, setEditingChapter] = useState<number | null>(null);
  const [chapterTitle, setChapterTitle] = useState("");
  const [showThemePreview, setShowThemePreview] = useState(false);
  const [customAccent, setCustomAccent] = useState("");
  const [fontSize, setFontSize] = useState<"small" | "medium" | "large">("medium");
  const [isDarkPreview, setIsDarkPreview] = useState(false);

  const showToast = useCallback(
    (msg: string, type: "success" | "error" | "info" = "info") => {
      setToast({ msg, type });
      setTimeout(() => setToast(null), 3500);
    },
    []
  );

  // Reading time calculation
  const readingTime = useMemo(() => {
    if (!bookData) return null;
    const wordsPerMinute = 200;
    const minutes = Math.ceil(bookData.metadata.wordCount / wordsPerMinute);
    const hours = Math.floor(minutes / 60);
    const remainingMinutes = minutes % 60;
    return hours > 0 ? `${hours}h ${remainingMinutes}m` : `${minutes}m`;
  }, [bookData]);

  // File handling
  const handleFiles = useCallback(
    async (fileList: FileList) => {
      const newFiles: { name: string; content: string }[] = [];
      for (let i = 0; i < fileList.length; i++) {
        const file = fileList[i];
        if (file.name.endsWith(".txt") || file.type === "text/plain") {
          const text = await file.text();
          newFiles.push({ name: file.name, content: text });
        }
      }
      if (newFiles.length === 0) {
        showToast("Please upload .txt files only", "error");
        return;
      }
      setFiles((prev) => [...prev, ...newFiles]);
      showToast(`${newFiles.length} file(s) added`, "success");
    },
    [showToast]
  );

  const removeFile = useCallback((index: number) => {
    setFiles((prev) => prev.filter((_, i) => i !== index));
  }, []);

  const reorderFiles = useCallback((from: number, to: number) => {
    setFiles((prev) => {
      const updated = [...prev];
      const [moved] = updated.splice(from, 1);
      updated.splice(to, 0, moved);
      return updated;
    });
  }, []);

  const getCombinedText = useCallback(() => {
    if (files.length > 0) {
      return files.map((f) => f.content).join("\n\n---\n\n");
    }
    return manualText;
  }, [files, manualText]);

  // Structure text
  const handleStructure = useCallback(async () => {
    const text = getCombinedText();
    if (!text.trim()) {
      showToast("Please add some text or upload files", "error");
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/structure", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, title, author }),
      });
      const data = await res.json();
      if (data.error) throw new Error(data.error);
      setBookData(data as BookData);
      setStep(2);
      showToast("Text structured into chapters!", "success");
    } catch (e) {
      showToast(e instanceof Error ? e.message : "Structuring failed", "error");
    } finally {
      setLoading(false);
    }
  }, [getCombinedText, title, author, showToast]);

  // Chapter editing
  const startEditChapter = useCallback((index: number) => {
    if (!bookData) return;
    setEditingChapter(index);
    setChapterTitle(bookData.chapters[index].title);
  }, [bookData]);

  const saveChapterEdit = useCallback(() => {
    if (!bookData || editingChapter === null) return;
    const updatedChapters = [...bookData.chapters];
    updatedChapters[editingChapter] = {
      ...updatedChapters[editingChapter],
      title: chapterTitle,
    };
    setBookData({ ...bookData, chapters: updatedChapters });
    setEditingChapter(null);
    showToast("Chapter updated", "success");
  }, [bookData, editingChapter, chapterTitle, showToast]);

  const moveChapter = useCallback((from: number, direction: "up" | "down") => {
    if (!bookData) return;
    const to = direction === "up" ? from - 1 : from + 1;
    if (to < 0 || to >= bookData.chapters.length) return;
    const updatedChapters = [...bookData.chapters];
    [updatedChapters[from], updatedChapters[to]] = [updatedChapters[to], updatedChapters[from]];
    setBookData({ ...bookData, chapters: updatedChapters });
  }, [bookData]);

  const deleteChapter = useCallback((index: number) => {
    if (!bookData || bookData.chapters.length <= 1) return;
    const updatedChapters = bookData.chapters.filter((_, i) => i !== index);
    const wordCount = updatedChapters.reduce(
      (total, ch) => total + ch.content.reduce((sum, block) => sum + block.content.split(/\s+/).length, 0), 0
    );
    setBookData({
      ...bookData,
      chapters: updatedChapters,
      metadata: {
        ...bookData.metadata,
        chapterCount: updatedChapters.length,
        wordCount,
        estimatedPages: Math.max(1, Math.floor(wordCount / 250)),
      },
    });
    showToast("Chapter deleted", "info");
  }, [bookData, showToast]);

  // Generate preview
  const generatePreview = useCallback(() => {
    if (!bookData) return;
    const sub = getSubTheme(selectedTheme, selectedSubTheme);
    const poster = POSTERS.find((p) => p.id === selectedPoster);
    if (!sub || !poster) return;

    const posterSvg = generatePosterSVG(
      bookData.title,
      bookData.author,
      poster,
      600,
      900
    );
    const html = getBookHTML(bookData, sub, posterSvg);
    setPreviewHTML(html);
    setStep(5);
    showToast("Preview generated!", "success");
  }, [bookData, selectedTheme, selectedSubTheme, selectedPoster, showToast]);

  // Save project
  const saveProject = useCallback(async () => {
    if (!bookData) return;
    try {
      await fetch("/api/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: bookData.title,
          author: bookData.author,
          theme: selectedTheme,
          subTheme: selectedSubTheme,
          poster: selectedPoster,
          wordCount: bookData.metadata.wordCount,
          chapterCount: bookData.metadata.chapterCount,
        }),
      });
      showToast("Project saved!", "success");
    } catch {
      showToast("Failed to save project", "error");
    }
  }, [bookData, selectedTheme, selectedSubTheme, selectedPoster, showToast]);

  // Download handlers
  const downloadHTML = useCallback(() => {
    if (!previewHTML) {
      // Generate if not already
      if (!bookData) return;
      const sub = getSubTheme(selectedTheme, selectedSubTheme);
      const poster = POSTERS.find((p) => p.id === selectedPoster);
      if (!sub || !poster) return;
      const posterSvg = generatePosterSVG(bookData.title, bookData.author, poster, 600, 900);
      const html = getBookHTML(bookData, sub, posterSvg);
      const blob = new Blob([html], { type: "text/html" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${bookData.title || "ebook"}.html`;
      a.click();
      URL.revokeObjectURL(url);
    } else {
      const blob = new Blob([previewHTML], { type: "text/html" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${bookData?.title || "ebook"}.html`;
      a.click();
      URL.revokeObjectURL(url);
    }
    showToast("HTML downloaded!", "success");
  }, [previewHTML, bookData, selectedTheme, selectedSubTheme, selectedPoster, showToast]);

  const downloadTXT = useCallback(() => {
    if (!bookData) return;
    let txt = `${bookData.title.toUpperCase()}\nby ${bookData.author}\n\n${"═".repeat(60)}\nTABLE OF CONTENTS\n${"═".repeat(60)}\n\n`;
    bookData.chapters.forEach((ch, i) => {
      txt += `  ${String(i + 1).padStart(2, "0")}. ${ch.title}\n`;
    });
    txt += `\n${"═".repeat(60)}\n`;
    bookData.chapters.forEach((ch, i) => {
      txt += `\n\n${"─".repeat(60)}\nCHAPTER ${i + 1}: ${ch.title.toUpperCase()}\n${"─".repeat(60)}\n\n`;
      ch.content.forEach((b) => { txt += `${b.content}\n\n`; });
    });
    txt += `\n${"═".repeat(60)}\n~ THE END ~\n\nGenerated by eBook Factory Pro\n${bookData.metadata.generatedAt}\n`;
    const blob = new Blob([txt], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${bookData.title || "ebook"}.txt`;
    a.click();
    URL.revokeObjectURL(url);
    showToast("TXT downloaded!", "success");
  }, [bookData, showToast]);

  const downloadMD = useCallback(() => {
    if (!bookData) return;
    let md = `# ${bookData.title}\n\n**by ${bookData.author}**\n\n*${bookData.metadata.generatedAt}*\n\n---\n\n## Table of Contents\n\n`;
    bookData.chapters.forEach((ch, i) => {
      md += `${i + 1}. [${ch.title}](#chapter-${i + 1})\n`;
    });
    md += `\n---\n`;
    bookData.chapters.forEach((ch, i) => {
      md += `\n## Chapter ${i + 1}: ${ch.title}\n\n`;
      ch.content.forEach((b) => {
        if (b.type === "blockquote") md += `> ${b.content}\n\n`;
        else if (b.type === "code") md += `\`\`\`\n${b.content}\n\`\`\`\n\n`;
        else if (b.type === "heading") md += `### ${b.content}\n\n`;
        else md += `${b.content}\n\n`;
      });
    });
    md += `\n---\n\n*~ The End ~*\n\n*Generated by eBook Factory Pro*\n`;
    const blob = new Blob([md], { type: "text/markdown" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${bookData.title || "ebook"}.md`;
    a.click();
    URL.revokeObjectURL(url);
    showToast("Markdown downloaded!", "success");
  }, [bookData, showToast]);

  const downloadBulk = useCallback(async () => {
    if (!bookData) return;
    setLoading(true);
    try {
      const sub = getSubTheme(selectedTheme, selectedSubTheme);
      const poster = POSTERS.find((p) => p.id === selectedPoster);
      if (!sub || !poster) throw new Error("Theme or poster not found");

      const JSZip = (await import("jszip")).default;
      const zip = new JSZip();

      // Generate HTML
      const posterSvg = generatePosterSVG(bookData.title, bookData.author, poster, 1200, 1800);
      const html = previewHTML || getBookHTML(bookData, sub, posterSvg);
      zip.file(`${bookData.title}.html`, html);

      // TXT
      let txt = `${bookData.title.toUpperCase()}\nby ${bookData.author}\n\n`;
      bookData.chapters.forEach((ch, i) => {
        txt += `\nChapter ${i + 1}: ${ch.title}\n${"─".repeat(40)}\n\n`;
        ch.content.forEach((b) => { txt += `${b.content}\n\n`; });
      });
      zip.file(`${bookData.title}.txt`, txt);

      // Markdown
      let md = `# ${bookData.title}\n\n**by ${bookData.author}**\n\n---\n\n`;
      bookData.chapters.forEach((ch, i) => {
        md += `## Chapter ${i + 1}: ${ch.title}\n\n`;
        ch.content.forEach((b) => {
          if (b.type === "blockquote") md += `> ${b.content}\n\n`;
          else if (b.type === "code") md += `\`\`\`\n${b.content}\n\`\`\`\n\n`;
          else md += `${b.content}\n\n`;
        });
      });
      zip.file(`${bookData.title}.md`, md);

      // Poster SVG (high-res)
      zip.file(`${bookData.title}_cover.svg`, posterSvg);

      // JSON data
      zip.file(`${bookData.title}_data.json`, JSON.stringify(bookData, null, 2));

      const blob = await zip.generateAsync({ type: "blob" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${bookData.title}_bundle.zip`;
      a.click();
      URL.revokeObjectURL(url);
      showToast("Bundle downloaded!", "success");
    } catch (e) {
      showToast("Download failed", "error");
    } finally {
      setLoading(false);
    }
  }, [bookData, previewHTML, selectedTheme, selectedSubTheme, selectedPoster, showToast]);

  const currentTheme = THEMES.find((t) => t.id === selectedTheme);
  const currentSubTheme = getSubTheme(selectedTheme, selectedSubTheme);
  const currentPoster = POSTERS.find((p) => p.id === selectedPoster);

  // When theme changes, update subtheme to first option
  useEffect(() => {
    const theme = THEMES.find((t) => t.id === selectedTheme);
    if (theme && theme.subThemes.length > 0) {
      setSelectedSubTheme(theme.subThemes[0].id);
    }
  }, [selectedTheme]);

  return (
    <div className="min-h-screen p-4 md:p-6 lg:p-8">
      {/* Header */}
      <header className="glass max-w-7xl mx-auto mb-6 overflow-hidden">
        <div className="titlebar">
          <div className="dot-red titlebar-dot" />
          <div className="dot-yellow titlebar-dot" />
          <div className="dot-green titlebar-dot" />
          <div className="flex-1 text-center">
            <span className="text-xs font-medium" style={{ color: "var(--text-tertiary)" }}>
              eBook Factory Pro — Professional eBook Generator
            </span>
          </div>
        </div>
        <div className="px-6 py-5 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight flex items-center gap-3">
              <span className="text-3xl">📚</span>
              eBook Factory Pro
              <span className="badge badge-purple text-xs">v2.0</span>
            </h1>
            <p className="text-sm mt-1" style={{ color: "var(--text-secondary)" }}>
              100 professional themes • 12 designer posters • Multi-file upload • Bulk export
            </p>
          </div>
          <div className="flex items-center gap-4">
            <div className="step-indicator">
              {[1, 2, 3, 4, 5].map((s) => (
                <div
                  key={s}
                  className={`step-dot ${s === step ? "active" : ""} ${s < step ? "completed" : ""}`}
                  title={["Upload", "Theme", "Poster", "Review", "Preview"][s - 1]}
                />
              ))}
            </div>
            <div className="text-xs font-medium px-3 py-1 rounded-full" style={{ background: "rgba(0,113,227,0.1)", color: "var(--accent)" }}>
              Step {step}/5
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto">
        {/* Step 1: Upload & Input */}
        {step === 1 && (
          <div className="animate-fadeIn">
            <div className="glass p-6 mb-6">
              <h2 className="text-lg font-semibold mb-1 flex items-center gap-2">
                📄 Add Your Content
                <span className="badge badge-blue">Step 1</span>
              </h2>
              <p className="text-sm mb-6" style={{ color: "var(--text-secondary)" }}>
                Upload multiple .txt files or paste text directly. Drag to reorder files.
              </p>

              {/* Drop Zone */}
              <div
                className={`drop-zone mb-6 ${dragOver ? "dragover" : ""}`}
                onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
                onDragLeave={() => setDragOver(false)}
                onDrop={(e) => { e.preventDefault(); setDragOver(false); handleFiles(e.dataTransfer.files); }}
                onClick={() => fileInputRef.current?.click()}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".txt,text/plain"
                  multiple
                  className="hidden"
                  onChange={(e) => e.target.files && handleFiles(e.target.files)}
                />
                <div className="text-5xl mb-3">📁</div>
                <p className="font-semibold text-base mb-1">
                  Drop .txt files here or click to browse
                </p>
                <p className="text-sm" style={{ color: "var(--text-tertiary)" }}>
                  Multiple files supported — drag to reorder after upload
                </p>
              </div>

              {/* Uploaded Files */}
              {files.length > 0 && (
                <div className="mb-6">
                  <h3 className="text-sm font-semibold mb-3 flex items-center gap-2">
                    📎 Uploaded Files
                    <span className="badge badge-green">{files.length} files</span>
                    <span className="text-xs ml-auto" style={{ color: "var(--text-tertiary)" }}>
                      {files.reduce((t, f) => t + f.content.split(/\s+/).length, 0).toLocaleString()} total words
                    </span>
                  </h3>
                  <div className="space-y-2">
                    {files.map((f, i) => (
                      <div
                        key={i}
                        className="flex items-center justify-between p-3 rounded-xl group"
                        style={{ background: "rgba(0,0,0,0.03)" }}
                        draggable
                        onDragStart={(e) => e.dataTransfer.setData("text/plain", String(i))}
                        onDragOver={(e) => e.preventDefault()}
                        onDrop={(e) => {
                          e.preventDefault();
                          const from = parseInt(e.dataTransfer.getData("text/plain"));
                          if (!isNaN(from) && from !== i) reorderFiles(from, i);
                        }}
                      >
                        <div className="flex items-center gap-3">
                          <span className="text-xs font-mono px-2 py-1 rounded" style={{ background: "rgba(0,0,0,0.05)" }}>
                            {String(i + 1).padStart(2, "0")}
                          </span>
                          <span className="text-lg cursor-grab group-hover:opacity-100 opacity-50">⋮⋮</span>
                          <div>
                            <p className="text-sm font-medium">{f.name}</p>
                            <p className="text-xs" style={{ color: "var(--text-tertiary)" }}>
                              {f.content.split(/\s+/).length.toLocaleString()} words
                            </p>
                          </div>
                        </div>
                        <button onClick={() => removeFile(i)} className="btn-ghost text-red-500 text-xs">
                          Remove
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* OR divider */}
              {files.length === 0 && (
                <>
                  <div className="flex items-center gap-4 my-6">
                    <div className="flex-1 h-px" style={{ background: "var(--border)" }} />
                    <span className="text-xs font-semibold" style={{ color: "var(--text-tertiary)" }}>
                      OR PASTE TEXT DIRECTLY
                    </span>
                    <div className="flex-1 h-px" style={{ background: "var(--border)" }} />
                  </div>

                  <textarea
                    className="input-macos"
                    placeholder="Paste your book content here...&#10;&#10;Chapter 1: The Beginning&#10;&#10;It was a dark and stormy night..."
                    value={manualText}
                    onChange={(e) => setManualText(e.target.value)}
                    rows={12}
                  />
                  <div className="text-xs text-right mt-2" style={{ color: "var(--text-tertiary)" }}>
                    {manualText.split(/\s+/).filter(Boolean).length.toLocaleString()} words
                  </div>
                </>
              )}

              {/* Title, Author, Tagline */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-6">
                <div>
                  <label className="block text-sm font-medium mb-2">Book Title</label>
                  <input
                    type="text"
                    className="input-macos"
                    placeholder="Auto-detect or enter title"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-2">Author</label>
                  <input
                    type="text"
                    className="input-macos"
                    placeholder="Author name"
                    value={author}
                    onChange={(e) => setAuthor(e.target.value)}
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-2">Tagline <span className="text-xs opacity-50">(optional)</span></label>
                  <input
                    type="text"
                    className="input-macos"
                    placeholder="A gripping tale of..."
                    value={tagline}
                    onChange={(e) => setTagline(e.target.value)}
                  />
                </div>
              </div>

              <div className="flex justify-end mt-6">
                <button
                  className="btn-primary"
                  onClick={handleStructure}
                  disabled={loading || (!manualText.trim() && files.length === 0)}
                >
                  {loading ? (
                    <>
                      <span className="animate-spin">⏳</span> Processing...
                    </>
                  ) : (
                    <>Structure Into Chapters →</>
                  )}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Step 2: Choose Theme */}
        {step === 2 && bookData && (
          <div className="animate-fadeIn">
            {/* Stats Bar */}
            <div className="glass p-4 mb-6">
              <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
                <div className="stat-card">
                  <div className="stat-value">{bookData.metadata.chapterCount}</div>
                  <div className="stat-label">Chapters</div>
                </div>
                <div className="stat-card">
                  <div className="stat-value">{bookData.metadata.wordCount.toLocaleString()}</div>
                  <div className="stat-label">Words</div>
                </div>
                <div className="stat-card">
                  <div className="stat-value">{bookData.metadata.estimatedPages}</div>
                  <div className="stat-label">Est. Pages</div>
                </div>
                <div className="stat-card">
                  <div className="stat-value">{readingTime}</div>
                  <div className="stat-label">Reading Time</div>
                </div>
                <div className="stat-card">
                  <div className="stat-value">{bookData.chapters.reduce((s, c) => s + c.content.length, 0)}</div>
                  <div className="stat-label">Paragraphs</div>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Themes Column */}
              <div className="lg:col-span-2 glass p-6">
                <h2 className="text-lg font-semibold mb-1 flex items-center gap-2">
                  🎨 Choose Your Theme
                  <span className="badge badge-blue">Step 2</span>
                </h2>
                <p className="text-sm mb-6" style={{ color: "var(--text-secondary)" }}>
                  10 categories × 10 sub-themes = 100 unique designs
                </p>

                {/* Theme Grid */}
                <div className="grid grid-cols-2 md:grid-cols-5 gap-3 mb-6">
                  {THEMES.map((theme) => (
                    <div
                      key={theme.id}
                      className={`theme-card glass-subtle p-3 ${selectedTheme === theme.id ? "selected" : ""}`}
                      onClick={() => setSelectedTheme(theme.id)}
                    >
                      <div className="check-badge">✓</div>
                      <div
                        className="w-full h-12 rounded-lg mb-2"
                        style={{ background: theme.previewGradient }}
                      />
                      <div className="text-lg mb-0.5">{theme.icon}</div>
                      <h3 className="text-xs font-semibold leading-tight">{theme.name}</h3>
                      <p className="text-xs opacity-60">{theme.category}</p>
                    </div>
                  ))}
                </div>

                {/* Sub-themes */}
                {currentTheme && (
                  <div>
                    <h3 className="text-sm font-semibold mb-3 flex items-center gap-2">
                      Sub-themes for {currentTheme.name}
                      <span className="badge badge-purple">{currentTheme.subThemes.length}</span>
                    </h3>
                    <div className="flex flex-wrap gap-2 mb-6">
                      {currentTheme.subThemes.map((sub) => (
                        <button
                          key={sub.id}
                          className={`subtheme-pill flex items-center gap-2 ${selectedSubTheme === sub.id ? "selected" : ""}`}
                          onClick={() => setSelectedSubTheme(sub.id)}
                        >
                          <span
                            className="w-3 h-3 rounded-full border border-white/30"
                            style={{ background: sub.colors.accent }}
                          />
                          <span>{sub.name}</span>
                        </button>
                      ))}
                    </div>

                    {/* Sub-theme Live Preview */}
                    {currentSubTheme && (
                      <div
                        className="p-6 rounded-2xl border transition-all duration-300"
                        style={{
                          background: currentSubTheme.colors.background,
                          borderColor: currentSubTheme.colors.border,
                        }}
                      >
                        <div className="flex items-center gap-3 mb-4">
                          <div className="flex gap-1.5">
                            <div className="w-4 h-4 rounded-full" style={{ background: currentSubTheme.colors.primary }} />
                            <div className="w-4 h-4 rounded-full" style={{ background: currentSubTheme.colors.accent }} />
                            <div className="w-4 h-4 rounded-full" style={{ background: currentSubTheme.colors.secondary }} />
                          </div>
                          <span className="text-xs px-2 py-0.5 rounded" style={{ background: currentSubTheme.colors.surface, color: currentSubTheme.colors.textMuted }}>
                            {currentSubTheme.name}
                          </span>
                        </div>
                        <h4
                          className="text-2xl mb-2"
                          style={{
                            fontFamily: currentSubTheme.typography.headingFont,
                            fontWeight: currentSubTheme.typography.headingWeight,
                            color: currentSubTheme.colors.primary,
                          }}
                        >
                          Chapter 1: The Beginning
                        </h4>
                        <p
                          className="text-sm mb-4"
                          style={{
                            fontFamily: currentSubTheme.typography.bodyFont,
                            color: currentSubTheme.colors.text,
                            lineHeight: currentSubTheme.typography.lineHeight,
                          }}
                        >
                          {currentSubTheme.description}. This is how your body text will appear with this sub-theme applied. 
                          The typography and color palette work together to create a cohesive, professional reading experience.
                        </p>
                        <div className="flex items-center gap-3">
                          <div className="h-1 w-16 rounded" style={{ background: currentSubTheme.colors.accent }} />
                          <span className="text-xs" style={{ color: currentSubTheme.colors.textMuted }}>
                            {currentSubTheme.effects.dropCap && "✦ Drop caps"} 
                            {currentSubTheme.effects.ornaments && " ✦ Ornaments"}
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                <div className="flex justify-between mt-6 pt-4" style={{ borderTop: "1px solid var(--border)" }}>
                  <button className="btn-secondary" onClick={() => setStep(1)}>
                    ← Back to Content
                  </button>
                  <button className="btn-primary" onClick={() => setStep(3)}>
                    Choose Poster →
                  </button>
                </div>
              </div>

              {/* Chapter Editor */}
              <div className="glass p-6">
                <h3 className="text-sm font-semibold mb-4 flex items-center gap-2">
                  📑 Edit Chapters
                  <span className="badge badge-green">{bookData.chapters.length}</span>
                </h3>
                <div className="space-y-2 max-h-[500px] overflow-y-auto pr-2">
                  {bookData.chapters.map((ch, i) => (
                    <div
                      key={i}
                      className="p-3 rounded-xl group transition-all"
                      style={{ background: editingChapter === i ? "rgba(0,113,227,0.08)" : "rgba(0,0,0,0.02)" }}
                    >
                      {editingChapter === i ? (
                        <div className="flex gap-2">
                          <input
                            type="text"
                            className="input-macos flex-1 text-sm py-2"
                            value={chapterTitle}
                            onChange={(e) => setChapterTitle(e.target.value)}
                            onKeyDown={(e) => e.key === "Enter" && saveChapterEdit()}
                            autoFocus
                          />
                          <button className="btn-primary py-2 px-3 text-xs" onClick={saveChapterEdit}>Save</button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-mono px-1.5 py-0.5 rounded" style={{ background: "var(--accent)", color: "white" }}>
                            {String(i + 1).padStart(2, "0")}
                          </span>
                          <span className="text-sm font-medium flex-1 truncate">{ch.title}</span>
                          <div className="opacity-0 group-hover:opacity-100 flex gap-1 transition-opacity">
                            <button
                              onClick={() => moveChapter(i, "up")}
                              disabled={i === 0}
                              className="p-1 rounded hover:bg-black/5 disabled:opacity-30"
                              title="Move up"
                            >↑</button>
                            <button
                              onClick={() => moveChapter(i, "down")}
                              disabled={i === bookData.chapters.length - 1}
                              className="p-1 rounded hover:bg-black/5 disabled:opacity-30"
                              title="Move down"
                            >↓</button>
                            <button
                              onClick={() => startEditChapter(i)}
                              className="p-1 rounded hover:bg-black/5"
                              title="Edit"
                            >✏️</button>
                            <button
                              onClick={() => deleteChapter(i)}
                              className="p-1 rounded hover:bg-red-50 text-red-500"
                              disabled={bookData.chapters.length <= 1}
                              title="Delete"
                            >🗑</button>
                          </div>
                        </div>
                      )}
                      <div className="text-xs mt-1" style={{ color: "var(--text-tertiary)" }}>
                        {ch.content.length} blocks • {ch.content.reduce((s, b) => s + b.content.split(/\s+/).length, 0)} words
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Step 3: Choose Poster */}
        {step === 3 && bookData && (
          <div className="animate-fadeIn">
            <div className="glass p-6 mb-6">
              <h2 className="text-lg font-semibold mb-1 flex items-center gap-2">
                🖼️ Choose Your Cover Poster
                <span className="badge badge-blue">Step 3</span>
              </h2>
              <p className="text-sm mb-6" style={{ color: "var(--text-secondary)" }}>
                12 professionally designed poster styles — each rendered with your book&apos;s title
              </p>

              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-5">
                {POSTERS.map((poster) => (
                  <PosterPreviewCard
                    key={poster.id}
                    poster={poster}
                    title={bookData.title}
                    author={bookData.author}
                    selected={selectedPoster === poster.id}
                    onClick={() => setSelectedPoster(poster.id)}
                  />
                ))}
              </div>

              <div className="flex justify-between mt-8 pt-4" style={{ borderTop: "1px solid var(--border)" }}>
                <button className="btn-secondary" onClick={() => setStep(2)}>
                  ← Back to Theme
                </button>
                <button className="btn-primary" onClick={() => setStep(4)}>
                  Review & Export →
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Step 4: Review & Export */}
        {step === 4 && bookData && (
          <div className="animate-fadeIn">
            <div className="glass p-6 mb-6">
              <h2 className="text-lg font-semibold mb-4 flex items-center gap-2">
                📋 Review Your eBook
                <span className="badge badge-blue">Step 4</span>
              </h2>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Left: Info */}
                <div>
                  <div className="glass-subtle p-5 mb-4">
                    <h3 className="font-semibold mb-4 flex items-center gap-2">
                      Book Details
                      <button className="btn-ghost text-xs ml-auto" onClick={() => setStep(1)}>Edit ✏️</button>
                    </h3>
                    <div className="space-y-3 text-sm">
                      <div className="flex justify-between items-center">
                        <span style={{ color: "var(--text-secondary)" }}>Title</span>
                        <span className="font-semibold text-right max-w-[60%] truncate">{bookData.title}</span>
                      </div>
                      <div className="flex justify-between items-center">
                        <span style={{ color: "var(--text-secondary)" }}>Author</span>
                        <span className="font-medium">{bookData.author}</span>
                      </div>
                      <div className="flex justify-between items-center">
                        <span style={{ color: "var(--text-secondary)" }}>Theme</span>
                        <span className="font-medium">{currentTheme?.name}</span>
                      </div>
                      <div className="flex justify-between items-center">
                        <span style={{ color: "var(--text-secondary)" }}>Sub-theme</span>
                        <span className="font-medium">{currentSubTheme?.name}</span>
                      </div>
                      <div className="flex justify-between items-center">
                        <span style={{ color: "var(--text-secondary)" }}>Poster</span>
                        <span className="font-medium">{currentPoster?.name}</span>
                      </div>
                      <div className="h-px my-2" style={{ background: "var(--border)" }} />
                      <div className="flex justify-between items-center">
                        <span style={{ color: "var(--text-secondary)" }}>Chapters</span>
                        <span className="font-bold">{bookData.metadata.chapterCount}</span>
                      </div>
                      <div className="flex justify-between items-center">
                        <span style={{ color: "var(--text-secondary)" }}>Words</span>
                        <span className="font-bold">{bookData.metadata.wordCount.toLocaleString()}</span>
                      </div>
                      <div className="flex justify-between items-center">
                        <span style={{ color: "var(--text-secondary)" }}>Est. Pages</span>
                        <span className="font-bold">~{bookData.metadata.estimatedPages}</span>
                      </div>
                      <div className="flex justify-between items-center">
                        <span style={{ color: "var(--text-secondary)" }}>Reading Time</span>
                        <span className="font-bold">{readingTime}</span>
                      </div>
                    </div>
                  </div>

                  <div className="glass-subtle p-5">
                    <h3 className="font-semibold mb-3">Table of Contents</h3>
                    <div className="space-y-1 max-h-[200px] overflow-y-auto">
                      {bookData.chapters.map((ch, i) => (
                        <div key={i} className="flex items-center gap-2 text-sm py-1.5">
                          <span className="text-xs font-mono px-1.5 py-0.5 rounded" style={{ background: "var(--accent)", color: "white" }}>
                            {String(i + 1).padStart(2, "0")}
                          </span>
                          <span className="truncate">{ch.title}</span>
                          <span className="text-xs ml-auto opacity-50">
                            {ch.content.reduce((s, b) => s + b.content.split(/\s+/).length, 0)}w
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Right: Poster Preview */}
                <div className="flex flex-col items-center">
                  {currentPoster && (
                    <>
                      <div className="w-full max-w-[280px] shadow-2xl rounded-lg overflow-hidden">
                        <MiniPosterPreview
                          poster={currentPoster}
                          title={bookData.title}
                          author={bookData.author}
                        />
                      </div>
                      <p className="text-xs mt-3" style={{ color: "var(--text-tertiary)" }}>
                        {currentPoster.name} — {currentPoster.category}
                      </p>
                      <p className="text-xs mt-1 text-center max-w-[280px]" style={{ color: "var(--text-tertiary)" }}>
                        {currentPoster.description}
                      </p>
                    </>
                  )}
                </div>
              </div>

              {/* Export Buttons */}
              <div className="mt-8 pt-6" style={{ borderTop: "1px solid var(--border)" }}>
                <h3 className="font-semibold mb-4">Export Options</h3>
                <div className="flex flex-wrap gap-3">
                  <button className="btn-primary" onClick={() => { generatePreview(); }}>
                    👁️ Generate Live Preview
                  </button>
                  <button className="btn-secondary" onClick={downloadHTML}>
                    📄 Download HTML
                  </button>
                  <button className="btn-secondary" onClick={downloadTXT}>
                    📝 Download TXT
                  </button>
                  <button className="btn-secondary" onClick={downloadMD}>
                    📋 Download Markdown
                  </button>
                  <button
                    className="btn-primary"
                    style={{ background: "#5856d6" }}
                    onClick={downloadBulk}
                    disabled={loading}
                  >
                    {loading ? "⏳ Creating..." : "📦 Download All (ZIP)"}
                  </button>
                </div>
                <div className="flex gap-3 mt-4">
                  <button className="btn-ghost" onClick={saveProject}>
                    💾 Save Project
                  </button>
                </div>
              </div>

              <div className="flex justify-between mt-6 pt-4" style={{ borderTop: "1px solid var(--border)" }}>
                <button className="btn-secondary" onClick={() => setStep(3)}>
                  ← Back to Poster
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Step 5: Preview */}
        {step === 5 && previewHTML && (
          <div className="animate-fadeIn">
            <div className="glass p-4 mb-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <button className="btn-secondary" onClick={() => setStep(4)}>
                  ← Back to Export
                </button>
                <span className="text-sm font-medium">Live Preview</span>
                <span className="badge badge-green">Ready</span>
              </div>
              <div className="flex flex-wrap gap-2">
                <button className="btn-secondary text-sm py-2" onClick={downloadHTML}>📄 HTML</button>
                <button className="btn-secondary text-sm py-2" onClick={downloadTXT}>📝 TXT</button>
                <button className="btn-secondary text-sm py-2" onClick={downloadMD}>📋 MD</button>
                <button
                  className="btn-primary text-sm py-2"
                  style={{ background: "#5856d6" }}
                  onClick={downloadBulk}
                  disabled={loading}
                >
                  📦 ZIP Bundle
                </button>
              </div>
            </div>
            <div className="glass overflow-hidden shadow-2xl">
              <div className="titlebar">
                <div className="dot-red titlebar-dot" />
                <div className="dot-yellow titlebar-dot" />
                <div className="dot-green titlebar-dot" />
                <div className="flex-1 text-center">
                  <span className="text-xs" style={{ color: "var(--text-tertiary)" }}>
                    {bookData?.title || "Preview"} — eBook Preview
                  </span>
                </div>
              </div>
              <iframe
                srcDoc={previewHTML}
                className="w-full border-0"
                style={{ height: "85vh" }}
                title="eBook Preview"
                sandbox="allow-same-origin"
              />
            </div>
          </div>
        )}
      </main>

      {/* Toast */}
      {toast && (
        <div
          className={`toast glass ${
            toast.type === "success"
              ? "border-l-4 border-green-500"
              : toast.type === "error"
              ? "border-l-4 border-red-500"
              : "border-l-4 border-blue-500"
          }`}
        >
          {toast.type === "success" ? "✅ " : toast.type === "error" ? "❌ " : "ℹ️ "}
          {toast.msg}
        </div>
      )}
    </div>
  );
}

/* ─── Poster Preview Card ─── */
function PosterPreviewCard({
  poster,
  title,
  author,
  selected,
  onClick,
}: {
  poster: PosterDesign;
  title: string;
  author: string;
  selected: boolean;
  onClick: () => void;
}) {
  return (
    <div className={`poster-card ${selected ? "selected" : ""}`} onClick={onClick}>
      <div
        className="absolute top-2 right-2 w-6 h-6 rounded-full flex items-center justify-center text-white text-xs z-10 transition-all"
        style={{
          background: "var(--accent)",
          opacity: selected ? 1 : 0,
          transform: selected ? "scale(1)" : "scale(0.5)",
        }}
      >
        ✓
      </div>
      <MiniPosterPreview poster={poster} title={title} author={author} />
      <div
        className="absolute bottom-0 left-0 right-0 p-3"
        style={{ background: "linear-gradient(transparent, rgba(0,0,0,0.8))" }}
      >
        <p className="text-white text-sm font-semibold">{poster.name}</p>
        <p className="text-white/70 text-xs">{poster.category}</p>
      </div>
    </div>
  );
}

/* ─── Mini Poster Preview ─── */
function MiniPosterPreview({
  poster,
  title,
  author,
}: {
  poster: PosterDesign;
  title: string;
  author: string;
}) {
  const svgString = generatePosterSVG(title, author, poster, 300, 450);

  return (
    <div
      className="w-full aspect-[2/3] rounded-lg overflow-hidden"
      dangerouslySetInnerHTML={{ __html: svgString }}
    />
  );
}
