import { jsPDF } from 'jspdf';
import type { AttachmentMeta, ChatMessage } from '../types/apex';

export interface ConversationPdfExportOptions {
  title: string;
  modeLabel?: string;
  modelLabel?: string;
  messages: ChatMessage[];
}

type MarkdownBlock =
  | { type: 'heading'; level: number; text: string }
  | { type: 'code'; language: string; code: string }
  | { type: 'image'; alt: string; url: string }
  | { type: 'bullet'; text: string }
  | { type: 'paragraph'; text: string };

function sanitizePdfText(input: string): string {
  // jsPDF built-in Helvetica/Courier supports Latin-1 cleanly; normalize smart quotes, dashes & emojis gracefully
  return input
    .replace(/\r\n/g, '\n')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/\u00A0/g, ' ')
    .replace(/\u2022/g, '*')
    .replace(/\u2192/g, '->')
    .replace(/\u2190/g, '<-')
    .replace(/\u2264/g, '<=')
    .replace(/\u2265/g, '>=')
    .replace(/\u00D7/g, 'x')
    .replace(/[^\x09\x0A\x20-\x7E\xA1-\xFF]/g, '');
}

function stripInlineMarkdown(line: string): string {
  return sanitizePdfText(
    line
      .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '$1 ($2)')
      .replace(/\*\*([^*]+)\*\*/g, '$1')
      .replace(/__([^_]+)__/g, '$1')
      .replace(/\*([^*]+)\*/g, '$1')
      .replace(/`([^`]+)`/g, '$1')
  );
}

function parseMarkdownToBlocks(markdown: string): MarkdownBlock[] {
  const blocks: MarkdownBlock[] = [];
  const raw = (markdown || '').replace(/\r\n/g, '\n');
  const fenceRegex = /```([a-zA-Z0-9_+#.-]*)\n?([\s\S]*?)```/g;

  let lastIdx = 0;
  let match: RegExpExecArray | null;

  const pushTextSegment = (segment: string) => {
    const lines = segment.split('\n');
    let paraBuffer: string[] = [];

    const flushPara = () => {
      if (paraBuffer.length > 0) {
        const joined = stripInlineMarkdown(paraBuffer.join(' ').trim());
        if (joined) {
          blocks.push({ type: 'paragraph', text: joined });
        }
        paraBuffer = [];
      }
    };

    for (const rawLine of lines) {
      const trimmed = rawLine.trim();
      if (!trimmed) {
        flushPara();
        continue;
      }

      // Markdown image: ![alt](url)
      const imgMatch = /^!\[([^\]]*)\]\(([^)]+)\)$/.exec(trimmed);
      if (imgMatch) {
        flushPara();
        blocks.push({
          type: 'image',
          alt: sanitizePdfText(imgMatch[1] || 'Embedded Visual'),
          url: sanitizePdfText(imgMatch[2] || ''),
        });
        continue;
      }

      // Heading: # / ## / ###
      const headingMatch = /^(#{1,4})\s+(.+)$/.exec(trimmed);
      if (headingMatch) {
        flushPara();
        blocks.push({
          type: 'heading',
          level: headingMatch[1].length,
          text: stripInlineMarkdown(headingMatch[2]),
        });
        continue;
      }

      // Bullet or numbered list item
      const bulletMatch = /^([-*+]|\d+\.)\s+(.+)$/.exec(trimmed);
      if (bulletMatch) {
        flushPara();
        const prefix = /^\d+\.$/.test(bulletMatch[1]) ? `${bulletMatch[1]} ` : '- ';
        blocks.push({
          type: 'bullet',
          text: `${prefix}${stripInlineMarkdown(bulletMatch[2])}`,
        });
        continue;
      }

      // Inline image mixed inside a line
      if (/!\[([^\]]*)\]\(([^)]+)\)/.test(trimmed)) {
        flushPara();
        const inlineImgRegex = /!\[([^\]]*)\]\(([^)]+)\)/g;
        let subLast = 0;
        let subMatch: RegExpExecArray | null;
        while ((subMatch = inlineImgRegex.exec(trimmed)) !== null) {
          const before = stripInlineMarkdown(trimmed.slice(subLast, subMatch.index).trim());
          if (before) blocks.push({ type: 'paragraph', text: before });
          blocks.push({
            type: 'image',
            alt: sanitizePdfText(subMatch[1] || 'Embedded Visual'),
            url: sanitizePdfText(subMatch[2] || ''),
          });
          subLast = subMatch.index + subMatch[0].length;
        }
        const after = stripInlineMarkdown(trimmed.slice(subLast).trim());
        if (after) blocks.push({ type: 'paragraph', text: after });
        continue;
      }

      paraBuffer.push(trimmed);
    }

    flushPara();
  };

  while ((match = fenceRegex.exec(raw)) !== null) {
    if (match.index > lastIdx) {
      pushTextSegment(raw.slice(lastIdx, match.index));
    }
    const language = sanitizePdfText((match[1] || 'code').trim().toUpperCase()) || 'CODE';
    const code = sanitizePdfText(match[2].replace(/\n$/, ''));
    blocks.push({ type: 'code', language, code });
    lastIdx = match.index + match[0].length;
  }

  if (lastIdx < raw.length) {
    pushTextSegment(raw.slice(lastIdx));
  }

  return blocks;
}

