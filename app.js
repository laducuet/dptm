(function () {
  "use strict";

  const STORAGE_KEY = "dptmqt_tmu_study_v1";
  const ALL_TOPICS = [...(window.TOPICS_PART1 || []), ...(window.TOPICS_PART2 || [])];

  const defaultState = {
    theme: "light",
    mode: "notes",
    activeTopicId: ALL_TOPICS[0]?.id || "p1-1",
    doneTopics: [],
    tocFilter: "all",
    recallAllHidden: false,
    mindmapTab: "tree",
    mindmapExpandAll: false,
    cultureMainTab: "matrix",
    cultureSubmode: "single",
    cultureSingle: "china",
    cultureCompareA: "china",
    cultureCompareB: "japan",
    builderProduct: "seafood",
    builderCountry: "usa",
    builderType: "plan",
    fcCat: "all",
    fcIndex: 0,
    fcNeedReview: [],
    practiceTab: "quiz",
    quizFilter: "all",
    quizIndex: 0,
    quizAnswers: {},
    roleplayIndex: 0,
    roleplayAnswers: {},
    clozeIndex: 0,
    clozeFills: {},
    clozeChecked: {},
    orderIndex: 0,
    mockMode: "all",
    mockPair: ["p1-1", "p2-6"],
    mockChecked: {},
    mockRevealed: {},
    cheerPhotoIdx: 0,
    cheerQuoteIdx: 0,
    heartsCount: 0,
    dossierOpen: false
  };

  let state = loadState();
  let fcFlipped = false;
  let toastTimer = null;
  let lightboxIdx = 0;
  let clozeActiveSlot = 0;
  let orderPools = {};
  let orderPicked = {};
  let orderChecked = {};

  // Ephemeral Pomodoro state
  let pomoMode = "focus"; // "focus" (25m) | "break" (5m)
  let pomoSeconds = 25 * 60;
  let pomoInterval = null;

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return { ...defaultState };
      const parsed = JSON.parse(raw);
      return { ...defaultState, ...parsed };
    } catch {
      return { ...defaultState };
    }
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota errors
    }
  }

  function stripHtml(html) {
    const tmp = document.createElement("div");
    tmp.innerHTML = html || "";
    return (tmp.textContent || tmp.innerText || "").replace(/\s+/g, " ").trim();
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  // DOM Elements
  const sidebar = document.getElementById("sidebar");
  const sidebarBackdrop = document.getElementById("sidebarBackdrop");
  const tocList = document.getElementById("tocList");
  const searchModal = document.getElementById("searchModal");
  const searchInput = document.getElementById("searchInput");
  const searchResults = document.getElementById("searchResults");

  // Theme handling
  function applyTheme() {
    document.documentElement.setAttribute("data-theme", state.theme);
    const icon = state.theme === "dark" ? "☀️" : "🌙";
    document.querySelectorAll(".theme-icon").forEach((el) => {
      el.textContent = icon;
    });
  }

  function toggleTheme() {
    state.theme = state.theme === "dark" ? "light" : "dark";
    saveState();
    applyTheme();
  }

  // Mobile Drawer
  function toggleDrawer(forceOpen) {
    const willOpen = typeof forceOpen === "boolean" ? forceOpen : !sidebar.classList.contains("open");
    sidebar.classList.toggle("open", willOpen);
    sidebarBackdrop.classList.toggle("open", willOpen);
  }

  // Progress bar
  function renderProgress() {
    const total = ALL_TOPICS.length;
    const done = state.doneTopics.filter((id) => ALL_TOPICS.some((t) => t.id === id)).length;
    const pct = total ? Math.round((done / total) * 100) : 0;
    document.getElementById("progressPercent").textContent = pct + "%";
    document.getElementById("progressBar").style.width = pct + "%";
    document.getElementById("progressCount").textContent = `${done}/${total} chuyên đề đã nắm`;
  }

  // TOC Sidebar
  function renderToc() {
    document.querySelectorAll("[data-toc-filter]").forEach((btn) => {
      btn.classList.toggle("active", btn.getAttribute("data-toc-filter") === state.tocFilter);
    });

    const filterList = (list) => {
      if (state.tocFilter === "important") return list.filter((t) => t.important || t.isExamHot);
      if (state.tocFilter === "todo") return list.filter((t) => !state.doneTopics.includes(t.id));
      return list;
    };

    const renderGroup = (label, list) => {
      const filtered = filterList(list);
      if (!filtered.length) return "";
      return (
        `<div class="toc-group-label">${label}</div>` +
        filtered
          .map((t) => {
            const isActive = state.mode === "notes" && state.activeTopicId === t.id;
            const isDone = state.doneTopics.includes(t.id);
            const star = t.isExamHot ? "🔥" : t.important ? "★" : "";
            return `
              <button class="toc-item ${isActive ? "active" : ""} ${isDone ? "done" : ""}" data-topic-id="${t.id}">
                <span class="toc-status">${isDone ? "✓" : ""}</span>
                <span class="toc-item-title">${escapeHtml(t.shortTitle)}</span>
                ${star ? `<span class="toc-star" title="Trọng tâm đề cương">${star}</span>` : ""}
              </button>
            `;
          })
          .join("")
      );
    };

    const html =
      renderGroup("Phần I — Cơ bản (8 câu)", window.TOPICS_PART1 || []) +
      renderGroup("Phần II — Chuyên sâu (6 câu)", window.TOPICS_PART2 || []);

    tocList.innerHTML =
      html ||
      `<div style="padding:16px 12px;text-align:center;font-size:13px;color:var(--text-muted);">🎉 Đã hoàn thành toàn bộ 14 chuyên đề!</div>`;

    tocList.querySelectorAll(".toc-item").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.getAttribute("data-topic-id");
        window.appNav("notes", id);
        toggleDrawer(false);
      });
    });
  }

  // Mode switching
  function renderModeTabs() {
    document.querySelectorAll(".mode-btn").forEach((btn) => {
      btn.classList.toggle("active", btn.getAttribute("data-mode") === state.mode);
    });
    document.querySelectorAll(".view-panel").forEach((panel) => {
      panel.classList.toggle("active", panel.id === `view-${state.mode}`);
    });
  }

  window.appNav = function (mode, topicId) {
    state.mode = mode;
    if (topicId) state.activeTopicId = topicId;
    saveState();
    toggleDrawer(false);
    renderAll();
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  // Render View 1: Notes
  function renderNotesView() {
    const container = document.getElementById("topicContainer");
    const idx = ALL_TOPICS.findIndex((t) => t.id === state.activeTopicId);
    const topic = idx >= 0 ? ALL_TOPICS[idx] : ALL_TOPICS[0];
    if (!topic) return;

    const isDone = state.doneTopics.includes(topic.id);
    const prevTopic = idx > 0 ? ALL_TOPICS[idx - 1] : null;
    const nextTopic = idx < ALL_TOPICS.length - 1 ? ALL_TOPICS[idx + 1] : null;

    const flowchartHtml = topic.flowchart
      ? `
        <div class="flowchart-box">
          <div class="box-heading">🔄 Sơ đồ tiến trình (theo đề cương)</div>
          <div class="flow-steps">
            ${topic.flowchart
              .map(
                (step, i) => `
                  <div class="flow-node">
                    <span>${escapeHtml(step.label)}</span>
                    ${step.sub ? `<span class="flow-node-sub">${escapeHtml(step.sub)}</span>` : ""}
                  </div>
                  ${i < topic.flowchart.length - 1 ? '<span class="flow-arrow">&rarr;</span>' : ""}
                `
              )
              .join("")}
          </div>
        </div>
      `
      : "";

    const sectionsHtml = topic.sections
      .map(
        (sec, sIdx) => `
          <article class="section-card">
            <div class="section-card-header">
              <h3 class="section-card-title">${escapeHtml(sec.title)}</h3>
              <button class="recall-toggle-btn" data-sec-idx="${sIdx}">
                ${state.recallAllHidden ? "👁️ Hiện ý" : "🙈 Tự nhẩm"}
              </button>
            </div>
            <div class="section-card-body ${state.recallAllHidden ? "blurred" : ""}" id="secBody-${sIdx}">
              ${sec.html}
            </div>
          </article>
        `
      )
      .join("");

    const dossier = window.TOM_VANG_DOSSIER;
    const dossierHtml = dossier
      ? `
        <details class="dossier-card" id="tomVangDossier" ${state.dossierOpen ? "open" : ""}>
          <summary class="dossier-summary">
            <span>🦐 <strong>Doanh nghiệp xuyên suốt:</strong> ${escapeHtml(dossier.summary)}</span>
            <span class="badge badge-part">${state.dossierOpen ? "▲ Thu gọn" : "▼ Xem hồ sơ & 3 đối tác"}</span>
          </summary>
          <div class="dossier-body">
            <ul style="margin:0;padding-left:18px;">
              ${dossier.profile.map((r) => `<li><strong>${escapeHtml(r.k)}:</strong> ${escapeHtml(r.v)}</li>`).join("")}
            </ul>
            <div class="dossier-partners">
              ${dossier.partners
                .map(
                  (pt) => `
                  <div class="dossier-partner-box">
                    <div style="font-weight:800;color:var(--primary);margin-bottom:3px;">${escapeHtml(pt.name)}</div>
                    <div style="color:var(--text-secondary);margin-bottom:3px;">${escapeHtml(pt.style)}</div>
                    <div style="color:var(--text-muted);">${escapeHtml(pt.deal)}</div>
                  </div>
                `
                )
                .join("")}
            </div>
          </div>
        </details>
      `
      : "";

    container.innerHTML = `
      ${dossierHtml}
      <div class="topic-hero">
        <div class="topic-badges">
          <span class="badge badge-part">${escapeHtml(topic.part)} • ${escapeHtml(topic.number)}</span>
          ${topic.isExamHot ? '<span class="badge badge-hot">🔥 Đánh dấu (Thi)</span>' : topic.important ? '<span class="badge badge-hot">★ Trọng tâm tô vàng</span>' : ""}
          <span class="badge badge-page">📄 ${escapeHtml(topic.pages)}</span>
        </div>
        <h2 class="topic-title">${escapeHtml(topic.title)}</h2>
        <div class="topic-toolbar">
          <div class="toolbar-group">
            <button id="toggleDoneBtn" class="btn ${isDone ? "btn-success" : "btn-primary"}">
              ${isDone ? "✓ Đã nắm vững chuyên đề này" : "○ Đánh dấu đã ôn xong"}
            </button>
            <button id="toggleRecallAllBtn" class="btn">
              ${state.recallAllHidden ? "👁️ Hiện tất cả nội dung" : "🧠 Chế độ Tự nhẩm (Ẩn chi tiết)"}
            </button>
          </div>
          <div class="toolbar-group">
            <button id="jumpQuizBtn" class="btn btn-soft btn-sm">📝 Luyện trắc nghiệm</button>
          </div>
        </div>
      </div>

      <div class="tldr-card">
        <div class="tldr-label">⚡ Tóm tắt 30 giây (Cốt lõi để viết mở bài / chốt ý)</div>
        <div>${topic.tldr}</div>
      </div>

      ${topic.mnemonic ? `<div class="mnemonic-card"><strong>💡 Mẹo nhớ nhanh:</strong> ${topic.mnemonic}</div>` : ""}

      ${flowchartHtml}

      ${sectionsHtml}

      <div class="topic-footer-nav">
        ${prevTopic ? `<button class="btn" id="prevTopicBtn">&larr; ${escapeHtml(prevTopic.shortTitle)}</button>` : "<span></span>"}
        ${nextTopic ? `<button class="btn btn-primary" id="nextTopicBtn">${escapeHtml(nextTopic.shortTitle)} &rarr;</button>` : "<span></span>"}
      </div>
    `;

    const dossierEl = document.getElementById("tomVangDossier");
    if (dossierEl) {
      dossierEl.addEventListener("toggle", () => {
        state.dossierOpen = dossierEl.open;
        saveState();
        const badge = dossierEl.querySelector(".dossier-summary .badge");
        if (badge) badge.textContent = dossierEl.open ? "▲ Thu gọn" : "▼ Xem hồ sơ & 3 đối tác";
      });
    }

    document.getElementById("toggleDoneBtn").addEventListener("click", () => {
      const wasDone = state.doneTopics.includes(topic.id);
      if (wasDone) {
        state.doneTopics = state.doneTopics.filter((x) => x !== topic.id);
      } else {
        state.doneTopics.push(topic.id);
        triggerCheerCelebration(null, document.getElementById("toggleDoneBtn"));
      }
      saveState();
      renderProgress();
      renderToc();
      renderCheerChrome();
      renderNotesView();
    });

    document.getElementById("toggleRecallAllBtn").addEventListener("click", () => {
      state.recallAllHidden = !state.recallAllHidden;
      saveState();
      renderNotesView();
    });

    document.getElementById("jumpQuizBtn").addEventListener("click", () => {
      window.appNav("practice");
    });

    container.querySelectorAll(".recall-toggle-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const sIdx = btn.getAttribute("data-sec-idx");
        const bodyEl = document.getElementById(`secBody-${sIdx}`);
        const nowHidden = !bodyEl.classList.contains("blurred");
        bodyEl.classList.toggle("blurred", nowHidden);
        btn.textContent = nowHidden ? "👁️ Hiện ý" : "🙈 Tự nhẩm";
      });
    });

    container.querySelectorAll(".section-card-body").forEach((bodyEl) => {
      bodyEl.addEventListener("click", () => {
        if (bodyEl.classList.contains("blurred")) {
          bodyEl.classList.remove("blurred");
          const btn = bodyEl.parentElement.querySelector(".recall-toggle-btn");
          if (btn) btn.textContent = "🙈 Tự nhẩm";
        }
      });
    });

    const prevBtn = document.getElementById("prevTopicBtn");
    const nextBtn = document.getElementById("nextTopicBtn");
    if (prevBtn && prevTopic) prevBtn.addEventListener("click", () => window.appNav("notes", prevTopic.id));
    if (nextBtn && nextTopic) nextBtn.addEventListener("click", () => window.appNav("notes", nextTopic.id));
  }

  // Render View 2: Mindmap & Confusable Pairs
  function renderMindmapView() {
    const container = document.getElementById("mindmapContainer");
    const p1 = window.TOPICS_PART1 || [];
    const p2 = window.TOPICS_PART2 || [];
    const pairs = window.CONFUSABLE_PAIRS || [];

    const renderBranches = (list) =>
      list
        .map(
          (t) => `
          <details class="mindmap-branch" ${state.mindmapExpandAll ? "open" : ""}>
            <summary>
              <span>${escapeHtml(t.shortTitle)} ${t.isExamHot ? "🔥" : t.important ? "★" : ""}</span>
              <span style="font-size:12px;color:var(--primary);">${escapeHtml(t.pages)}</span>
            </summary>
            <div class="mindmap-branch-body">
              <div style="margin-bottom:6px;">${t.tldr}</div>
              ${t.mnemonic ? `<div style="color:var(--accent);font-weight:600;margin-bottom:6px;">💡 ${t.mnemonic}</div>` : ""}
              <div class="mindmap-leaves">
                ${(t.sections || []).map((s) => `<span class="mindmap-leaf">${escapeHtml(s.title)}</span>`).join("")}
              </div>
              <div style="margin-top:9px;">
                <button class="btn btn-soft btn-sm" data-mm-topic="${t.id}">📖 Mở bài chi tiết &rarr;</button>
              </div>
            </div>
          </details>
        `
        )
        .join("");

    let bodyHtml = "";
    if (state.mindmapTab === "tree") {
      bodyHtml = `
        <div style="display:flex;justify-content:flex-end;margin-bottom:12px;">
          <button class="btn btn-sm" id="mmToggleAllBtn">
            ${state.mindmapExpandAll ? "📁 Thu gọn tất cả" : "📂 Mở rộng tất cả nhánh"}
          </button>
        </div>
        <div class="mindmap-grid">
          <div class="mindmap-root">
            <h3 class="mindmap-root-title"><span>Phần I — Lý thuyết nền tảng</span><span class="badge badge-part">8 câu</span></h3>
            ${renderBranches(p1)}
          </div>
          <div class="mindmap-root">
            <h3 class="mindmap-root-title"><span>Phần II — Thực hành &amp; Vận dụng</span><span class="badge badge-part">6 câu</span></h3>
            ${renderBranches(p2)}
          </div>
        </div>
      `;
    } else {
      bodyHtml = `
        <div class="pair-list">
          ${pairs
            .map(
              (pr) => `
              <div class="pair-card">
                <h3>${escapeHtml(pr.title)}</h3>
                <div class="pair-cols">
                  <div class="pair-box">
                    <div class="pair-box-label">${escapeHtml(pr.leftLabel)}</div>
                    <div>${escapeHtml(pr.leftText)}</div>
                  </div>
                  <div class="pair-box">
                    <div class="pair-box-label">${escapeHtml(pr.rightLabel)}</div>
                    <div>${escapeHtml(pr.rightText)}</div>
                  </div>
                </div>
                <div class="pair-tip">💡 Chốt nhớ nhanh: ${escapeHtml(pr.tip)}</div>
              </div>
            `
            )
            .join("")}
        </div>
      `;
    }

    container.innerHTML = `
      <div class="section-header-banner">
        <h2>🗺️ Sơ đồ Mindmap &amp; Các Cặp Khái Niệm Hay Bị Nhầm</h2>
        <p>Nhìn tổng thể toàn bộ khung xương 14 chuyên đề trên một màn hình hoặc đối chiếu nhanh các cặp lý thuyết dễ lộn trong phòng thi.</p>
        <div class="subtabs">
          <button class="subtab-btn ${state.mindmapTab === "tree" ? "active" : ""}" id="mmTabTreeBtn">🌳 Sơ đồ cây 14 chuyên đề</button>
          <button class="subtab-btn ${state.mindmapTab === "pairs" ? "active" : ""}" id="mmTabPairsBtn">🔀 7 Cặp hay bị nhầm</button>
        </div>
      </div>
      ${bodyHtml}
    `;

    document.getElementById("mmTabTreeBtn").addEventListener("click", () => {
      state.mindmapTab = "tree";
      saveState();
      renderMindmapView();
    });
    document.getElementById("mmTabPairsBtn").addEventListener("click", () => {
      state.mindmapTab = "pairs";
      saveState();
      renderMindmapView();
    });

    if (state.mindmapTab === "tree") {
      document.getElementById("mmToggleAllBtn").addEventListener("click", () => {
        state.mindmapExpandAll = !state.mindmapExpandAll;
        saveState();
        renderMindmapView();
      });
      container.querySelectorAll("[data-mm-topic]").forEach((btn) => {
        btn.addEventListener("click", () => {
          window.appNav("notes", btn.getAttribute("data-mm-topic"));
        });
      });
    }
  }

  // Render View 3: Culture Comparator & Case Builder
  function renderCulturesView() {
    const container = document.getElementById("culturesContainer");
    const countries = window.CULTURE_MATRIX || [];

    const fields = [
      { key: "goal", label: "🎯 Mục tiêu đàm phán" },
      { key: "approach", label: "🧭 Phong cách & Cách tiếp cận" },
      { key: "greeting", label: "🤝 Chào hỏi, Xưng hô & Thứ bậc" },
      { key: "commAndNonVerbal", label: "👀 Ngôn ngữ & Phi ngôn ngữ" },
      { key: "timeAndPlace", label: "⏱️ Thời gian, Giờ giấc & Địa điểm" },
      { key: "attireAndCard", label: "👔 Trang phục & Danh thiếp" },
      { key: "giftsAndTaboos", label: "🎁 Tặng quà & Điều kiêng kỵ" },
      { key: "tacticsAndTips", label: "♟️ Chiến thuật & Lưu ý cho DN VN" },
      { key: "exportStrategy", label: "🚢 Gợi ý chiến lược khi Xuất khẩu" },
      { key: "tomVangCase", label: "🦐 Ví dụ Tôm Vàng gặp đối tác này" }
    ];

    let bodyHtml = "";
    let headerControlsHtml = "";

    if (state.cultureMainTab === "matrix") {
      headerControlsHtml = `
        <div class="culture-controls">
          <div class="subtabs" style="margin-top:0;">
            <button class="subtab-btn ${state.cultureSubmode === "single" ? "active" : ""}" id="culModeSingle">Xem chi tiết 1 nước</button>
            <button class="subtab-btn ${state.cultureSubmode === "compare" ? "active" : ""}" id="culModeCompare">So sánh 2 nước song song</button>
          </div>
        </div>
        ${
          state.cultureSubmode === "single"
            ? `<div class="pill-tabs" style="margin-top:12px;">
                ${countries
                  .map(
                    (c) => `
                    <button class="pill-tab ${state.cultureSingle === c.id ? "active" : ""}" data-c-id="${c.id}">
                      ${c.flag} ${escapeHtml(c.name)}
                    </button>
                  `
                  )
                  .join("")}
              </div>`
            : `<div class="compare-selects">
                <label>Quốc gia 1:
                  <select id="selCompareA" class="select-box">
                    ${countries.map((c) => `<option value="${c.id}" ${state.cultureCompareA === c.id ? "selected" : ""}>${c.flag} ${escapeHtml(c.name)}</option>`).join("")}
                  </select>
                </label>
                <span>vs</span>
                <label>Quốc gia 2:
                  <select id="selCompareB" class="select-box">
                    ${countries.map((c) => `<option value="${c.id}" ${state.cultureCompareB === c.id ? "selected" : ""}>${c.flag} ${escapeHtml(c.name)}</option>`).join("")}
                  </select>
                </label>
              </div>`
        }
      `;

      if (state.cultureSubmode === "single") {
        const c = countries.find((x) => x.id === state.cultureSingle) || countries[0];
        bodyHtml = `
          <div class="culture-grid">
            ${fields
              .map(
                (f) => `
                <div class="culture-field-card">
                  <h4>${f.label}</h4>
                  <div style="font-size:14px;">${escapeHtml(c[f.key])}</div>
                </div>
              `
              )
              .join("")}
          </div>
        `;
      } else {
        const a = countries.find((x) => x.id === state.cultureCompareA) || countries[0];
        const b = countries.find((x) => x.id === state.cultureCompareB) || countries[1];
        bodyHtml = `
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th style="width:20%;">Tiêu chí</th>
                  <th style="width:40%;">${a.flag} ${escapeHtml(a.name)}</th>
                  <th style="width:40%;">${b.flag} ${escapeHtml(b.name)}</th>
                </tr>
              </thead>
              <tbody>
                ${fields
                  .map(
                    (f) => `
                    <tr>
                      <td><strong>${f.label}</strong></td>
                      <td>${escapeHtml(a[f.key])}</td>
                      <td>${escapeHtml(b[f.key])}</td>
                    </tr>
                  `
                  )
                  .join("")}
              </tbody>
            </table>
          </div>
        `;
      }
    } else {
      const cb = window.CASE_BUILDER_DATA || { products: [], countries: [] };
      const prod = cb.products.find((p) => p.id === state.builderProduct) || cb.products[0];
      const ctry = cb.countries.find((c) => c.id === state.builderCountry) || cb.countries[0];
      const qTypes = [
        { id: "culture", label: "Văn hóa & Chiến lược (Phần II • Câu 2)" },
        { id: "plan", label: "Lập Kế hoạch ĐP (Phần II • Câu 3)" },
        { id: "prep", label: "Giai đoạn Chuẩn bị (Phần II • Câu 4)" },
        { id: "eval", label: "Kiểm tra & Đánh giá 8 bước (Phần II • Câu 5)" }
      ];

      headerControlsHtml = `
        <div class="builder-controls">
          <div class="builder-field">
            <label for="bldProd">1. Chọn mặt hàng</label>
            <select id="bldProd" class="select-box">
              ${cb.products.map((p) => `<option value="${p.id}" ${p.id === state.builderProduct ? "selected" : ""}>${escapeHtml(p.name)}</option>`).join("")}
            </select>
          </div>
          <div class="builder-field">
            <label for="bldCtry">2. Chọn đối tác</label>
            <select id="bldCtry" class="select-box">
              ${cb.countries.map((c) => `<option value="${c.id}" ${c.id === state.builderCountry ? "selected" : ""}>${c.flag} ${escapeHtml(c.name)}</option>`).join("")}
            </select>
          </div>
          <div class="builder-field">
            <label for="bldType">3. Dạng câu hỏi thi</label>
            <select id="bldType" class="select-box">
              ${qTypes.map((qt) => `<option value="${qt.id}" ${qt.id === state.builderType ? "selected" : ""}>${escapeHtml(qt.label)}</option>`).join("")}
            </select>
          </div>
        </div>
      `;

      let steps = [];
      if (state.builderType === "culture") {
        steps = [
          { h: "1. Chiến lược & Cách tiếp cận đề xuất", p: `${ctry.strategy}. Lưu ý bối cảnh mặt hàng ${prod.name}: ${prod.marketContext}` },
          { h: "2. Lưu ý giao tiếp, nghi thức & văn hóa đối tác", p: `${ctry.prepFocus} ${ctry.tactic}` },
          { h: "3. Điều khoản thương mại chốt trọng tâm", p: `Chất lượng: ${prod.quality}. Vận chuyển: ${prod.logistics}. Thanh toán: ${prod.payment}.` }
        ];
      } else if (state.builderType === "plan") {
        steps = [
          { h: "1. Diễn giải tình thế đàm phán", p: `Thị trường ${prod.name} với đối tác ${ctry.name}: ${prod.marketContext}` },
          { h: "2. Mục đích & Mục tiêu định lượng", p: `Chốt hợp đồng quy mô ${prod.unit}; giá cạnh tranh tối thiểu 5%; đáp ứng chuẩn kỹ thuật (${prod.quality}).` },
          { h: "3. Nội dung đàm phán & Mục tiêu cụ thể", p: `Giá cả (chiết khấu theo sản lượng); Chất lượng (${prod.quality}); Vận chuyển (${prod.logistics}); Thanh toán (${prod.payment}).` },
          { h: "4. Kế hoạch hành động (4 kế hoạch con)", p: `• Chiến lược: ${ctry.strategy}.\n• Nhân sự: Bộ 3 chuyên gia (Thương mại + Kỹ thuật kiểm định + Luật pháp).\n• Địa điểm & Chương trình 3 ngày: Ngày 1 làm quen/trình bày -> Ngày 2 đàm phán giá, chất lượng, TT -> Ngày 3 chốt ký kết (${ctry.tactic}).` },
          { h: "5. Kiểm tra & điều chỉnh kế hoạch", p: `Đánh giá tính khả thi của giá sàn/chứng chỉ; lập phương án dự phòng nếu đối tác chưa đồng thuận.` }
        ];
      } else if (state.builderType === "prep") {
        steps = [
          { h: "1. Chuẩn bị Thông tin (Quy trình 3 bước)", p: `Thu thập từ WTO/ITC, VCCI, hiệp hội ngành hàng về thuế, quy định kỹ thuật và uy tín đối tác ${ctry.name}: ${prod.marketContext}` },
          { h: "2. Chuẩn bị Nhân sự (3 nhóm chuyên gia)", p: `Chuyên gia Thương mại (giá, FOB/CIF, ${prod.payment}); Chuyên gia Kỹ thuật (${prod.quality}); Chuyên gia Luật pháp (rà soát bảo hành warranty vs bảo đảm guarantee, bất khả kháng).` },
          { h: "3. Chuẩn bị Nội dung & Hệ số ưu tiên", p: `Phân tách phương án cần thuyết phục (chứng chỉ, L/C) vs phương án có thể nhượng bộ (tiến độ chia lô). Ưu tiên thanh toán: 1. L/C, 2. Nhờ thu kèm chứng từ.` },
          { h: "4. Chuẩn bị Thời gian, Địa điểm & Chương trình", p: `${ctry.prepFocus} ${ctry.tactic}` }
        ];
      } else {
        steps = [
          { h: "1. Nội dung & Chỉ tiêu kiểm tra (B1–B2)", p: `Kiểm tra toàn bộ 5 mảng: Kế hoạch, Chuẩn bị, Nhân sự, Chiến lược/Kỹ thuật, Nội dung & Thông tin cho lô ${prod.name} (${prod.unit}) với ${ctry.name}.` },
          { h: "2. Đánh giá Hệ số M (cột 3) & Giá trị q (cột 4) (B3–B4)", p: `Gán trọng số M cao nhất cho chỉ tiêu Chất lượng (${prod.quality}) và Thanh toán (${prod.payment}); chấm điểm q thực tế đạt được sau ký kết.` },
          { h: "3. Phân tích Thành công, Tồn tại & Nguyên nhân (B5–B7)", p: `${ctry.evalPoint} Đối chiếu chênh lệch giữa kế hoạch ban đầu và hợp đồng ký kết (${prod.logistics}).` },
          { h: "4. Bài học kinh nghiệm cho lần sau (B8)", p: `Hoàn thiện hồ sơ kỹ thuật trước, dự phòng biên độ giá/cước vận tải và chuẩn hóa xử lý tình huống văn hóa ${ctry.name}.` }
        ];
      }

      const plainOutline = steps.map((s) => `${s.h}\n${s.p}`).join("\n\n");
      bodyHtml = `
        <div class="builder-output">
          <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px;margin-bottom:12px;">
            <h3 style="margin:0;color:var(--primary);">${ctry.flag} Dàn ý mẫu: ${escapeHtml(prod.name)} &times; ${escapeHtml(ctry.name)}</h3>
            <button class="btn btn-primary btn-sm" id="copyBuilderBtn">📋 Copy dàn ý</button>
          </div>
          ${steps
            .map(
              (s) => `
              <div class="builder-step">
                <div style="font-weight:800;font-size:14.5px;margin-bottom:4px;">${escapeHtml(s.h)}</div>
                <div style="font-size:13.8px;color:var(--text-secondary);white-space:pre-line;">${escapeHtml(s.p)}</div>
              </div>
            `
            )
            .join("")}
          <textarea id="builderCopySource" class="sr-only">${escapeHtml(plainOutline)}</textarea>
        </div>
      `;
    }

    container.innerHTML = `
      <div class="section-header-banner">
        <h2>🌏 Văn hóa 5 Quốc gia &amp; Bộ Tạo Khung Liên hệ Thực tế</h2>
        <p>Đối chiếu đặc điểm 5 nền văn hóa (tr.29–48) hoặc chọn nhanh Mặt hàng &times; Quốc gia để tự động ghép thành dàn ý liên hệ chuẩn đi thi.</p>
        <div class="subtabs">
          <button class="subtab-btn ${state.cultureMainTab === "matrix" ? "active" : ""}" id="culMainMatrix">🌏 So sánh Văn hóa 5 QG</button>
          <button class="subtab-btn ${state.cultureMainTab === "builder" ? "active" : ""}" id="culMainBuilder">🏭 Tạo Khung Liên hệ Thực tế</button>
        </div>
        ${headerControlsHtml}
      </div>
      ${bodyHtml}
    `;

    document.getElementById("culMainMatrix").addEventListener("click", () => {
      state.cultureMainTab = "matrix";
      saveState();
      renderCulturesView();
    });
    document.getElementById("culMainBuilder").addEventListener("click", () => {
      state.cultureMainTab = "builder";
      saveState();
      renderCulturesView();
    });

    if (state.cultureMainTab === "matrix") {
      document.getElementById("culModeSingle").addEventListener("click", () => {
        state.cultureSubmode = "single";
        saveState();
        renderCulturesView();
      });
      document.getElementById("culModeCompare").addEventListener("click", () => {
        state.cultureSubmode = "compare";
        saveState();
        renderCulturesView();
      });

      if (state.cultureSubmode === "single") {
        container.querySelectorAll("[data-c-id]").forEach((btn) => {
          btn.addEventListener("click", () => {
            state.cultureSingle = btn.getAttribute("data-c-id");
            saveState();
            renderCulturesView();
          });
        });
      } else {
        document.getElementById("selCompareA").addEventListener("change", (e) => {
          state.cultureCompareA = e.target.value;
          saveState();
          renderCulturesView();
        });
        document.getElementById("selCompareB").addEventListener("change", (e) => {
          state.cultureCompareB = e.target.value;
          saveState();
          renderCulturesView();
        });
      }
    } else {
      document.getElementById("bldProd").addEventListener("change", (e) => {
        state.builderProduct = e.target.value;
        saveState();
        renderCulturesView();
      });
      document.getElementById("bldCtry").addEventListener("change", (e) => {
        state.builderCountry = e.target.value;
        saveState();
        renderCulturesView();
      });
      document.getElementById("bldType").addEventListener("change", (e) => {
        state.builderType = e.target.value;
        saveState();
        renderCulturesView();
      });
      const copyBtn = document.getElementById("copyBuilderBtn");
      if (copyBtn) {
        copyBtn.addEventListener("click", () => {
          const text = document.getElementById("builderCopySource").value;
          if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(text).then(() => {
              copyBtn.textContent = "✓ Đã copy dàn ý!";
              setTimeout(() => { copyBtn.textContent = "📋 Copy dàn ý"; }, 1800);
            }).catch(() => {});
          }
        });
      }
    }
  }

  // Render View 3: Flashcards
  function getFilteredCards() {
    const cards = window.FLASHCARDS || [];
    if (state.fcCat === "all") return cards;
    if (state.fcCat === "review") return cards.filter((c) => state.fcNeedReview.includes(c.id));
    return cards.filter((c) => c.cat === state.fcCat);
  }

  function renderFlashcardsView() {
    const container = document.getElementById("flashcardsContainer");
    const list = getFilteredCards();
    const cats = [
      { id: "all", label: `Tất cả (${(window.FLASHCARDS || []).length})` },
      { id: "Phần I", label: "Phần I" },
      { id: "Phần II", label: "Phần II" },
      { id: "Văn hóa 5 QG", label: "Văn hóa 5 QG" },
      { id: "Con số & Thuật ngữ", label: "Con số & Thuật ngữ" },
      { id: "review", label: `Cần ôn lại (${state.fcNeedReview.length})` }
    ];

    if (state.fcIndex >= list.length) state.fcIndex = 0;
    const card = list[state.fcIndex];

    container.innerHTML = `
      <div class="section-header-banner">
        <h2>🃏 Flashcards Chủ động Ghi nhớ</h2>
        <p>Bấm vào thẻ (hoặc phím <kbd>Space</kbd>) để lật đáp án. Dùng phím <kbd>&larr;</kbd> <kbd>&rarr;</kbd> để chuyển thẻ nhanh.</p>
        <div class="pill-tabs" style="margin-top:12px;">
          ${cats
            .map(
              (c) => `<button class="pill-tab ${state.fcCat === c.id ? "active" : ""}" data-fc-cat="${c.id}">${c.label}</button>`
            )
            .join("")}
        </div>
      </div>

      ${
        !card
          ? `<div class="quiz-card" style="text-align:center;">
              <p>Tuyệt vời! Hiện không có thẻ nào trong danh sách "Cần ôn lại".</p>
              <button class="btn btn-primary" id="fcResetCatBtn">Xem lại tất cả thẻ</button>
            </div>`
          : `
            <div class="flashcard-controls">
              <span style="font-size:13.5px;font-weight:700;color:var(--text-muted);">
                Thẻ ${state.fcIndex + 1} / ${list.length} • [${escapeHtml(card.cat)}]
              </span>
              <div class="toolbar-group">
                <button class="btn btn-sm" id="fcShuffleBtn">🔀 Thẻ ngẫu nhiên</button>
              </div>
            </div>

            <div class="flashcard-stage">
              <div class="flashcard ${fcFlipped ? "flipped" : ""}" id="flashcardEl">
                <div class="flashcard-face flashcard-front">
                  <div class="flashcard-meta">
                    <span>CÂU HỎI #${card.id}</span>
                    <span>${escapeHtml(card.cat)}</span>
                  </div>
                  <div class="flashcard-q">${escapeHtml(card.q)}</div>
                  <div class="flashcard-hint">👆 Chạm hoặc nhấn Space để xem đáp án</div>
                </div>
                <div class="flashcard-face flashcard-back">
                  <div class="flashcard-meta">
                    <span>ĐÁP ÁN CHUẨN ĐỀ CƯƠNG</span>
                    <span>${escapeHtml(card.cat)}</span>
                  </div>
                  <div class="flashcard-a">${escapeHtml(card.a)}</div>
                  <div class="flashcard-hint">Tự đánh giá mức độ nhớ bên dưới &darr;</div>
                </div>
              </div>
            </div>

            <div class="flashcard-controls">
              <div class="toolbar-group">
                <button class="btn" id="fcPrevBtn">&larr; Trước</button>
                <button class="btn" id="fcNextBtn">Sau &rarr;</button>
              </div>
              <div class="toolbar-group">
                <button class="btn" id="fcMarkReviewBtn" style="border-color:var(--accent);color:var(--accent);">
                  🔁 Chưa nhớ (Ôn lại sau)
                </button>
                <button class="btn btn-success" id="fcMarkKnownBtn">
                  ✓ Đã nhớ
                </button>
              </div>
            </div>
          `
      }
    `;

    container.querySelectorAll("[data-fc-cat]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.fcCat = btn.getAttribute("data-fc-cat");
        state.fcIndex = 0;
        fcFlipped = false;
        saveState();
        renderFlashcardsView();
      });
    });

    const resetBtn = document.getElementById("fcResetCatBtn");
    if (resetBtn) {
      resetBtn.addEventListener("click", () => {
        state.fcCat = "all";
        state.fcIndex = 0;
        fcFlipped = false;
        saveState();
        renderFlashcardsView();
      });
    }

    if (!card) return;

    const cardEl = document.getElementById("flashcardEl");
    cardEl.addEventListener("click", () => {
      fcFlipped = !fcFlipped;
      cardEl.classList.toggle("flipped", fcFlipped);
    });

    document.getElementById("fcPrevBtn").addEventListener("click", () => {
      state.fcIndex = (state.fcIndex - 1 + list.length) % list.length;
      fcFlipped = false;
      saveState();
      renderFlashcardsView();
    });

    document.getElementById("fcNextBtn").addEventListener("click", () => {
      state.fcIndex = (state.fcIndex + 1) % list.length;
      fcFlipped = false;
      saveState();
      renderFlashcardsView();
    });

    document.getElementById("fcShuffleBtn").addEventListener("click", () => {
      state.fcIndex = Math.floor(Math.random() * list.length);
      fcFlipped = false;
      saveState();
      renderFlashcardsView();
    });

    document.getElementById("fcMarkReviewBtn").addEventListener("click", () => {
      if (!state.fcNeedReview.includes(card.id)) {
        state.fcNeedReview.push(card.id);
      }
      state.fcIndex = (state.fcIndex + 1) % list.length;
      fcFlipped = false;
      saveState();
      renderFlashcardsView();
    });

    document.getElementById("fcMarkKnownBtn").addEventListener("click", () => {
      state.fcNeedReview = state.fcNeedReview.filter((id) => id !== card.id);
      const updated = getFilteredCards();
      state.fcIndex = updated.length ? (state.fcIndex + 1) % updated.length : 0;
      fcFlipped = false;
      saveState();
      renderFlashcardsView();
    });
  }

  // Render View 5: Interactive Practice Lab (Quiz, Roleplay, Cloze, Ordering, Mock Essay)
  function getFilteredQuiz() {
    const qs = window.QUIZ_QUESTIONS || [];
    if (state.quizFilter === "p1") return qs.filter((q) => q.ref.startsWith("Phần I "));
    if (state.quizFilter === "p2") return qs.filter((q) => q.ref.startsWith("Phần II"));
    if (state.quizFilter === "wrong") {
      return qs.filter((q) => state.quizAnswers[q.id] !== undefined && state.quizAnswers[q.id] !== q.correct);
    }
    return qs;
  }

  function shuffleArray(arr) {
    const copy = arr.slice();
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    if (copy.length > 1 && copy.every((v, idx) => v === arr[idx])) {
      [copy[0], copy[1]] = [copy[1], copy[0]];
    }
    return copy;
  }

  function renderPracticeView() {
    const container = document.getElementById("practiceContainer");
    const allQs = window.QUIZ_QUESTIONS || [];
    const answeredCount = Object.keys(state.quizAnswers).length;
    const correctCount = allQs.filter((q) => state.quizAnswers[q.id] === q.correct).length;

    let bodyHtml = "";
    if (state.practiceTab === "quiz") {
      const list = getFilteredQuiz();
      if (state.quizIndex >= list.length) state.quizIndex = 0;
      const q = list[state.quizIndex];

      bodyHtml = `
        <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px;margin-bottom:14px;">
          <div class="pill-tabs">
            <button class="pill-tab ${state.quizFilter === "all" ? "active" : ""}" data-qf="all">Tất cả (${allQs.length})</button>
            <button class="pill-tab ${state.quizFilter === "p1" ? "active" : ""}" data-qf="p1">Phần I</button>
            <button class="pill-tab ${state.quizFilter === "p2" ? "active" : ""}" data-qf="p2">Phần II</button>
            <button class="pill-tab ${state.quizFilter === "wrong" ? "active" : ""}" data-qf="wrong">Câu làm sai</button>
          </div>
          <div style="display:flex;align-items:center;gap:10px;font-size:13.5px;font-weight:700;">
            <span>Điểm: <span style="color:var(--success);">${correctCount}</span>/${answeredCount} đã làm</span>
            <button class="btn btn-sm" id="resetQuizBtn">Làm lại từ đầu</button>
          </div>
        </div>

        ${
          !q
            ? `<div class="quiz-card" style="text-align:center;">
                <p>Không có câu hỏi nào trong bộ lọc này (hoặc bạn chưa làm sai câu nào!).</p>
                <button class="btn btn-primary" id="backAllQuizBtn">Quay lại tất cả câu hỏi</button>
              </div>`
            : (() => {
                const chosen = state.quizAnswers[q.id];
                const hasAnswered = chosen !== undefined;
                const letters = ["A", "B", "C", "D"];
                return `
                  <div class="quiz-card">
                    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
                      <span class="badge badge-part">${escapeHtml(q.ref)}</span>
                      <span style="font-size:13px;font-weight:700;color:var(--text-muted);">Câu ${state.quizIndex + 1} / ${list.length}</span>
                    </div>
                    <h3 style="margin:0 0 8px;font-size:17px;line-height:1.45;">${escapeHtml(q.q)}</h3>
                    <div class="quiz-options">
                      ${q.options
                        .map((opt, oIdx) => {
                          let cls = "";
                          if (hasAnswered) {
                            if (oIdx === q.correct) cls = "correct";
                            else if (oIdx === chosen) cls = "wrong";
                          }
                          return `
                            <button class="quiz-option ${cls}" data-opt-idx="${oIdx}" ${hasAnswered ? "disabled" : ""}>
                              <span class="quiz-opt-letter">${letters[oIdx]}</span>
                              <span>${escapeHtml(opt)}</span>
                            </button>
                          `;
                        })
                        .join("")}
                    </div>
                    ${
                      hasAnswered
                        ? `<div class="quiz-explanation">
                            <strong>${chosen === q.correct ? "✅ Chính xác!" : "❌ Chưa chính xác."}</strong> ${escapeHtml(q.exp)}
                          </div>`
                        : ""
                    }
                    <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;">
                      <button class="btn" id="quizPrevBtn">&larr; Câu trước</button>
                      <button class="btn btn-primary" id="quizNextBtn">Câu tiếp theo &rarr;</button>
                    </div>
                  </div>
                `;
              })()
        }
      `;
    } else if (state.practiceTab === "roleplay") {
      const scenarios = window.ROLEPLAY_SCENARIOS || [];
      if (state.roleplayIndex >= scenarios.length) state.roleplayIndex = 0;
      const sc = scenarios[state.roleplayIndex];
      const rpAnswered = Object.keys(state.roleplayAnswers).length;
      const rpCorrect = scenarios.filter((s) => state.roleplayAnswers[s.id] === s.correct).length;
      const chosen = sc ? state.roleplayAnswers[sc.id] : undefined;
      const hasAnswered = chosen !== undefined;
      const letters = ["A", "B", "C", "D"];

      bodyHtml = !sc
        ? ""
        : `
          <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px;margin-bottom:14px;">
            <span style="font-size:13.5px;font-weight:700;">Xử lý chuẩn: <span style="color:var(--success);">${rpCorrect}</span>/${rpAnswered} tình huống</span>
            <button class="btn btn-sm" id="resetRpBtn">Chơi lại từ đầu</button>
          </div>
          <div class="quiz-card">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
              <span class="badge badge-hot">🎭 ${escapeHtml(sc.country)}</span>
              <span style="font-size:13px;font-weight:700;color:var(--text-muted);">Tình huống ${state.roleplayIndex + 1} / ${scenarios.length}</span>
            </div>
            <h3 style="margin:0 0 8px;font-size:17px;line-height:1.5;">${escapeHtml(sc.situation)}</h3>
            <div class="quiz-options">
              ${sc.options
                .map((opt, oIdx) => {
                  let cls = "";
                  if (hasAnswered) {
                    if (oIdx === sc.correct) cls = "correct";
                    else if (oIdx === chosen) cls = "wrong";
                  }
                  return `
                    <button class="quiz-option ${cls}" data-rp-opt="${oIdx}" ${hasAnswered ? "disabled" : ""}>
                      <span class="quiz-opt-letter">${letters[oIdx]}</span>
                      <span>${escapeHtml(opt)}</span>
                    </button>
                  `;
                })
                .join("")}
            </div>
            ${
              hasAnswered
                ? `<div class="quiz-explanation">
                    <strong>${chosen === sc.correct ? "✅ Xử lý chuẩn bài!" : "❌ Coi chừng sập bẫy!"}</strong> ${escapeHtml(sc.exp)}
                  </div>`
                : ""
            }
            <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;">
              <button class="btn" id="rpPrevBtn">&larr; Tình huống trước</button>
              <button class="btn btn-primary" id="rpNextBtn">Tình huống tiếp &rarr;</button>
            </div>
          </div>
        `;
    } else if (state.practiceTab === "cloze") {
      const drills = window.CLOZE_DRILLS || [];
      if (state.clozeIndex >= drills.length) state.clozeIndex = 0;
      const dr = drills[state.clozeIndex];
      const fills = (dr && state.clozeFills[dr.id]) || [];
      const checked = dr ? !!state.clozeChecked[dr.id] : false;

      if (dr) {
        const parts = dr.prompt.split("[___]");
        if (clozeActiveSlot >= dr.answers.length) clozeActiveSlot = 0;

        let promptHtml = "";
        parts.forEach((part, idx) => {
          promptHtml += escapeHtml(part);
          if (idx < dr.answers.length) {
            const val = fills[idx] || "";
            let cls = "cloze-blank";
            if (!checked && idx === clozeActiveSlot) cls += " active-slot";
            if (val) cls += " filled";
            if (checked) {
              cls += val === dr.answers[idx] ? " correct" : " wrong";
            }
            promptHtml += `<button type="button" class="${cls}" data-slot-idx="${idx}">${val ? escapeHtml(val) : `(${idx + 1}) _____`}</button>`;
          }
        });

        const allFilled = dr.answers.every((_, i) => !!fills[i]);
        const isAllCorrect = checked && dr.answers.every((ans, i) => fills[i] === ans);

        bodyHtml = `
          <div class="quiz-card">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
              <span class="badge badge-part">${escapeHtml(dr.ref)}</span>
              <span style="font-size:13px;font-weight:700;color:var(--text-muted);">Câu ${state.clozeIndex + 1} / ${drills.length}</span>
            </div>
            <p style="margin:0;font-size:13px;color:var(--text-muted);">Chạm vào thẻ từ khóa bên dưới để điền lần lượt vào ô trống (chạm vào ô đã điền để xóa):</p>
            <div class="cloze-prompt">${promptHtml}</div>
            <div class="chip-bank">
              ${dr.chips
                .map((chip) => {
                  const used = fills.includes(chip);
                  return `<button type="button" class="chip-btn" data-chip-val="${escapeHtml(chip)}" ${used || checked ? "disabled" : ""}>${escapeHtml(chip)}</button>`;
                })
                .join("")}
            </div>
            ${
              checked
                ? `<div class="quiz-explanation">
                    <strong>${isAllCorrect ? "✅ Chính xác hoàn toàn!" : "❌ Chưa khớp hoàn toàn."}</strong>
                    Đáp án chuẩn: ${dr.answers.map((a, i) => `<strong>(${i + 1}) ${escapeHtml(a)}</strong>`).join(" • ")}
                  </div>`
                : ""
            }
            <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px;">
              <div class="toolbar-group">
                <button class="btn" id="clozePrevBtn">&larr; Câu trước</button>
                <button class="btn btn-sm" id="clozeResetBtn">🔄 Làm lại câu này</button>
              </div>
              <div class="toolbar-group">
                ${!checked ? `<button class="btn btn-primary" id="clozeCheckBtn" ${!allFilled ? "disabled" : ""}>✓ Kiểm tra</button>` : ""}
                <button class="btn btn-primary" id="clozeNextBtn">Câu tiếp &rarr;</button>
              </div>
            </div>
          </div>
        `;
      }
    } else if (state.practiceTab === "order") {
      const puzzles = window.ORDERING_PUZZLES || [];
      if (state.orderIndex >= puzzles.length) state.orderIndex = 0;
      const pz = puzzles[state.orderIndex];

      if (pz) {
        if (!orderPools[pz.id]) {
          orderPools[pz.id] = shuffleArray(pz.steps);
        }
        if (!orderPicked[pz.id]) {
          orderPicked[pz.id] = [];
        }
        const pool = orderPools[pz.id];
        const picked = orderPicked[pz.id];
        const checked = !!orderChecked[pz.id];
        const isAllRight = checked && picked.length === pz.steps.length && picked.every((s, idx) => s === pz.steps[idx]);

        bodyHtml = `
          <div class="quiz-card">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
              <span class="badge badge-hot">🧩 Xếp thứ tự Quy trình</span>
              <span style="font-size:13px;font-weight:700;color:var(--text-muted);">Bài ${state.orderIndex + 1} / ${puzzles.length}</span>
            </div>
            <h3 style="margin:0 0 6px;font-size:17px;">${escapeHtml(pz.title)}</h3>
            <p style="margin:0;font-size:13px;color:var(--text-muted);">Bấm vào từng bước ở cột trái theo thứ tự đúng (1 &rarr; ${pz.steps.length}) để đưa sang cột phải:</p>

            <div class="order-cols">
              <div class="order-box">
                <div class="order-box-title">Các bước bị xáo trộn (${pool.length} còn lại)</div>
                ${
                  pool.length
                    ? pool
                        .map(
                          (step, idx) => `
                        <button type="button" class="order-item" data-pick-idx="${idx}" ${checked ? "disabled" : ""}>
                          <span class="order-num">+</span>
                          <span>${escapeHtml(step)}</span>
                        </button>
                      `
                        )
                        .join("")
                    : `<div style="font-size:13px;color:var(--text-muted);padding:10px 0;">Đã chọn hết các bước! Bấm "Kiểm tra thứ tự" bên dưới.</div>`
                }
              </div>
              <div class="order-box">
                <div class="order-box-title">Thứ tự của bạn (${picked.length}/${pz.steps.length})</div>
                ${
                  picked.length
                    ? picked
                        .map((step, idx) => {
                          let cls = "order-item";
                          if (checked) {
                            cls += step === pz.steps[idx] ? " correct" : " wrong";
                          }
                          return `
                            <button type="button" class="${cls}" data-unpick-idx="${idx}" ${checked ? "disabled" : ""}>
                              <span class="order-num">${idx + 1}</span>
                              <span>${escapeHtml(step)}</span>
                            </button>
                          `;
                        })
                        .join("")
                    : `<div style="font-size:13px;color:var(--text-muted);padding:10px 0;">Chưa chọn bước nào...</div>`
                }
              </div>
            </div>

            ${
              checked
                ? `<div class="quiz-explanation">
                    <strong>${isAllRight ? "✅ Chuẩn xác 100%!" : "❌ Thứ tự chuẩn là:"}</strong>
                    ${
                      isAllRight
                        ? "Bạn đã nhớ chính xác trình tự của quy trình này!"
                        : `<ol style="margin:6px 0 0;padding-left:18px;">${pz.steps.map((s) => `<li>${escapeHtml(s)}</li>`).join("")}</ol>`
                    }
                  </div>`
                : ""
            }

            <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px;">
              <div class="toolbar-group">
                <button class="btn" id="ordPrevBtn">&larr; Bài trước</button>
                <button class="btn btn-sm" id="ordResetBtn">🔄 Xáo lại bài này</button>
              </div>
              <div class="toolbar-group">
                ${!checked ? `<button class="btn btn-primary" id="ordCheckBtn" ${picked.length < pz.steps.length ? "disabled" : ""}>✓ Kiểm tra thứ tự</button>` : ""}
                <button class="btn btn-primary" id="ordNextBtn">Bài tiếp &rarr;</button>
              </div>
            </div>
          </div>
        `;
      }
    } else {
      // Mock Essay Exam Generator
      const essays = window.MOCK_ESSAYS || [];
      const [id1, id2] = state.mockPair || ["p1-1", "p2-6"];
      const q1 = essays.find((e) => e.id === id1) || essays[0];
      const q2 = essays.find((e) => e.id === id2) || essays[essays.length - 1];

      const renderMockCard = (essay) => {
        const topic = ALL_TOPICS.find((t) => t.id === essay.id);
        const revealed = !!state.mockRevealed[essay.id];
        return `
          <div class="mock-q-card">
            <div class="topic-badges">
              <span class="badge badge-part">${escapeHtml(essay.part)}</span>
              ${essay.hot ? '<span class="badge badge-hot">★ Trọng tâm / (Thi)</span>' : ""}
            </div>
            <h3 style="margin:0 0 8px;font-size:16.5px;line-height:1.4;">${escapeHtml(essay.title)}</h3>
            <p style="font-size:13px;color:var(--text-muted);margin:0 0 8px;">Hãy tự nhẩm hoặc viết dàn ý ra nháp, sau đó tự chấm theo khung ý chính bên dưới:</p>
            <ul class="rubric-list">
              ${essay.rubric
                .map((item, rIdx) => {
                  const key = `${essay.id}-${rIdx}`;
                  const checked = !!state.mockChecked[key];
                  return `
                    <li>
                      <input type="checkbox" id="chk-${key}" data-rubric-key="${key}" ${checked ? "checked" : ""} />
                      <label for="chk-${key}" style="cursor:pointer;">${escapeHtml(item)}</label>
                    </li>
                  `;
                })
                .join("")}
            </ul>
            <div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:12px;">
              <button class="btn btn-soft btn-sm" data-reveal-id="${essay.id}">
                ${revealed ? "🙈 Ẩn tóm tắt đáp án" : "👁️ Hiện tóm tắt & Mẹo nhớ"}
              </button>
              <button class="btn btn-sm" data-open-topic="${essay.id}">📖 Mở bài chi tiết</button>
            </div>
            ${
              revealed && topic
                ? `<div class="tldr-card" style="margin-top:12px;margin-bottom:0;">
                    <div class="tldr-label">Tóm tắt &amp; Mẹo nhớ</div>
                    <div style="font-size:13.5px;">${topic.tldr}</div>
                    ${topic.mnemonic ? `<div style="margin-top:6px;font-size:13px;color:var(--accent);"><strong>Mẹo:</strong> ${topic.mnemonic}</div>` : ""}
                  </div>`
                : ""
            }
          </div>
        `;
      };

      bodyHtml = `
        <div class="quiz-card" style="margin-bottom:16px;">
          <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:12px;">
            <div>
              <h3 style="margin:0 0 4px;">🎲 Máy bốc đề Tự luận (1 Câu Phần I + 1 Câu Phần II)</h3>
              <p style="margin:0;font-size:13.5px;color:var(--text-secondary);">Mô phỏng cấu trúc đề thi: chọn ngẫu nhiên 1 câu lý thuyết nền tảng (Phần I) và 1 câu vận dụng/nâng cao (Phần II).</p>
            </div>
            <div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;">
              <label style="font-size:13px;display:inline-flex;align-items:center;gap:5px;cursor:pointer;">
                <input type="checkbox" id="mockHotOnlyChk" ${state.mockMode === "hot" ? "checked" : ""} />
                Chỉ bốc câu Trọng tâm / (Thi)
              </label>
              <button class="btn btn-primary" id="drawMockBtn">🎲 Bốc đề mới</button>
            </div>
          </div>
        </div>
        <div class="mock-exam-grid">
          ${renderMockCard(q1)}
          ${renderMockCard(q2)}
        </div>
      `;
    }

    container.innerHTML = `
      <div class="section-header-banner">
        <h2>🎮 Luyện thi Tương tác Đa chế độ</h2>
        <p>Chọn hình thức luyện tập bạn thích: Trắc nghiệm, Xử lý tình huống bàn đàm phán, Điền từ khóa, Xếp thứ tự quy trình hoặc Bốc đề Tự luận.</p>
        <div class="pill-tabs" style="margin-top:12px;">
          <button class="pill-tab ${state.practiceTab === "quiz" ? "active" : ""}" data-ptab="quiz">📝 Trắc nghiệm (30)</button>
          <button class="pill-tab ${state.practiceTab === "roleplay" ? "active" : ""}" data-ptab="roleplay">🎭 Tình huống (12)</button>
          <button class="pill-tab ${state.practiceTab === "cloze" ? "active" : ""}" data-ptab="cloze">✍️ Điền từ khóa (15)</button>
          <button class="pill-tab ${state.practiceTab === "order" ? "active" : ""}" data-ptab="order">🧩 Xếp quy trình (8)</button>
          <button class="pill-tab ${state.practiceTab === "mock" ? "active" : ""}" data-ptab="mock">🎲 Bốc đề Tự luận</button>
        </div>
      </div>
      ${bodyHtml}
    `;

    container.querySelectorAll("[data-ptab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.practiceTab = btn.getAttribute("data-ptab");
        saveState();
        renderPracticeView();
      });
    });

    if (state.practiceTab === "quiz") {
      container.querySelectorAll("[data-qf]").forEach((btn) => {
        btn.addEventListener("click", () => {
          state.quizFilter = btn.getAttribute("data-qf");
          state.quizIndex = 0;
          saveState();
          renderPracticeView();
        });
      });

      document.getElementById("resetQuizBtn").addEventListener("click", () => {
        state.quizAnswers = {};
        state.quizIndex = 0;
        saveState();
        renderPracticeView();
      });

      const backAll = document.getElementById("backAllQuizBtn");
      if (backAll) {
        backAll.addEventListener("click", () => {
          state.quizFilter = "all";
          state.quizIndex = 0;
          saveState();
          renderPracticeView();
        });
      }

      const list = getFilteredQuiz();
      if (list.length) {
        container.querySelectorAll("[data-opt-idx]").forEach((btn) => {
          btn.addEventListener("click", () => {
            const q = list[state.quizIndex];
            const optIdx = Number(btn.getAttribute("data-opt-idx"));
            state.quizAnswers[q.id] = optIdx;
            if (optIdx === q.correct) {
              triggerCheerCelebration(null, btn);
            }
            saveState();
            renderPracticeView();
          });
        });

        document.getElementById("quizPrevBtn").addEventListener("click", () => {
          state.quizIndex = (state.quizIndex - 1 + list.length) % list.length;
          saveState();
          renderPracticeView();
        });
        document.getElementById("quizNextBtn").addEventListener("click", () => {
          state.quizIndex = (state.quizIndex + 1) % list.length;
          saveState();
          renderPracticeView();
        });
      }
    } else if (state.practiceTab === "roleplay") {
      const scenarios = window.ROLEPLAY_SCENARIOS || [];
      document.getElementById("resetRpBtn").addEventListener("click", () => {
        state.roleplayAnswers = {};
        state.roleplayIndex = 0;
        saveState();
        renderPracticeView();
      });
      if (scenarios.length) {
        container.querySelectorAll("[data-rp-opt]").forEach((btn) => {
          btn.addEventListener("click", () => {
            const sc = scenarios[state.roleplayIndex];
            const optIdx = Number(btn.getAttribute("data-rp-opt"));
            state.roleplayAnswers[sc.id] = optIdx;
            if (optIdx === sc.correct) triggerCheerCelebration(null, btn);
            saveState();
            renderPracticeView();
          });
        });
        document.getElementById("rpPrevBtn").addEventListener("click", () => {
          state.roleplayIndex = (state.roleplayIndex - 1 + scenarios.length) % scenarios.length;
          saveState();
          renderPracticeView();
        });
        document.getElementById("rpNextBtn").addEventListener("click", () => {
          state.roleplayIndex = (state.roleplayIndex + 1) % scenarios.length;
          saveState();
          renderPracticeView();
        });
      }
    } else if (state.practiceTab === "cloze") {
      const drills = window.CLOZE_DRILLS || [];
      const dr = drills[state.clozeIndex];
      if (dr) {
        container.querySelectorAll("[data-slot-idx]").forEach((btn) => {
          btn.addEventListener("click", () => {
            if (state.clozeChecked[dr.id]) return;
            const sIdx = Number(btn.getAttribute("data-slot-idx"));
            if (!state.clozeFills[dr.id]) state.clozeFills[dr.id] = [];
            if (state.clozeFills[dr.id][sIdx]) {
              state.clozeFills[dr.id][sIdx] = "";
            }
            clozeActiveSlot = sIdx;
            saveState();
            renderPracticeView();
          });
        });

        container.querySelectorAll("[data-chip-val]").forEach((btn) => {
          btn.addEventListener("click", () => {
            if (state.clozeChecked[dr.id]) return;
            const val = btn.getAttribute("data-chip-val");
            if (!state.clozeFills[dr.id]) state.clozeFills[dr.id] = [];
            state.clozeFills[dr.id][clozeActiveSlot] = val;
            const nextEmpty = dr.answers.findIndex((_, i) => !state.clozeFills[dr.id][i]);
            if (nextEmpty !== -1) clozeActiveSlot = nextEmpty;
            saveState();
            renderPracticeView();
          });
        });

        const chkBtn = document.getElementById("clozeCheckBtn");
        if (chkBtn) {
          chkBtn.addEventListener("click", () => {
            state.clozeChecked[dr.id] = true;
            const fills = state.clozeFills[dr.id] || [];
            if (dr.answers.every((a, i) => fills[i] === a)) {
              triggerCheerCelebration(null, chkBtn);
            }
            saveState();
            renderPracticeView();
          });
        }

        document.getElementById("clozeResetBtn").addEventListener("click", () => {
          delete state.clozeFills[dr.id];
          delete state.clozeChecked[dr.id];
          clozeActiveSlot = 0;
          saveState();
          renderPracticeView();
        });
        document.getElementById("clozePrevBtn").addEventListener("click", () => {
          state.clozeIndex = (state.clozeIndex - 1 + drills.length) % drills.length;
          clozeActiveSlot = 0;
          saveState();
          renderPracticeView();
        });
        document.getElementById("clozeNextBtn").addEventListener("click", () => {
          state.clozeIndex = (state.clozeIndex + 1) % drills.length;
          clozeActiveSlot = 0;
          saveState();
          renderPracticeView();
        });
      }
    } else if (state.practiceTab === "order") {
      const puzzles = window.ORDERING_PUZZLES || [];
      const pz = puzzles[state.orderIndex];
      if (pz) {
        container.querySelectorAll("[data-pick-idx]").forEach((btn) => {
          btn.addEventListener("click", () => {
            if (orderChecked[pz.id]) return;
            const idx = Number(btn.getAttribute("data-pick-idx"));
            const item = orderPools[pz.id].splice(idx, 1)[0];
            orderPicked[pz.id].push(item);
            renderPracticeView();
          });
        });
        container.querySelectorAll("[data-unpick-idx]").forEach((btn) => {
          btn.addEventListener("click", () => {
            if (orderChecked[pz.id]) return;
            const idx = Number(btn.getAttribute("data-unpick-idx"));
            const item = orderPicked[pz.id].splice(idx, 1)[0];
            orderPools[pz.id].push(item);
            renderPracticeView();
          });
        });
        const ordChk = document.getElementById("ordCheckBtn");
        if (ordChk) {
          ordChk.addEventListener("click", () => {
            orderChecked[pz.id] = true;
            if (orderPicked[pz.id].every((s, i) => s === pz.steps[i])) {
              triggerCheerCelebration(null, ordChk);
            }
            renderPracticeView();
          });
        }
        document.getElementById("ordResetBtn").addEventListener("click", () => {
          orderPools[pz.id] = shuffleArray(pz.steps);
          orderPicked[pz.id] = [];
          orderChecked[pz.id] = false;
          renderPracticeView();
        });
        document.getElementById("ordPrevBtn").addEventListener("click", () => {
          state.orderIndex = (state.orderIndex - 1 + puzzles.length) % puzzles.length;
          saveState();
          renderPracticeView();
        });
        document.getElementById("ordNextBtn").addEventListener("click", () => {
          state.orderIndex = (state.orderIndex + 1) % puzzles.length;
          saveState();
          renderPracticeView();
        });
      }
    } else {
      document.getElementById("mockHotOnlyChk").addEventListener("change", (e) => {
        state.mockMode = e.target.checked ? "hot" : "all";
        saveState();
      });

      document.getElementById("drawMockBtn").addEventListener("click", () => {
        const essays = window.MOCK_ESSAYS || [];
        let pool1 = essays.filter((e) => e.part === "Phần I");
        let pool2 = essays.filter((e) => e.part === "Phần II");
        if (state.mockMode === "hot") {
          pool1 = pool1.filter((e) => e.hot);
          pool2 = pool2.filter((e) => e.hot);
        }
        const pick1 = pool1[Math.floor(Math.random() * pool1.length)];
        const pick2 = pool2[Math.floor(Math.random() * pool2.length)];
        state.mockPair = [pick1.id, pick2.id];
        state.mockRevealed = {};
        saveState();
        renderPracticeView();
      });

      container.querySelectorAll("[data-rubric-key]").forEach((chk) => {
        chk.addEventListener("change", (e) => {
          state.mockChecked[e.target.getAttribute("data-rubric-key")] = e.target.checked;
          saveState();
        });
      });

      container.querySelectorAll("[data-reveal-id]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const id = btn.getAttribute("data-reveal-id");
          state.mockRevealed[id] = !state.mockRevealed[id];
          saveState();
          renderPracticeView();
        });
      });

      container.querySelectorAll("[data-open-topic]").forEach((btn) => {
        btn.addEventListener("click", () => {
          window.appNav("notes", btn.getAttribute("data-open-topic"));
        });
      });
    }
  }

  // Render View 5: Rapid Cheat Sheet
  function renderCheatSheetView() {
    const container = document.getElementById("cheatsheetContainer");
    const cs = window.CHEAT_SHEET || { numbers: [], keywords: [], culturalTraps: [] };

    container.innerHTML = `
      <div class="section-header-banner">
        <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px;">
          <div>
            <h2>⚡ Bảng Tổng hợp Cấp tốc 15 phút trước giờ thi</h2>
            <p>Toàn bộ con số, thuật ngữ tiếng Anh, quy trình và bẫy văn hóa dễ mất điểm nhất trong đề cương 66 trang.</p>
          </div>
          <button class="btn btn-soft" onclick="window.print()">🖨️ In / Xuất PDF bảng ôn</button>
        </div>
      </div>

      <div class="cheat-grid">
        <div class="cheat-card">
          <h3>🔢 Con số &amp; Mốc thời gian bắt buộc nhớ</h3>
          ${cs.numbers
            .map(
              (n) => `
              <div class="stat-row">
                <span>${escapeHtml(n.label)}</span>
                <span class="stat-val">${escapeHtml(n.val)}</span>
              </div>
            `
            )
            .join("")}
        </div>

        <div class="cheat-card">
          <h3>🔑 Thuật ngữ &amp; Khái niệm hay bị hỏi</h3>
          ${cs.keywords
            .map(
              (k) => `
              <div style="padding:7px 0;border-bottom:1px dashed var(--border);font-size:13.5px;">
                <strong style="color:var(--primary);">${k.term}:</strong> ${k.desc}
              </div>
            `
            )
            .join("")}
        </div>

        <div class="cheat-card" style="grid-column: 1 / -1;">
          <h3>⚠️ Bẫy văn hóa 5 Quốc gia (Đọc lại trong 2 phút)</h3>
          <div class="culture-grid" style="margin-top:8px;">
            ${cs.culturalTraps
              .map(
                (t) => `
                <div class="case-card">
                  <h4 class="case-title">${escapeHtml(t.country)}</h4>
                  <p class="case-text">${escapeHtml(t.trap)}</p>
                </div>
              `
              )
              .join("")}
          </div>
        </div>
      </div>
    `;
  }

  // Search Modal
  function openSearch() {
    searchModal.hidden = false;
    searchInput.value = "";
    renderSearchResults("");
    setTimeout(() => searchInput.focus(), 20);
  }

  function closeSearch() {
    searchModal.hidden = true;
  }

  function renderSearchResults(query) {
    const q = query.trim().toLowerCase();
    const results = [];

    ALL_TOPICS.forEach((t) => {
      const cleanTldr = stripHtml(t.tldr);
      const cleanMnemonic = stripHtml(t.mnemonic || "");
      const fullText = [t.title, cleanTldr, cleanMnemonic, ...t.sections.map((s) => s.title + " " + stripHtml(s.html))].join(" ");
      const idx = fullText.toLowerCase().indexOf(q);
      if (!q || idx !== -1) {
        let snippet = cleanTldr;
        if (q && idx !== -1) {
          const start = Math.max(0, idx - 45);
          const end = Math.min(fullText.length, idx + q.length + 95);
          const raw = (start > 0 ? "..." : "") + fullText.slice(start, end) + (end < fullText.length ? "..." : "");
          const safe = escapeHtml(raw);
          const re = new RegExp(`(${q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")})`, "gi");
          snippet = safe.replace(re, "<mark>$1</mark>");
        } else {
          snippet = escapeHtml(snippet);
        }
        results.push({
          mode: "notes",
          id: t.id,
          title: `${t.part} • ${t.number}: ${t.title}`,
          snippet
        });
      }
    });

    (window.CULTURE_MATRIX || []).forEach((c) => {
      const full = `${c.name} ${c.goal} ${c.approach} ${c.greeting} ${c.commAndNonVerbal} ${c.timeAndPlace} ${c.attireAndCard} ${c.giftsAndTaboos} ${c.tacticsAndTips}`;
      if (q && full.toLowerCase().includes(q)) {
        results.push({
          mode: "cultures",
          countryId: c.id,
          title: `${c.flag} Văn hóa đàm phán ${c.name}`,
          snippet: escapeHtml(c.tacticsAndTips.slice(0, 140) + "...")
        });
      }
    });

    if (!results.length) {
      searchResults.innerHTML = `<p style="padding:16px;text-align:center;color:var(--text-muted);">Không tìm thấy kết quả phù hợp cho "${escapeHtml(query)}".</p>`;
      return;
    }

    searchResults.innerHTML = results
      .slice(0, 16)
      .map(
        (r, i) => `
        <button class="search-result-item" data-res-idx="${i}">
          <span class="search-result-title">${escapeHtml(r.title)}</span>
          <span class="search-result-snippet">${r.snippet}</span>
        </button>
      `
      )
      .join("");

    searchResults.querySelectorAll(".search-result-item").forEach((btn) => {
      btn.addEventListener("click", () => {
        const r = results[Number(btn.getAttribute("data-res-idx"))];
        closeSearch();
        if (r.mode === "notes") {
          window.appNav("notes", r.id);
        } else if (r.mode === "cultures") {
          state.cultureMainTab = "matrix";
          state.cultureSubmode = "single";
          state.cultureSingle = r.countryId;
          window.appNav("cultures");
        }
      });
    });
  }

  // Cheer Engine, Floating Hearts, Lightbox & Gallery View
  function getCheerData() {
    return window.CHEER_DATA || { photos: [], quotes: [], milestones: [] };
  }

  function spawnHeartsBurst(originEl, count = 8) {
    const layer = document.getElementById("heartsLayer");
    if (!layer) return;
    const hearts = ["💖", "💗", "💓", "💕", "🌸", "✨"];
    let baseX = window.innerWidth * 0.5;
    let baseY = window.innerHeight * 0.6;
    if (originEl && originEl.getBoundingClientRect) {
      const rect = originEl.getBoundingClientRect();
      baseX = rect.left + rect.width / 2;
      baseY = rect.top + rect.height / 2;
    }
    for (let i = 0; i < count; i++) {
      const el = document.createElement("span");
      el.className = "floating-heart";
      el.textContent = hearts[Math.floor(Math.random() * hearts.length)];
      el.style.left = `${Math.max(16, Math.min(window.innerWidth - 36, baseX + (Math.random() - 0.5) * 140))}px`;
      el.style.top = `${Math.max(40, Math.min(window.innerHeight - 40, baseY + (Math.random() - 0.5) * 40))}px`;
      el.style.animationDelay = `${i * 0.06}s`;
      layer.appendChild(el);
      setTimeout(() => el.remove(), 2000);
    }
  }

  function showCheerToast(customMsg, originEl) {
    const { photos, quotes } = getCheerData();
    const toast = document.getElementById("cheerToast");
    if (!toast || !photos.length) return;
    const p = photos[state.cheerPhotoIdx % photos.length];
    const msg = customMsg || (quotes.length ? quotes[state.cheerQuoteIdx % quotes.length] : "");

    spawnHeartsBurst(originEl || toast, 9);
    if (!msg) {
      toast.hidden = true;
      return;
    }

    toast.innerHTML = `
      <div class="cheer-toast-thumb">
        <img src="${escapeHtml(p.src)}" alt="Ảnh" class="${escapeHtml(p.crop || "")}" />
      </div>
      <div class="cheer-toast-text">${escapeHtml(msg)}</div>
    `;
    toast.hidden = false;

    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toast.hidden = true;
    }, 3400);
  }

  function triggerCheerCelebration(customMsg, originEl) {
    const { photos, quotes } = getCheerData();
    state.heartsCount = (state.heartsCount || 0) + 1;
    if (photos.length) state.cheerPhotoIdx = (state.cheerPhotoIdx + 1) % photos.length;
    if (quotes.length) state.cheerQuoteIdx = (state.cheerQuoteIdx + 1) % quotes.length;
    saveState();
    renderCheerChrome();
    if (state.mode === "cheer") {
      const pill = document.getElementById("albumHeartsPill");
      if (pill) pill.textContent = `💗 ${state.heartsCount || 0} tim`;
    }
    showCheerToast(customMsg, originEl);
  }

  function openPhotoLightbox(idx) {
    const { photos } = getCheerData();
    if (!photos.length) return;
    lightboxIdx = ((idx % photos.length) + photos.length) % photos.length;
    const p = photos[lightboxIdx];
    const modal = document.getElementById("photoModal");
    document.getElementById("photoModalImg").src = p.src;
    document.getElementById("photoModalImg").alt = `Ảnh ${lightboxIdx + 1}`;
    modal.hidden = false;
  }

  function closePhotoLightbox() {
    document.getElementById("photoModal").hidden = true;
  }

  function formatPomo(sec) {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }

  function playPomoChime() {
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      const ctx = new Ctx();
      [523.25, 659.25].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(0.08, ctx.currentTime + i * 0.18);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + i * 0.18 + 0.35);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(ctx.currentTime + i * 0.18);
        osc.stop(ctx.currentTime + i * 0.18 + 0.38);
      });
    } catch {
      // Ignore audio restrictions
    }
  }

  function updatePomoUI() {
    const timeEl = document.getElementById("pomoTimeDisplay");
    const toggleEl = document.getElementById("pomoToggleBtn");
    const switchEl = document.getElementById("pomoSwitchBtn");
    if (timeEl) timeEl.textContent = formatPomo(pomoSeconds);
    if (toggleEl) {
      toggleEl.textContent = pomoInterval ? "⏸" : "▶";
      toggleEl.classList.toggle("active", !!pomoInterval);
      toggleEl.title = pomoInterval ? "Tạm dừng" : "Bắt đầu đếm";
    }
    if (switchEl) {
      switchEl.textContent = pomoMode === "focus" ? "25p" : "5p";
      switchEl.title = pomoMode === "focus" ? "Đang ở chế độ Học 25p (bấm để đổi Nghỉ 5p)" : "Đang ở chế độ Nghỉ 5p (bấm để đổi Học 25p)";
    }
  }

  function togglePomoTimer() {
    if (pomoInterval) {
      clearInterval(pomoInterval);
      pomoInterval = null;
      updatePomoUI();
      return;
    }
    pomoInterval = setInterval(() => {
      pomoSeconds--;
      if (pomoSeconds <= 0) {
        clearInterval(pomoInterval);
        pomoInterval = null;
        playPomoChime();
        spawnHeartsBurst(document.getElementById("pomoTimeDisplay"), 12);
        pomoMode = pomoMode === "focus" ? "break" : "focus";
        pomoSeconds = pomoMode === "focus" ? 25 * 60 : 5 * 60;
      }
      updatePomoUI();
    }, 1000);
    updatePomoUI();
  }

  function renderCheerChrome() {
    const { photos, quotes } = getCheerData();
    if (!photos.length) return;
    const p = photos[state.cheerPhotoIdx % photos.length];
    const done = state.doneTopics.filter((id) => ALL_TOPICS.some((t) => t.id === id)).length;

    const hasCustomQuote = quotes.length > 0;
    const stageMsg = hasCustomQuote
      ? quotes[state.cheerQuoteIdx % quotes.length]
      : `Tiến độ ôn tập: ${done}/${ALL_TOPICS.length} chuyên đề`;

    const sideImg = document.getElementById("sidebarCheerImg");
    const sideQuote = document.getElementById("sidebarCheerQuote");
    if (sideImg) {
      sideImg.src = p.src;
      sideImg.className = p.crop || "";
    }
    if (sideQuote) {
      sideQuote.textContent = hasCustomQuote ? stageMsg : "Xem 8 ảnh • Đổi ảnh";
    }

    const banner = document.getElementById("topCheerBanner");
    if (banner) {
      banner.innerHTML = `
        <div class="cheer-banner-left">
          <div class="cheer-banner-thumb" id="bannerThumbBtn" title="Bấm phóng to ảnh">
            <img src="${escapeHtml(p.src)}" alt="Ảnh" class="${escapeHtml(p.crop || "")}" />
          </div>
          <div>
            <div class="cheer-banner-title">🌸 Ôn tập Đàm phán TMQT • ${state.heartsCount || 0} tim 💗</div>
            <div class="cheer-banner-msg">${escapeHtml(stageMsg)}</div>
          </div>
        </div>
        <div class="cheer-banner-actions">
          <div class="pomo-pill">
            <span title="Đồng hồ tập trung Pomodoro">🍅</span>
            <span id="pomoTimeDisplay" class="pomo-time">${formatPomo(pomoSeconds)}</span>
            <button type="button" id="pomoToggleBtn" class="pomo-btn" title="Bắt đầu / Tạm dừng">${pomoInterval ? "⏸" : "▶"}</button>
            <button type="button" id="pomoSwitchBtn" class="pomo-btn">${pomoMode === "focus" ? "25p" : "5p"}</button>
            <button type="button" id="pomoResetBtn" class="pomo-btn" title="Đặt lại">↺</button>
          </div>
          <button class="btn btn-primary btn-sm" id="bannerCheerBtn">💗 Thả tim &amp; Đổi ảnh</button>
          <button class="btn btn-soft btn-sm" id="bannerGalleryBtn">📸 Xem album ảnh</button>
        </div>
      `;
      updatePomoUI();
      document.getElementById("pomoToggleBtn").addEventListener("click", togglePomoTimer);
      document.getElementById("pomoSwitchBtn").addEventListener("click", () => {
        if (pomoInterval) {
          clearInterval(pomoInterval);
          pomoInterval = null;
        }
        pomoMode = pomoMode === "focus" ? "break" : "focus";
        pomoSeconds = pomoMode === "focus" ? 25 * 60 : 5 * 60;
        updatePomoUI();
      });
      document.getElementById("pomoResetBtn").addEventListener("click", () => {
        if (pomoInterval) {
          clearInterval(pomoInterval);
          pomoInterval = null;
        }
        pomoSeconds = pomoMode === "focus" ? 25 * 60 : 5 * 60;
        updatePomoUI();
      });
      document.getElementById("bannerThumbBtn").addEventListener("click", () => {
        openPhotoLightbox(state.cheerPhotoIdx % photos.length);
      });
      document.getElementById("bannerCheerBtn").addEventListener("click", (e) => {
        triggerCheerCelebration(null, e.currentTarget);
      });
      document.getElementById("bannerGalleryBtn").addEventListener("click", () => {
        window.appNav("cheer");
      });
    }
  }

  function renderCheerView() {
    const container = document.getElementById("cheerContainer");
    const { photos, milestones } = getCheerData();
    const done = state.doneTopics.filter((id) => ALL_TOPICS.some((t) => t.id === id)).length;

    const milestonesHtml = milestones.length
      ? `
      <div class="section-card">
        <h3 class="section-card-title" style="margin-bottom:4px;">🎁 Mốc Động Lực</h3>
        <div class="milestone-grid">
          ${milestones
            .map((m) => {
              const unlocked = done >= m.count;
              return `
                <div class="milestone-card ${unlocked ? "unlocked" : "locked"}">
                  <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
                    <span style="font-size:20px;">${m.icon}</span>
                    <span class="badge ${unlocked ? "badge-part" : "badge-page"}">
                      ${unlocked ? "✓ Đã mở khóa" : `Cần ${m.count} chuyên đề`}
                    </span>
                  </div>
                  <div style="font-weight:800;font-size:14.5px;margin-bottom:4px;">${escapeHtml(m.title)}</div>
                  <div style="font-size:13px;color:var(--text-secondary);">
                    ${unlocked ? escapeHtml(m.reward) : `Hoàn thành ${m.count} chuyên đề để mở`}
                  </div>
                </div>
              `;
            })
            .join("")}
        </div>
      </div>
    `
      : "";

    container.innerHTML = `
      <div class="cheer-hero">
        <div>
          <h2 style="margin:0 0 6px;">🌸 Album Ảnh 💖</h2>
          <p style="margin:0;color:var(--text-secondary);font-size:14px;">
            Bấm vào ảnh để phóng to xem rõ hơn.
          </p>
        </div>
        <div class="cheer-stats">
          <span id="albumHeartsPill" class="cheer-pill">💗 ${state.heartsCount || 0} tim</span>
          <span class="cheer-pill">📚 ${done}/${ALL_TOPICS.length} chuyên đề</span>
          <button class="btn btn-primary" id="galleryHeartBtn">💖 Thả tim</button>
        </div>
      </div>

      <div class="polaroid-grid">
        ${photos
          .map(
            (p, idx) => `
          <div class="polaroid-card" data-photo-idx="${idx}">
            <div class="polaroid-frame">
              <img src="${escapeHtml(p.src)}" alt="Ảnh ${idx + 1}" class="${escapeHtml(p.crop || "")}" loading="lazy" />
            </div>
          </div>
        `
          )
          .join("")}
      </div>

      ${milestonesHtml}
    `;

    document.getElementById("galleryHeartBtn").addEventListener("click", (e) => {
      triggerCheerCelebration(null, e.currentTarget);
      renderCheerView();
    });

    container.querySelectorAll(".polaroid-card").forEach((card) => {
      card.addEventListener("click", () => {
        openPhotoLightbox(Number(card.getAttribute("data-photo-idx")));
      });
    });
  }

  function renderAll() {
    applyTheme();
    renderProgress();
    renderModeTabs();
    renderToc();
    renderCheerChrome();

    if (state.mode === "notes") renderNotesView();
    else if (state.mode === "mindmap") renderMindmapView();
    else if (state.mode === "cultures") renderCulturesView();
    else if (state.mode === "flashcards") renderFlashcardsView();
    else if (state.mode === "practice") renderPracticeView();
    else if (state.mode === "cheatsheet") renderCheatSheetView();
    else if (state.mode === "cheer") renderCheerView();
  }

  // Event Listeners
  document.getElementById("themeToggleBtn").addEventListener("click", toggleTheme);
  document.getElementById("mobileThemeBtn").addEventListener("click", toggleTheme);
  document.getElementById("menuToggleBtn").addEventListener("click", () => toggleDrawer());
  sidebarBackdrop.addEventListener("click", () => toggleDrawer(false));

  document.getElementById("openSearchBtn").addEventListener("click", openSearch);
  document.getElementById("mobileSearchBtn").addEventListener("click", openSearch);
  document.getElementById("closeSearchBtn").addEventListener("click", closeSearch);
  searchModal.addEventListener("click", (e) => {
    if (e.target === searchModal) closeSearch();
  });
  searchInput.addEventListener("input", (e) => renderSearchResults(e.target.value));

  document.querySelectorAll("[data-toc-filter]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.tocFilter = btn.getAttribute("data-toc-filter");
      saveState();
      renderToc();
    });
  });

  document.getElementById("resetProgressBtn").addEventListener("click", () => {
    state.doneTopics = [];
    saveState();
    renderProgress();
    renderToc();
    renderCheerChrome();
    if (state.mode === "notes") renderNotesView();
    else if (state.mode === "cheer") renderCheerView();
  });

  document.getElementById("mobileCheerBtn").addEventListener("click", (e) => {
    triggerCheerCelebration(null, e.currentTarget);
  });

  document.getElementById("closePhotoBtn").addEventListener("click", closePhotoLightbox);
  document.getElementById("photoModal").addEventListener("click", (e) => {
    if (e.target.id === "photoModal") closePhotoLightbox();
  });
  document.getElementById("photoPrevBtn").addEventListener("click", () => openPhotoLightbox(lightboxIdx - 1));
  document.getElementById("photoNextBtn").addEventListener("click", () => openPhotoLightbox(lightboxIdx + 1));
  document.getElementById("photoHeartBtn").addEventListener("click", (e) => {
    triggerCheerCelebration(null, e.currentTarget);
  });

  document.querySelectorAll(".mode-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      window.appNav(btn.getAttribute("data-mode"));
      toggleDrawer(false);
    });
  });

  // Global keyboard shortcuts
  document.addEventListener("keydown", (e) => {
    const photoModal = document.getElementById("photoModal");
    if (e.key === "Escape" && photoModal && !photoModal.hidden) {
      closePhotoLightbox();
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
      e.preventDefault();
      if (searchModal.hidden) openSearch();
      else closeSearch();
      return;
    }
    if (e.key === "Escape" && !searchModal.hidden) {
      closeSearch();
      return;
    }
    if (!searchModal.hidden) return;

    if (e.key === "/" && document.activeElement.tagName !== "INPUT" && document.activeElement.tagName !== "TEXTAREA") {
      e.preventDefault();
      openSearch();
      return;
    }

    if (state.mode === "flashcards") {
      const list = getFilteredCards();
      if (!list.length) return;
      if (e.code === "Space" && document.activeElement.tagName !== "BUTTON") {
        e.preventDefault();
        fcFlipped = !fcFlipped;
        const el = document.getElementById("flashcardEl");
        if (el) el.classList.toggle("flipped", fcFlipped);
      } else if (e.key === "ArrowRight") {
        state.fcIndex = (state.fcIndex + 1) % list.length;
        fcFlipped = false;
        saveState();
        renderFlashcardsView();
      } else if (e.key === "ArrowLeft") {
        state.fcIndex = (state.fcIndex - 1 + list.length) % list.length;
        fcFlipped = false;
        saveState();
        renderFlashcardsView();
      }
    }
  });

  // Boot
  renderAll();
})();
