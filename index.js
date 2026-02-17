/* global RAW_LEVEL_TEXT */

(() => {
  // ---------- DOM ----------
  const levelLine = document.getElementById("levelLine");
  const modeLine = document.getElementById("modeLine");

  const wordArea = document.getElementById("wordArea");
  const feedback = document.getElementById("feedback");
  const progressLine = document.getElementById("progressLine");

  const checkBtn = document.getElementById("checkBtn");
  const skipBtn = document.getElementById("skipBtn");
  const resetBtn = document.getElementById("resetBtn");

  const errorsPanel = document.getElementById("errorsPanel");
  const errorsList = document.getElementById("errorsList");
  const errorsStartBtn = document.getElementById("errorsStartBtn");

  // ---------- STATE ----------
  let levels = [];              // массив уровней: [[word, word...], ...]
  let levelIndex = 0;

  let words = [];               // текущий список слов (уровень или ошибки)
  let wordIndex = 0;

  let mistakes = [];            // raw-слова, где ошиблись (в этом уровне)
  let isErrorMode = false;      // работа над ошибками?

  // ---------- INIT ----------
  document.addEventListener("DOMContentLoaded", () => {
    if (typeof RAW_LEVEL_TEXT !== "string" || !RAW_LEVEL_TEXT.trim()) {
      setFeedback("Ошибка: RAW_LEVEL_TEXT не найден в data.js", "bad");
      return;
    }

    checkBtn.addEventListener("click", onCheck);
    skipBtn.addEventListener("click", onSkip);
    resetBtn.addEventListener("click", resetAll);
    errorsStartBtn.addEventListener("click", startErrors);

    document.addEventListener("keydown", (e) => {
      if (e.key === "Enter") onCheck();
      if (e.key === "Escape") clearInputs();
    });

    levels = parseLevels(RAW_LEVEL_TEXT);

    if (!levels.length) {
      setFeedback("Не удалось распарсить уровни. Проверь data.js.", "bad");
      console.warn("RAW_LEVEL_TEXT:", RAW_LEVEL_TEXT);
      return;
    }

    startLevel(0);
  });

  // ---------- PARSER ----------
  function parseLevels(text) {
    // Разбиваем по маркерам "Уровень N"
    // Важно: в data.js слова могут быть через пробелы и переносы строк
    const parts = text.split(/Уровень\s*\d+/gi).map(s => s.trim()).filter(Boolean);

    // Если "Уровень" не нашли — считаем одним уровнем
    const blocks = parts.length ? parts : [text.trim()];

    return blocks.map(block => {
      // чистим лишнее
      const clean = block
        .replace(/\u00A0/g, " ") // неразрывные пробелы
        .replace(/[,\r]/g, " ")
        .replace(/\n+/g, " ")
        .trim();

      // берём токены
      const tokens = clean.split(/\s+/g).map(t => t.trim()).filter(Boolean);

      // оставляем слова с русскими буквами (включая Ё) и скобками
      // убираем мусорные токены типа одиночных тире
      const words = tokens
        .map(t => t.replace(/[“”«»]/g, ""))
        .filter(t => /[А-Яа-яЁё()]/.test(t))
        .filter(t => t.length >= 2);

      return words;
    }).filter(arr => arr.length > 0);
  }

  // ---------- FLOW ----------
  function startLevel(index) {
    levelIndex = index;
    isErrorMode = false;
    mistakes = [];

    words = levels[levelIndex] || [];
    wordIndex = 0;

    errorsPanel.classList.add("hidden");
    renderHeader();
    renderWord();
  }

  function startErrors() {
    isErrorMode = true;
    words = [...mistakes];
    wordIndex = 0;
    mistakes = [];

    errorsPanel.classList.add("hidden");
    renderHeader();
    renderWord();
  }

  function nextLevelOrFinish() {
    if (levelIndex + 1 >= levels.length) {
      // всё пройдено
      wordArea.innerHTML = "";
      progressLine.textContent = "";
      setFeedback("Готово! Все уровни пройдены ✅", "ok");
      modeLine.textContent = "Режим: завершено";
      return;
    }
    startLevel(levelIndex + 1);
  }

  function finishPack() {
    // закончились слова в текущем пакете (уровень или ошибки)
    if (isErrorMode) {
      // ошибки отработаны — идём дальше по уровням
      isErrorMode = false;
      nextLevelOrFinish();
      return;
    }

    if (mistakes.length > 0) {
      showErrorsPanel();
    } else {
      nextLevelOrFinish();
    }
  }

  // ---------- RENDER ----------
  function renderHeader() {
    levelLine.textContent = `Уровень ${levelIndex + 1} из ${levels.length}`;
    modeLine.textContent = isErrorMode ? "Режим: работа над ошибками" : "Режим: тренировка";
  }

  function renderWord() {
    clearFeedback();
    wordArea.innerHTML = "";

    if (!words.length) {
      setFeedback("В этом уровне нет слов (проверь data.js).", "bad");
      progressLine.textContent = "";
      return;
    }

    if (wordIndex >= words.length) {
      finishPack();
      return;
    }

    const raw = words[wordIndex];
    const { display, answer } = prepareWord(raw);

    wordArea.dataset.answer = answer.toUpperCase();
    wordArea.dataset.raw = raw;

    // рисуем плитки
    for (let i = 0; i < display.length; i++) {
      const ch = display[i];
      const tile = document.createElement("div");
      tile.className = "tile";

      if (ch === "_") {
        const input = document.createElement("input");
        input.type = "text";
        input.maxLength = 1;
        input.autocomplete = "off";
        input.spellcheck = false;

        input.addEventListener("input", (e) => {
          e.target.value = (e.target.value || "").toUpperCase();
          if (e.target.value) focusNextInput(e.target);
        });

        tile.appendChild(input);
      } else {
        tile.textContent = ch.toUpperCase();
        tile.classList.add("fixed");
      }

      wordArea.appendChild(tile);
    }

    // фокус в первую пустую
    const first = wordArea.querySelector("input");
    if (first) first.focus();

    progressLine.textContent = `Слово ${wordIndex + 1} из ${words.length}`;
  }

  function prepareWord(raw) {
    // raw: "гра(мм)атика" -> display "гра__атика", answer "грамматика"
    let answer = "";
    let display = "";

    let inBrackets = false;
    let buffer = "";

    for (const ch of raw) {
      if (ch === "(") {
        inBrackets = true;
        buffer = "";
        continue;
      }
      if (ch === ")") {
        // всё, что было в скобках — это пропуски
        answer += buffer;
        display += "_".repeat(buffer.length || 1);
        inBrackets = false;
        buffer = "";
        continue;
      }

      if (inBrackets) {
        buffer += ch;
      } else {
        answer += ch;
        display += ch;
      }
    }

    // если вдруг остались "незакрытые" скобки — просто добавим буфер
    if (inBrackets && buffer) {
      answer += buffer;
      display += "_".repeat(buffer.length);
    }

    return { display, answer };
  }

  function focusNextInput(current) {
    const inputs = Array.from(wordArea.querySelectorAll("input"));
    const i = inputs.indexOf(current);
    const next = inputs[i + 1];
    if (next) next.focus();
  }

  function clearInputs() {
    const inputs = Array.from(wordArea.querySelectorAll("input"));
    inputs.forEach(i => i.value = "");
    if (inputs[0]) inputs[0].focus();
  }

  // ---------- CHECK ----------
  function buildUserAnswer() {
    // собираем по плиткам (это надёжнее любых индексов)
    const tiles = Array.from(wordArea.children);
    let out = "";

    tiles.forEach(tile => {
      const inp = tile.querySelector("input");
      if (inp) out += (inp.value || "");
      else out += (tile.textContent || "");
    });

    return out.toUpperCase();
  }

  function hasEmptyInputs() {
    return Array.from(wordArea.querySelectorAll("input"))
      .some(inp => !(inp.value || "").trim());
  }

  function onCheck() {
    const answer = (wordArea.dataset.answer || "").toUpperCase();
    if (!answer) return;

    if (hasEmptyInputs()) {
      setFeedback("Заполни все пустые клетки.", "bad");
      return;
    }

    const user = buildUserAnswer();
    const ok = user === answer;

    if (ok) {
      setFeedback("Верно!", "ok");
    } else {
      setFeedback(`Ошибка! Правильно: ${answer}`, "bad");
      mistakes.push(wordArea.dataset.raw);
    }

    setTimeout(() => {
      wordIndex++;
      renderWord();
    }, 650);
  }

  function onSkip() {
    mistakes.push(wordArea.dataset.raw);
    wordIndex++;
    renderWord();
  }

  // ---------- ERRORS PANEL ----------
  function showErrorsPanel() {
    errorsList.innerHTML = "";
    mistakes.forEach(raw => {
      const li = document.createElement("li");
      li.textContent = raw.replace(/[()]/g, "");
      errorsList.appendChild(li);
    });
    errorsPanel.classList.remove("hidden");
    setFeedback("", "");
  }

  // ---------- RESET ----------
  function resetAll() {
    levels = parseLevels(RAW_LEVEL_TEXT);
    startLevel(0);
  }

  // ---------- FEEDBACK ----------
  function clearFeedback() {
    feedback.textContent = "";
    feedback.className = "feedback";
  }

  function setFeedback(text, type) {
    feedback.textContent = text || "";
    feedback.className = "feedback";
    if (type === "ok") feedback.classList.add("ok");
    if (type === "bad") feedback.classList.add("bad");
  }
})();