function formatByteSize(bytes?: number): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatTimestamp(ts?: number): string {
  if (!ts) return '';
  try {
    return new Date(ts).toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

function buildSafeFilename(title: string): string {
  const slug = (title || 'apexnova-conversation')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 56);
  const stamp = new Date().toISOString().slice(0, 10);
  return `${slug || 'apexnova-conversation'}-${stamp}.pdf`;
}

/**
 * Exports an entire ApexNova AI conversation thread into a structured, archival-grade PDF
 * with formatted monospace code blocks, visual image/attachment placeholders, and citations.
 */
export function exportConversationToPdf(options: ConversationPdfExportOptions): {
  filename: string;
  pageCount: number;
  messageCount: number;
} {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'pt',
    format: 'a4',
    compress: true,
  });

  const pageWidth = doc.internal.pageSize.getWidth(); // 595.28 pt
  const pageHeight = doc.internal.pageSize.getHeight(); // 841.89 pt
  const marginX = 42;
  const contentWidth = pageWidth - marginX * 2;
  const topMargin = 48;
  const bottomLimit = pageHeight - 52;

  let y = topMargin;

  const ensureSpace = (neededHeight: number) => {
    if (y + neededHeight > bottomLimit) {
      doc.addPage();
      y = topMargin;
    }
  };

  // ── 1. Branded Header Banner ──
  const headerH = 92;
  doc.setFillColor(11, 18, 36); // #0B1224
  doc.roundedRect(marginX, y, contentWidth, headerH, 10, 10, 'F');
  doc.setFillColor(46, 123, 255); // #2E7BFF accent bar
  doc.roundedRect(marginX, y, 5, headerH, 2, 2, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(126, 176, 255);
  doc.text('ApexNova AI  |  CONVERSATION ARCHIVE', marginX + 18, y + 22);

  const cleanTitle = sanitizePdfText(options.title || 'ApexNova AI Conversation');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.setTextColor(255, 255, 255);
  const titleLines = doc.splitTextToSize(cleanTitle, contentWidth - 36).slice(0, 2);
  doc.text(titleLines, marginX + 18, y + 42);

  const exportDate = new Date().toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
  const metaParts = [
    `Exported: ${sanitizePdfText(exportDate)}`,
    `${options.messages.length} message${options.messages.length === 1 ? '' : 's'}`,
    options.modeLabel ? `Mode: ${sanitizePdfText(options.modeLabel)}` : null,
    options.modelLabel ? `Engine: ${sanitizePdfText(options.modelLabel)}` : null,
  ].filter(Boolean);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(180, 198, 228);
  doc.text(metaParts.join('   |   '), marginX + 18, y + headerH - 14);

  y += headerH + 20;

  // Helper: Draw structured Image / Attachment Placeholder box
  const drawImagePlaceholder = (caption: string, subtitle: string, urlNote?: string) => {
    const boxH = urlNote ? 68 : 56;
    ensureSpace(boxH + 10);

    // Light card fill + subtle dashed-style border
    doc.setFillColor(246, 249, 253);
    doc.setDrawColor(148, 163, 184);
    doc.setLineWidth(0.9);
    doc.roundedRect(marginX + 6, y, contentWidth - 12, boxH, 7, 7, 'FD');

    // Mini graphic frame icon (left side)
    const iconX = marginX + 18;
    const iconY = y + 12;
    const iconW = 36;
    const iconH = 30;
    doc.setFillColor(226, 236, 252);
    doc.setDrawColor(46, 123, 255);
    doc.setLineWidth(0.8);
    doc.roundedRect(iconX, iconY, iconW, iconH, 4, 4, 'FD');
    // Sun circle + mountain triangles
    doc.setFillColor(46, 123, 255);
    doc.circle(iconX + 10, iconY + 9, 3, 'F');
    doc.triangle(iconX + 5, iconY + 26, iconX + 15, iconY + 14, iconX + 25, iconY + 26, 'F');
    doc.setFillColor(99, 155, 255);
    doc.triangle(iconX + 16, iconY + 26, iconX + 24, iconY + 17, iconX + 32, iconY + 26, 'F');

    const textX = iconX + iconW + 12;
    const textMaxW = contentWidth - 12 - (iconW + 38);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(29, 100, 232);
    doc.text('IMAGE PLACEHOLDER', textX, y + 19);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(15, 23, 42);
    const capLines = doc.splitTextToSize(sanitizePdfText(caption || 'Attached Image'), textMaxW).slice(0, 1);
    doc.text(capLines, textX, y + 33);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    const subLines = doc.splitTextToSize(sanitizePdfText(subtitle), textMaxW).slice(0, 1);
    doc.text(subLines, textX, y + 46);

    if (urlNote) {
      doc.setFont('courier', 'normal');
      doc.setFontSize(7.2);
      doc.setTextColor(120, 136, 158);
      const uLine = doc.splitTextToSize(sanitizePdfText(urlNote), textMaxW).slice(0, 1);
      doc.text(uLine, textX, y + 58);
    }

    y += boxH + 10;
  };

  // Helper: Draw Formatted Monospace Code Block with multi-page continuation
  const drawCodeBlock = (language: string, code: string) => {
    const codePaddingX = 12;
    const codeLineHeight = 11.5;
    const codeMaxW = contentWidth - 12 - codePaddingX * 2;
    doc.setFont('courier', 'normal');
    doc.setFontSize(8.3);

    const rawLines = code.split('\n');
    const wrappedLines: string[] = [];
    for (const rawLine of rawLines) {
      if (rawLine.length === 0) {
        wrappedLines.push('');
      } else {
        const split = doc.splitTextToSize(rawLine.replace(/\t/g, '  '), codeMaxW);
        wrappedLines.push(...split);
      }
    }
    if (wrappedLines.length === 0) wrappedLines.push(' ');

    let lineIdx = 0;
    let isContinuation = false;

    while (lineIdx < wrappedLines.length) {
      const headerBarH = 20;
      const minBlockH = headerBarH + codeLineHeight * 2 + 16;
      ensureSpace(minBlockH);

      const availableForLines = Math.max(
        codeLineHeight,
        bottomLimit - y - headerBarH - 18
      );
      const maxLinesThisPage = Math.max(1, Math.floor(availableForLines / codeLineHeight));
      const slice = wrappedLines.slice(lineIdx, lineIdx + maxLinesThisPage);
      const bodyH = slice.length * codeLineHeight + 14;

      // Dark header strip
      doc.setFillColor(17, 27, 51); // #111B33
      doc.roundedRect(marginX + 6, y, contentWidth - 12, headerBarH, 5, 5, 'F');
      doc.setFillColor(17, 27, 51);
      doc.rect(marginX + 6, y + headerBarH - 5, contentWidth - 12, 5, 'F');

      doc.setFont('courier', 'bold');
      doc.setFontSize(7.8);
      doc.setTextColor(147, 197, 253);
      const badgeLabel = isContinuation ? `${language} (continued)` : language;
      doc.text(badgeLabel, marginX + 16, y + 13);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.4);
      doc.setTextColor(148, 163, 184);
      const countText = `${rawLines.length} line${rawLines.length === 1 ? '' : 's'}`;
      doc.text(countText, marginX + contentWidth - 16 - doc.getTextWidth(countText), y + 13);

      y += headerBarH;

      // Light tinted code body
      doc.setFillColor(244, 247, 252);
      doc.setDrawColor(203, 213, 225);
      doc.setLineWidth(0.7);
      doc.rect(marginX + 6, y, contentWidth - 12, bodyH, 'FD');

      doc.setFont('courier', 'normal');
      doc.setFontSize(8.3);
      doc.setTextColor(15, 23, 42);

      let cy = y + 12;
      for (const ln of slice) {
        doc.text(ln, marginX + 6 + codePaddingX, cy);
        cy += codeLineHeight;
      }

      y += bodyH + 10;
      lineIdx += slice.length;
      isContinuation = true;
    }
  };

  // Helper: Render attachment placeholder (structured image frame or file badge)
  const drawAttachmentBadge = (att: AttachmentMeta) => {
    const sizeText = formatByteSize(att.size);
    const meta = [att.mimeType || att.kind.toUpperCase(), sizeText].filter(Boolean).join(' · ');
    if (att.kind === 'image') {
      drawImagePlaceholder(
        att.name || 'Uploaded Image Attachment',
        `Attached Visual · ${meta || 'Image'}`,
        att.summary || 'Embedded user image (represented as structured placeholder in PDF archive)'
      );
      return;
    }

    ensureSpace(34);
    doc.setFillColor(241, 245, 249);
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.7);
    doc.roundedRect(marginX + 6, y, contentWidth - 12, 26, 5, 5, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(51, 65, 85);
    doc.text(`[FILE ATTACHMENT] ${sanitizePdfText(att.name)}`, marginX + 16, y + 16);
    if (meta) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(100, 116, 139);
      const mText = sanitizePdfText(meta);
      doc.text(mText, marginX + contentWidth - 16 - doc.getTextWidth(mText), y + 16);
    }
    y += 34;
  };

  // ── 2. Render Every Message in Chronological Order ──
  const validMessages = options.messages.filter(
    (m) => (m.content && m.content.trim().length > 0) || (m.attachments && m.attachments.length > 0)
  );

  validMessages.forEach((msg, index) => {
    const isUser = msg.role === 'user';
    ensureSpace(56);

    // Role pill header bar
    const roleBarH = 24;
    if (isUser) {
      doc.setFillColor(238, 242, 248);
      doc.setDrawColor(203, 213, 225);
    } else {
      doc.setFillColor(235, 243, 255);
      doc.setDrawColor(147, 197, 253);
    }
    doc.setLineWidth(0.7);
    doc.roundedRect(marginX, y, contentWidth, roleBarH, 6, 6, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    if (isUser) {
      doc.setTextColor(30, 41, 59);
    } else {
      doc.setTextColor(29, 100, 232);
    }
    const roleTitle = isUser ? `YOU  (#${index + 1})` : `ApexNova AI  (#${index + 1})`;
    doc.text(roleTitle, marginX + 12, y + 15.5);

    const rightMeta = [
      !isUser && msg.model ? sanitizePdfText(msg.model) : null,
      formatTimestamp(msg.createdAt),
    ]
      .filter(Boolean)
      .join('  |  ');
    if (rightMeta) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.8);
      doc.setTextColor(100, 116, 139);
      doc.text(rightMeta, marginX + contentWidth - 12 - doc.getTextWidth(rightMeta), y + 15.5);
    }

    y += roleBarH + 10;

    // Attachments (Image Placeholders & File Badges)
    if (msg.attachments && msg.attachments.length > 0) {
      for (const att of msg.attachments) {
        drawAttachmentBadge(att);
      }
    }

    // Markdown body
    const blocks = parseMarkdownToBlocks(msg.content || '');
    for (const block of blocks) {
      if (block.type === 'code') {
        drawCodeBlock(block.language, block.code);
      } else if (block.type === 'image') {
        drawImagePlaceholder(
          block.alt || 'Generated Visual',
          'Markdown Visual Reference (structured placeholder)',
          block.url.startsWith('data:')
            ? 'Inline base64 visual data'
            : block.url.slice(0, 110)
        );
      } else if (block.type === 'heading') {
        const fontSize = block.level === 1 ? 12.5 : block.level === 2 ? 11.2 : 10.2;
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(fontSize);
        doc.setTextColor(15, 23, 42);
        const hLines = doc.splitTextToSize(block.text, contentWidth - 12);
        const blockH = hLines.length * (fontSize + 3.5);
        ensureSpace(blockH + 6);
        for (const hl of hLines) {
          doc.text(hl, marginX + 6, y + fontSize);
          y += fontSize + 3.5;
        }
        y += 4;
      } else if (block.type === 'bullet') {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(9.5);
        doc.setTextColor(30, 41, 59);
        const bLines = doc.splitTextToSize(block.text, contentWidth - 22);
        const lineH = 13.5;
        for (const bl of bLines) {
          ensureSpace(lineH + 2);
          doc.text(bl, marginX + 14, y + 10);
          y += lineH;
        }
        y += 2;
      } else {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(9.5);
        doc.setTextColor(30, 41, 59);
        const pLines = doc.splitTextToSize(block.text, contentWidth - 12);
        const lineH = 13.8;
        for (const pl of pLines) {
          ensureSpace(lineH + 2);
          doc.text(pl, marginX + 6, y + 10);
          y += lineH;
        }
        y += 6;
      }
    }

    // Web image cards (if attached to assistant response)
    if (msg.webImages && msg.webImages.length > 0) {
      for (const img of msg.webImages.slice(0, 4)) {
        drawImagePlaceholder(
          img.title || 'Reference Web Image',
          `Verified Visual Reference · ${img.source || 'Web'}`,
          img.imageUrl
        );
      }
    }

    // Verified Web Sources strip if present
    if (msg.sources && msg.sources.length > 0) {
      const citationSlice = msg.sources.slice(0, 6);
      const boxH = 22 + citationSlice.length * 12;
      ensureSpace(boxH + 8);
      doc.setFillColor(248, 250, 252);
      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(0.6);
      doc.roundedRect(marginX + 6, y, contentWidth - 12, boxH, 5, 5, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.8);
      doc.setTextColor(71, 85, 105);
      doc.text('VERIFIED SOURCES', marginX + 14, y + 13);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.6);
      doc.setTextColor(29, 100, 232);
      let sy = y + 24;
      for (const c of citationSlice) {
        const line = sanitizePdfText(`- ${c.title || c.uri} (${c.uri})`).slice(0, 108);
        doc.text(line, marginX + 14, sy);
        sy += 12;
      }
      y += boxH + 10;
    }

    // Divider spacing between messages
    y += 8;
  });

  // ── 3. Running Footers with Page Numbers ──
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.6);
    doc.line(marginX, pageHeight - 36, pageWidth - marginX, pageHeight - 36);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(120, 136, 158);
    doc.text('ApexNova AI  |  Structured Conversation Archive', marginX, pageHeight - 22);

    const pageStr = `Page ${p} of ${totalPages}`;
    doc.text(pageStr, pageWidth - marginX - doc.getTextWidth(pageStr), pageHeight - 22);
  }

  const filename = buildSafeFilename(options.title);
  doc.save(filename);

  return {
    filename,
    pageCount: totalPages,
    messageCount: validMessages.length,
  };
}
