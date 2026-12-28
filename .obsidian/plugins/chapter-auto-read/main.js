const { Plugin, Notice } = require("obsidian");

const ACTION_TEXTS = new Set(["下一章", "标记完本并返回读书笔记"]);
const LINK_SELECTOR =
  "a.internal-link, .cm-hmd-internal-link, a.cm-underline, .cm-link";
const TAP_MOVE_LIMIT_PX = 16;
const TAP_MAX_AGE_MS = 1500;

function getTodayStr() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function getDiaryLink(dateStr) {
  return `[[日记/${dateStr}|${dateStr}]]`;
}

function isActionText(raw) {
  const text = (raw || "").trim();
  if (!text) return false;
  if (ACTION_TEXTS.has(text)) return true;
  // 兼容手机端/实时预览展开后的 [[路径|下一章]] 或 路径|下一章
  const cleaned = text.replace(/^\[\[/, "").replace(/\]\]$/, "").trim();
  const pipeIdx = cleaned.lastIndexOf("|");
  if (pipeIdx !== -1) {
    const alias = cleaned.slice(pipeIdx + 1).trim();
    if (ACTION_TEXTS.has(alias)) return true;
  }
  return false;
}

function getActionLinkElement(rawTarget) {
  const el =
    rawTarget instanceof Element
      ? rawTarget
      : rawTarget && rawTarget.parentElement;
  if (!el || typeof el.closest !== "function") return null;
  const linkEl = el.closest(LINK_SELECTOR);
  if (!linkEl) return null;
  if (!isActionText(linkEl.textContent)) return null;
  return linkEl;
}

function getEventPoint(evt) {
  if (evt.changedTouches && evt.changedTouches.length > 0) {
    const t = evt.changedTouches[0];
    return { x: t.clientX, y: t.clientY };
  }
  if (evt.touches && evt.touches.length > 0) {
    const t = evt.touches[0];
    return { x: t.clientX, y: t.clientY };
  }
  if (typeof evt.clientX === "number" && typeof evt.clientY === "number") {
    return { x: evt.clientX, y: evt.clientY };
  }
  return null;
}

