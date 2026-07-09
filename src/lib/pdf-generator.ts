import type { BookData } from "./structurer";
import type { SubTheme } from "./themes";
import type { PosterDesign } from "./posters";

function getFontFamily(fontFamily: PosterDesign["style"]["fontFamily"]): string {
  switch (fontFamily) {
    case "serif":
      return "'Playfair Display', Georgia, serif";
    case "sans":
      return "'Inter', 'Helvetica Neue', sans-serif";
    case "display":
      return "'Oswald', 'Impact', sans-serif";
    case "mono":
      return "'JetBrains Mono', 'Fira Code', monospace";
    default:
      return "Georgia, serif";
  }
}

export function generatePosterSVG(
  title: string,
  author: string,
  poster: PosterDesign,
  width: number,
  height: number
): string {
  const s = poster.style;
  const titleFontSize = Math.min(width * (s.titleSize / 600), s.titleSize);
  const authorFontSize = Math.min(width * (s.authorSize / 600), s.authorSize);
  const fontFamily = getFontFamily(s.fontFamily);

  // Word wrap title
  const maxCharsPerLine = Math.floor(width / (titleFontSize * 0.52));
  const words = title.split(" ");
  const titleLines: string[] = [];
  let currentLine = "";
  for (const word of words) {
    const testLine = currentLine ? `${currentLine} ${word}` : word;
    if (testLine.length > maxCharsPerLine && currentLine) {
      titleLines.push(currentLine);
      currentLine = word;
    } else {
      currentLine = testLine;
    }
  }
  if (currentLine) titleLines.push(currentLine);

  // Layout calculations
  let titleY: number;
  let authorY: number;
  let ornamentY: number;
  const lineHeight = titleFontSize * 1.2;
  const totalTitleHeight = titleLines.length * lineHeight;

  switch (s.layout) {
    case "top":
      titleY = height * 0.2;
      authorY = titleY + totalTitleHeight + 60;
      ornamentY = authorY + 50;
      break;
    case "bottom":
      titleY = height * 0.55;
      authorY = titleY + totalTitleHeight + 50;
      ornamentY = titleY - 40;
      break;
    case "split":
      titleY = height * 0.3;
      authorY = height * 0.75;
      ornamentY = height * 0.52;
      break;
    case "asymmetric":
      titleY = height * 0.25;
      authorY = height * 0.7;
      ornamentY = height * 0.48;
      break;
    default: // centered
      titleY = (height - totalTitleHeight) / 2 - 30;
      authorY = titleY + totalTitleHeight + 60;
      ornamentY = authorY + 50;
  }

  // Build gradient
  const gradient = s.bgType === "solid"
    ? `<rect width="${width}" height="${height}" fill="${s.bgPrimary}"/>`
    : `<defs>
        <linearGradient id="bg" x1="0%" y1="0%" x2="${s.bgAngle === 135 ? '100%' : '0%'}" y2="100%">
          <stop offset="0%" stop-color="${s.bgPrimary}" />
          <stop offset="100%" stop-color="${s.bgSecondary}" />
        </linearGradient>
      </defs>
      <rect width="${width}" height="${height}" fill="url(#bg)"/>`;

  // Build overlay
  const overlay = s.overlay && s.overlay !== "none"
    ? `<rect width="${width}" height="${height}" fill="url(#overlay)" opacity="1"/>`
    : "";

  // Build title lines
  const titleTexts = titleLines
    .map(
      (line, i) =>
        `<text x="${width / 2}" y="${titleY + i * lineHeight}" text-anchor="middle" fill="${s.titleColor}" font-size="${titleFontSize}" font-weight="700" font-family="${fontFamily}" style="filter: drop-shadow(${s.titleShadow === "none" ? "0 0 0 transparent" : s.titleShadow});">${escapeXml(line)}</text>`
    )
    .join("\n");

  // Build border
  const borderEl = s.border && s.border !== "none"
    ? `<rect x="24" y="24" width="${width - 48}" height="${height - 48}" fill="none" stroke="${s.accentColor}" stroke-opacity="0.25" stroke-width="1" rx="4"/>`
    : "";

  // Build ornament
  const ornamentEl = s.ornament
    ? `<text x="${width / 2}" y="${ornamentY}" text-anchor="middle" fill="${s.ornamentColor}" font-size="28" opacity="0.7">${escapeXml(s.ornament)}</text>`
    : "";

  // Build accent line
  const accentLineEl = s.accentLine
    ? `<line x1="${width * 0.3}" y1="${authorY - 25}" x2="${width * 0.7}" y2="${authorY - 25}" stroke="${s.accentColor}" stroke-width="1" opacity="0.5"/>`
    : "";

  // Grain overlay
  const grainEl = s.grain
    ? `<rect width="${width}" height="${height}" fill="url(#grain)" opacity="0.03"/>`
    : "";

  // Vignette
  const vignetteEl = s.vignette
    ? `<rect width="${width}" height="${height}" fill="url(#vignette)"/>`
    : "";

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <defs>
    <linearGradient id="bg" x1="0%" y1="0%" x2="${s.bgAngle === 135 ? '100%' : '0%'}" y2="100%">
      <stop offset="0%" stop-color="${s.bgPrimary}" />
      <stop offset="100%" stop-color="${s.bgSecondary}" />
    </linearGradient>
    <radialGradient id="vignette" cx="50%" cy="50%" r="70%">
      <stop offset="0%" stop-color="transparent"/>
      <stop offset="100%" stop-color="rgba(0,0,0,0.4)"/>
    </radialGradient>
    <pattern id="grain" width="100" height="100" patternUnits="userSpaceOnUse">
      <rect width="100" height="100" fill="white"/>
      ${Array.from({ length: 200 }, () => {
        const x = Math.random() * 100;
        const y = Math.random() * 100;
        const o = Math.random() * 0.5;
        return `<circle cx="${x}" cy="${y}" r="0.5" fill="rgba(0,0,0,${o})"/>`;
      }).join("")}
    </pattern>
  </defs>
  
  <!-- Background -->
  <rect width="${width}" height="${height}" fill="url(#bg)"/>
  
  <!-- Effects -->
  ${vignetteEl}
  ${grainEl}
  
  <!-- Border -->
  ${borderEl}
  
  <!-- Ornament -->
  ${ornamentEl}
  
  <!-- Title -->
  ${titleTexts}
  
  <!-- Accent Line -->
  ${accentLineEl}
  
  <!-- Author -->
  <text x="${width / 2}" y="${authorY}" text-anchor="middle" fill="${s.authorColor}" font-size="${authorFontSize}" font-weight="400" font-family="${fontFamily}">by ${escapeXml(author)}</text>
  
  <!-- Footer -->
  <text x="${width / 2}" y="${height - 35}" text-anchor="middle" fill="${s.metaColor}" font-size="11" opacity="0.6" font-family="Inter, Helvetica, sans-serif" letter-spacing="2">EBOOK FACTORY PRO</text>
</svg>`;
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export function getBookHTML(
  bookData: BookData,
  subTheme: SubTheme,
  posterSvg: string
): string {
  const c = subTheme.colors;
  const t = subTheme.typography;
  const posterBase64 =
    typeof window !== "undefined"
      ? btoa(unescape(encodeURIComponent(posterSvg)))
      : Buffer.from(posterSvg).toString("base64");

  let chaptersHtml = "";
  for (let i = 0; i < bookData.chapters.length; i++) {
    const chapter = bookData.chapters[i];
    let contentHtml = "";

    for (const block of chapter.content) {
      switch (block.type) {
        case "paragraph":
          contentHtml += `<p style="margin-bottom:${subTheme.spacing.paragraphGap};text-align:justify;line-height:${t.lineHeight};font-size:${t.bodySize};">${block.content}</p>\n`;
          break;
        case "blockquote":
          contentHtml += `<blockquote style="margin:28px 0;padding:20px 28px;border-left:3px solid ${c.accent};background:${c.surface};font-style:italic;font-size:12pt;line-height:1.7;border-radius:0 8px 8px 0;">${block.content}</blockquote>\n`;
          break;
        case "code":
          contentHtml += `<pre style="background:#1a1a2e;color:#e0e0e0;padding:18px 22px;border-radius:10px;font-family:${t.monoFont};font-size:9.5pt;line-height:1.5;overflow-x:auto;margin:22px 0;"><code>${block.content}</code></pre>\n`;
          break;
        case "list_item":
          contentHtml += `<li style="margin:8px 0 8px 28px;line-height:1.7;">${block.content}</li>\n`;
          break;
        case "heading":
          contentHtml += `<h3 style="font-family:${t.headingFont};font-size:16pt;font-weight:600;margin:28px 0 14px;color:${c.primary};">${block.content}</h3>\n`;
          break;
      }
    }

    const dropCapStyle = subTheme.effects.dropCap && contentHtml.includes('<p ')
      ? `<style>.chapter-${i} p:first-of-type::first-letter { font-family:${t.headingFont}; font-size:3.5em; float:left; line-height:0.8; padding-right:10px; padding-top:6px; color:${c.accent}; }</style>`
      : "";

    const ornament = subTheme.effects.ornaments ? `<div style="font-size:22pt;color:${c.accent};margin-top:18px;opacity:0.6;">✦</div>` : "";

    chaptersHtml += `
    ${dropCapStyle}
    <div class="chapter-${i}" style="page-break-before:always;padding:48px 0;">
      <div style="text-align:center;margin-bottom:52px;padding-bottom:28px;border-bottom:1px solid ${c.border};">
        <span style="display:block;font-size:10pt;text-transform:uppercase;letter-spacing:0.25em;color:${c.accent};margin-bottom:14px;">Chapter ${i + 1}</span>
        <h2 style="font-family:${t.headingFont};font-size:30pt;font-weight:${t.headingWeight};color:${c.primary};line-height:1.2;margin:0;">${chapter.title}</h2>
        ${ornament}
      </div>
      <div style="max-width:68ch;margin:0 auto;">
        ${contentHtml}
      </div>
    </div>`;
  }

  let tocHtml = "";
  for (let i = 0; i < bookData.chapters.length; i++) {
    tocHtml += `<div style="display:flex;align-items:baseline;margin-bottom:14px;font-size:13pt;">
      <span style="color:${c.accent};margin-right:18px;min-width:32px;font-weight:600;font-family:${t.headingFont};">${String(i + 1).padStart(2, "0")}</span>
      <span style="font-family:${t.bodyFont};">${bookData.chapters[i].title}</span>
    </div>`;
  }

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<title>${bookData.title}</title>
<style>
@page { size: A4; margin: 2.5cm 2cm; }
body { font-family: ${t.bodyFont}; background: ${c.background}; color: ${c.text}; line-height: ${t.lineHeight}; font-size: ${t.bodySize}; margin: 0; padding: 0; -webkit-font-smoothing: antialiased; }
::selection { background: ${c.accent}20; }
</style>
</head>
<body>
<!-- Cover -->
<div style="page-break-after:always;display:flex;flex-direction:column;align-items:center;justify-content:center;min-height:100vh;text-align:center;padding:48px;background:linear-gradient(180deg, ${c.surface} 0%, ${c.background} 100%);">
  <img src="data:image/svg+xml;base64,${posterBase64}" style="width:380px;height:570px;object-fit:contain;margin-bottom:36px;border-radius:6px;box-shadow:0 20px 60px rgba(0,0,0,0.15);" alt="Cover"/>
  <h1 style="font-family:${t.headingFont};font-size:32pt;color:${c.primary};margin:18px 0 8px;font-weight:${t.headingWeight};">${bookData.title}</h1>
  <p style="font-size:15pt;color:${c.accent};">by ${bookData.author}</p>
  <p style="font-size:10pt;color:${c.textMuted};margin-top:28px;">${bookData.metadata.estimatedPages} pages · ${bookData.metadata.wordCount.toLocaleString()} words</p>
</div>

<!-- Title Page -->
<div style="page-break-after:always;display:flex;flex-direction:column;align-items:center;justify-content:center;min-height:82vh;text-align:center;padding:64px;">
  <h1 style="font-family:${t.headingFont};font-size:38pt;color:${c.primary};margin-bottom:18px;font-weight:${t.headingWeight};">${bookData.title}</h1>
  <p style="font-size:15pt;color:${c.textMuted};margin-bottom:48px;">by ${bookData.author}</p>
  <div style="width:64px;height:2px;background:${c.accent};margin:28px auto;"></div>
  <p style="font-size:10pt;color:${c.textMuted};">Generated with eBook Factory Pro<br/>${bookData.metadata.generatedAt}</p>
</div>

<!-- TOC -->
<div style="page-break-after:always;padding:64px 48px;">
  <h2 style="font-family:${t.headingFont};font-size:26pt;color:${c.primary};text-align:center;margin-bottom:48px;font-weight:${t.headingWeight};">Contents</h2>
  <div style="max-width:520px;margin:0 auto;">
    ${tocHtml}
  </div>
</div>

${chaptersHtml}

<!-- Back Matter -->
<div style="page-break-before:always;display:flex;flex-direction:column;align-items:center;justify-content:center;min-height:55vh;">
  <div style="font-size:26pt;color:${c.accent};margin-bottom:22px;">✦</div>
  <p style="font-size:17pt;color:${c.textMuted};font-family:${t.headingFont};">~ The End ~</p>
  <p style="font-size:9pt;color:${c.textMuted};margin-top:44px;">Generated by eBook Factory Pro · ${bookData.metadata.generatedAt}</p>
</div>
</body>
</html>`;
}