module.exports = class ChapterAutoReadPlugin extends Plugin {
  onload() {
    this._timers = new Map();
    this._isSyncing = false;
    this._pendingTap = null;
    this._markingPaths = new Set();
    this._lastReadState = new Map();

    // 手动重算命令（替代启动全库重写）
    this.addCommand({
      id: "sync-all-books",
      name: "重新计算所有书籍阅读进度",
      callback: async () => {
        const books = new Set();
        for (const file of this.app.vault.getMarkdownFiles()) {
          const fm = this.app.metadataCache.getFileCache(file)?.frontmatter;
          if (
            fm &&
            fm["书名"] &&
            typeof fm["序号"] === "number" &&
            Object.prototype.hasOwnProperty.call(fm, "已读")
          ) {
            books.add(fm["书名"]);
          }
        }
        let count = 0;
        for (const bookTitle of books) {
          await this.syncBook(bookTitle);
          count++;
        }
        new Notice(`已重新计算 ${count} 本书的阅读进度`, 2500);
      },
    });

    // 1) 在按下阶段提前锁定当前文件（防止手机端跳章后 getActiveFile() 变成下一章）
    const onPressStart = (evt) => {
      const linkEl = getActionLinkElement(evt.target);
      if (!linkEl) {
        this._pendingTap = null;
        return;
      }
      const activeFile = this.app.workspace.getActiveFile();
      if (!activeFile || activeFile.extension !== "md") {
        this._pendingTap = null;
        return;
      }
      const pt = getEventPoint(evt);
      this._pendingTap = {
        file: activeFile,
        x: pt ? pt.x : null,
        y: pt ? pt.y : null,
        time: Date.now(),
      };
    };

    const onPressEnd = (evt) => {
      const pending = this._pendingTap;
      if (pending && Date.now() - pending.time <= TAP_MAX_AGE_MS) {
        const pt = getEventPoint(evt);
        const moved =
          pt &&
          pending.x !== null &&
          pending.y !== null &&
          Math.hypot(pt.x - pending.x, pt.y - pending.y) > TAP_MOVE_LIMIT_PX;
        if (!moved) {
          this._pendingTap = null;
          this.markFileRead(pending.file);
        } else {
          this._pendingTap = null;
        }
        return;
      }

      // 兜底：若没有经过 pressStart（如键盘回车/辅助点击），直接检查当前事件目标
      if (evt.type === "click") {
        const linkEl = getActionLinkElement(evt.target);
        if (!linkEl) return;
        const activeFile = this.app.workspace.getActiveFile();
        if (!activeFile || activeFile.extension !== "md") return;
        this.markFileRead(activeFile);
      }
    };

    const passiveCapture = { capture: true, passive: true };
    this.registerDomEvent(document, "pointerdown", onPressStart, passiveCapture);
    this.registerDomEvent(document, "touchstart", onPressStart, passiveCapture);
    this.registerDomEvent(document, "pointerup", onPressEnd, passiveCapture);
    this.registerDomEvent(document, "touchend", onPressEnd, passiveCapture);
    this.registerDomEvent(document, "click", onPressEnd, true);

    // 2) 监听章节属性变化（包括在 Bases 表格里手动勾选/取消勾选已读）
    this.registerEvent(
      this.app.metadataCache.on("changed", (file, _data, cache) => {
        if (this._isSyncing) return;
        const fm = cache && cache.frontmatter;
        if (!fm) return;
        if (
          Object.prototype.hasOwnProperty.call(fm, "已读") &&
          fm["书名"] &&
          typeof fm["序号"] === "number"
        ) {
          const curRead = fm["已读"] === true;
          // 防护 2：同步刚落盘的新文件仅记录初始快照，不误触发打卡或重写
          if (!this._lastReadState.has(file.path)) {
            this._lastReadState.set(file.path, curRead);
            return;
          }
          const prevRead = this._lastReadState.get(file.path);
          if (prevRead === curRead) return;
          this._lastReadState.set(file.path, curRead);

          // 手动勾选已读且尚未记录日期时，自动补上「已读日期 / 已读日记」并关联到日记
          if (
            curRead === true &&
            !fm["已读日期"] &&
            !this._markingPaths.has(file.path)
          ) {
            this.stampChapterReadDate(file, fm);
          } else if (
            curRead === false &&
            (fm["已读日期"] || fm["已读日记"]) &&
            !this._markingPaths.has(file.path)
          ) {
            this.clearChapterReadDate(file);
          }
          this.scheduleSync(fm["书名"]);
        }
      })
    );

    // 3) 防护 1：启动完成后仅初始化内存快照，不再全库重写卡片与导航页
    this.app.workspace.onLayoutReady(() => {
      for (const file of this.app.vault.getMarkdownFiles()) {
        const fm = this.app.metadataCache.getFileCache(file)?.frontmatter;
        if (
          fm &&
          fm["书名"] &&
          typeof fm["序号"] === "number" &&
          Object.prototype.hasOwnProperty.call(fm, "已读")
        ) {
          this._lastReadState.set(file.path, fm["已读"] === true);
        }
      }
    });
  }

  stampChapterReadDate(file, fm) {
    this._markingPaths.add(file.path);
    const today = getTodayStr();
    const bookTitle = fm["书名"];
    const seq = fm["序号"];
    const chapterTitle = fm["标题"] || file.basename;

    this.app.fileManager
      .processFrontMatter(file, (frontmatter) => {
        if (frontmatter["已读"] !== true) return;
        if (!frontmatter["已读日期"]) {
          frontmatter["已读日期"] = today;
        }
        const readDate = String(frontmatter["已读日期"]).trim();
        if (readDate && !frontmatter["已读日记"]) {
          frontmatter["已读日记"] = getDiaryLink(readDate);
        }
      })
      .then(() => {
        return this.appendToDiary(bookTitle, file, seq, chapterTitle, today);
      })
      .catch((err) => {
        console.error("[chapter-auto-read] 记录已读日期失败:", err);
      })
      .finally(() => {
        setTimeout(() => {
          this._markingPaths.delete(file.path);
        }, 500);
      });
  }

  clearChapterReadDate(file) {
    this._markingPaths.add(file.path);
    this.app.fileManager
      .processFrontMatter(file, (frontmatter) => {
        if (frontmatter["已读"] === true) return;
        delete frontmatter["已读日期"];
        delete frontmatter["已读日记"];
      })
      .catch((err) => {
        console.error("[chapter-auto-read] 清除已读日期失败:", err);
      })
      .finally(() => {
        setTimeout(() => {
          this._markingPaths.delete(file.path);
        }, 500);
      });
  }

  markFileRead(fileToMark) {
    if (!fileToMark || fileToMark.extension !== "md") return;
    if (this._markingPaths.has(fileToMark.path)) return;

    const cache = this.app.metadataCache.getFileCache(fileToMark);
    const fm = cache && cache.frontmatter;
    if (!fm || !Object.prototype.hasOwnProperty.call(fm, "已读")) return;

    const bookTitle = fm["书名"];
    const seq = typeof fm["序号"] === "number" ? fm["序号"] : 0;
    const chapterTitle = fm["标题"] || fileToMark.basename;
    const today = getTodayStr();

    if (fm["已读"] === true && fm["已读日期"] && fm["已读日记"]) {
      if (bookTitle) this.scheduleSync(bookTitle);
      return;
    }

    this._markingPaths.add(fileToMark.path);
    this._lastReadState.set(fileToMark.path, true);
    let didMark = false;
    let recordedDate = today;

    this.app.fileManager
      .processFrontMatter(fileToMark, (frontmatter) => {
        if (frontmatter["已读"] !== true) {
          frontmatter["已读"] = true;
          didMark = true;
        }
        if (!frontmatter["已读日期"]) {
          frontmatter["已读日期"] = today;
          didMark = true;
        }
        recordedDate = String(frontmatter["已读日期"]).trim() || today;
        if (!frontmatter["已读日记"]) {
          frontmatter["已读日记"] = getDiaryLink(recordedDate);
        }
      })
      .then(async () => {
        if (didMark) {
          new Notice(
            `已标记已读：${fileToMark.basename}（${recordedDate}）`,
            2000
          );
          if (bookTitle) {
            await this.appendToDiary(
              bookTitle,
              fileToMark,
              seq,
              chapterTitle,
              recordedDate
            );
          }
        }
        if (bookTitle) this.scheduleSync(bookTitle);
      })
      .catch((err) => {
        console.error("[chapter-auto-read] 标记已读失败:", err);
      })
      .finally(() => {
        setTimeout(() => {
          this._markingPaths.delete(fileToMark.path);
        }, 500);
      });
  }

  onunload() {
    for (const timer of this._timers.values()) {
      clearTimeout(timer);
    }
    this._timers.clear();
  }

  scheduleSync(bookTitle) {
    if (!bookTitle) return;
    if (this._timers.has(bookTitle)) {
      clearTimeout(this._timers.get(bookTitle));
    }
    const timer = setTimeout(() => {
      this._timers.delete(bookTitle);
      this.syncBook(bookTitle).catch((err) => {
        console.error("[chapter-auto-read] 同步进度失败:", err);
      });
    }, 300);
    this._timers.set(bookTitle, timer);
  }

  async syncBook(bookTitle) {
    if (this._isSyncing) return;
    this._isSyncing = true;
    try {
      const chapters = [];
      for (const file of this.app.vault.getMarkdownFiles()) {
        const fm = this.app.metadataCache.getFileCache(file)?.frontmatter;
        if (
          fm &&
          fm["书名"] === bookTitle &&
          typeof fm["序号"] === "number" &&
          Object.prototype.hasOwnProperty.call(fm, "已读")
        ) {
          chapters.push({
            file,
            seq: fm["序号"],
            title: fm["标题"] || file.basename,
            read: fm["已读"] === true,
          });
        }
      }

      if (chapters.length === 0) return;
      chapters.sort((a, b) => a.seq - b.seq);

      const total = chapters.length;
      const readCount = chapters.filter((c) => c.read).length;
      const nextUnread = chapters.find((c) => !c.read) || null;
      const allDone = readCount === total;
      const today = getTodayStr();

      let continueText;
      if (allDone) {
        continueText = `🎉 已全部读完（${total}/${total}）`;
      } else {
        const linkPath = nextUnread.file.path.replace(/\.md$/i, "");
        const seqStr = String(nextUnread.seq).padStart(3, "0");
        continueText = `[[${linkPath}|第 ${seqStr} 篇 · ${nextUnread.title}]]（已读 ${readCount}/${total}）`;
      }

      // A. 更新读书笔记卡片（读书/<书名>（读书笔记）.md）
      const cardPath = `读书/${bookTitle}（读书笔记）.md`;
      const cardFile = this.app.vault.getAbstractFileByPath(cardPath);

      // 防护 3：禁止半拉子本地章节总数降级覆盖已有卡片或导航页
      if (cardFile && cardFile.extension === "md") {
        const existingFm =
          this.app.metadataCache.getFileCache(cardFile)?.frontmatter;
        const rawProgress = existingFm && existingFm["进度"];
        if (typeof rawProgress === "string") {
          const m = rawProgress.trim().match(/^\d+\s*\/\s*(\d+)$/);
          if (m) {
            const prevTotal = Number(m[1]);
            if (Number.isFinite(prevTotal) && total < prevTotal) {
              console.warn(
                `[chapter-auto-read] 跳过降级覆盖《${bookTitle}》：本地章节 ${total} < 原总章数 ${prevTotal}（可能尚未同步齐）`
              );
              return;
            }
          }
        }
      }

      if (cardFile && cardFile.extension === "md") {
        let switchedToDone = false;
        let finishedDate = today;

        await this.app.fileManager.processFrontMatter(cardFile, (fm) => {
          const nextProgress = `${readCount}/${total}`;
          if (fm["进度"] !== nextProgress) {
            fm["进度"] = nextProgress;
          }
          if (!fm["开始日期"] && readCount > 0) {
            fm["开始日期"] = today;
          }
          if (allDone) {
            if (fm["状态"] !== "已读") {
              fm["状态"] = "已读";
              switchedToDone = true;
            }
            if (!fm["完读日期"]) {
              fm["完读日期"] = today;
            }
            finishedDate = String(fm["完读日期"]).trim() || today;
          } else {
            if (
              readCount > 0 &&
              (fm["状态"] === "想读" || fm["状态"] === "待读")
            ) {
              fm["状态"] = "在读";
            } else if (fm["状态"] === "已读") {
              fm["状态"] = "在读";
              delete fm["完读日期"];
            }
          }
        });

        await this.replaceContinueLine(cardFile, continueText);

        if (switchedToDone) {
          new Notice(
            `🎉 《${bookTitle}》已全部读完（${finishedDate}），状态已更新为「已读」！`,
            4000
          );
          await this.appendBookDoneToDiary(bookTitle, total, finishedDate);
        }
      }

      // B. 更新分章目录页（raw/<书名>/00-阅读导航与进度.md）
      const navPath = `raw/${bookTitle}/00-阅读导航与进度.md`;
      const navFile = this.app.vault.getAbstractFileByPath(navPath);
      if (navFile && navFile.extension === "md") {
        await this.replaceContinueLine(navFile, continueText);
      }
    } finally {
      this._isSyncing = false;
    }
  }

  async replaceContinueLine(file, continueText) {
    const newLine = `> - **继续阅读**：${continueText}`;
    await this.app.vault.process(file, (content) => {
      const pattern = /^> - \*\*继续阅读\*\*：.*$/m;
      if (!pattern.test(content)) return content;
      const updated = content.replace(pattern, newLine);
      return updated === content ? content : updated;
    });
  }

  async ensureDiaryFile(dateStr) {
    const diaryPath = `日记/${dateStr}.md`;
    let diaryFile = this.app.vault.getAbstractFileByPath(diaryPath);
    if (diaryFile) return diaryFile;

    const folder = this.app.vault.getAbstractFileByPath("日记");
    if (!folder) {
      await this.app.vault.createFolder("日记");
    }

    let initial = `---\ntags:\n  - 日记\ncreated: "${dateStr}"\n---\n\n# ${dateStr}\n\n## 今日待办\n\n- [ ] \n\n## 今日记录\n\n- \n\n## 今日阅读\n\n## 随手想法\n\n- \n`;
    const tplFile = this.app.vault.getAbstractFileByPath("模板/日记模板.md");
    if (tplFile && tplFile.extension === "md") {
      try {
        const tpl = await this.app.vault.read(tplFile);
        if (tpl && tpl.trim()) {
          initial = tpl.replace(/\{\{date\}\}/g, dateStr);
        }
      } catch (_err) {
        // 使用默认模板兜底
      }
    }

    diaryFile = await this.app.vault.create(diaryPath, initial);
    return diaryFile;
  }

  async appendToDiary(bookTitle, chapterFile, seq, chapterTitle, dateStr) {
    if (!bookTitle || !chapterFile || !dateStr) return;
    const diaryFile = await this.ensureDiaryFile(dateStr);
    const chapterPath = chapterFile.path.replace(/\.md$/i, "");
    const seqStr = String(seq).padStart(3, "0");
    const bookHeader = `- 《[[读书/${bookTitle}（读书笔记）|${bookTitle}]]》`;
    const chapterEntry = `  - [[${chapterPath}|第 ${seqStr} 篇 · ${chapterTitle}]]`;

    await this.app.vault.process(diaryFile, (content) => {
      // 幂等：已记录过该章节则不重复写入
      if (content.includes(`[[${chapterPath}|`)) return content;

      return this.insertIntoReadingSection(content, bookHeader, chapterEntry);
    });
  }

  async appendBookDoneToDiary(bookTitle, total, dateStr) {
    if (!bookTitle || !dateStr) return;
    const diaryFile = await this.ensureDiaryFile(dateStr);
    const bookHeader = `- 《[[读书/${bookTitle}（读书笔记）|${bookTitle}]]》`;
    const doneEntry = `  - 🎉 今日完读（共 ${total} 篇）`;

    await this.app.vault.process(diaryFile, (content) => {
      if (
        content.includes(bookHeader) &&
        content.includes(`🎉 今日完读（共 ${total} 篇）`)
      ) {
        return content;
      }
      return this.insertIntoReadingSection(content, bookHeader, doneEntry);
    });
  }

  insertIntoReadingSection(content, bookHeader, subEntry) {
    const readingHeadingRegex = /^## 今日阅读\s*$/m;
    const match = readingHeadingRegex.exec(content);

    if (!match) {
      const block = `\n## 今日阅读\n\n${bookHeader}\n${subEntry}\n`;
      const thoughtsRegex = /^## 随手想法\s*$/m;
      const thoughtsMatch = thoughtsRegex.exec(content);
      if (thoughtsMatch) {
        const idx = thoughtsMatch.index;
        return content.slice(0, idx) + block + "\n" + content.slice(idx);
      }
      const sep = content.endsWith("\n") ? "\n" : "\n\n";
      return content + sep + block.trimStart();
    }

    const sectionStart = match.index + match[0].length;
    const rest = content.slice(sectionStart);
    const nextHeadingMatch = /^##\s+/m.exec(rest);
    const sectionEnd = nextHeadingMatch
      ? sectionStart + nextHeadingMatch.index
      : content.length;
    const sectionBody = content.slice(sectionStart, sectionEnd);

    const lines = sectionBody.split("\n");
    const bookLineIdx = lines.findIndex((line) =>
      line.trim().startsWith(bookHeader)
    );

    if (bookLineIdx !== -1) {
      let insertIdx = bookLineIdx + 1;
      while (insertIdx < lines.length && lines[insertIdx].startsWith("  - ")) {
        insertIdx++;
      }
      lines.splice(insertIdx, 0, subEntry);
      const updatedBody = lines.join("\n");
      return (
        content.slice(0, sectionStart) + updatedBody + content.slice(sectionEnd)
      );
    }

    // 该书今天第一次出现在「今日阅读」
    const trimmedEnd = sectionBody.replace(/\s+$/, "");
    const prefix = trimmedEnd.length === 0 ? "\n\n" : trimmedEnd + "\n";
    const suffix = nextHeadingMatch ? "\n\n" : "\n";
    const updatedBody = `${prefix}${bookHeader}\n${subEntry}${suffix}`;
    return (
      content.slice(0, sectionStart) + updatedBody + content.slice(sectionEnd)
    );
  }
};
