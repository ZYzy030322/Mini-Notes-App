(function () {
  'use strict';

  var STORAGE_KEY = 'mini-notes-data';

  // ── 宿主 / 独立模式 ───────────────────────────────────
  var anna = null;
  var hostReady = false;

  // ── 状态 ───────────────────────────────────────────────
  var notes = [];

  // ── DOM 引用 ───────────────────────────────────────────
  var noteInput = document.getElementById('note-input');
  var saveBtn = document.getElementById('save-btn');
  var summarizeBtn = document.getElementById('summarize-btn');
  var noteList = document.getElementById('note-list');
  var noteCount = document.getElementById('note-count');
  var emptyState = document.getElementById('empty-state');
  var summarySection = document.getElementById('summary-section');
  var summaryText = document.getElementById('summary-text');

  // ── 持久化 ─────────────────────────────────────────────
  function hostGet(key) {
    return anna.storage.get({ key: key }).then(function (res) {
      return res && res.value !== undefined ? res.value : null;
    });
  }

  function hostSet(key, value) {
    return anna.storage.set({ key: key, value: value });
  }

  function loadNotes() {
    if (hostReady) {
      return hostGet(STORAGE_KEY).then(function (raw) {
        try { notes = raw ? JSON.parse(raw) : []; } catch (e) { notes = []; }
      });
    }
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      notes = raw ? JSON.parse(raw) : [];
    } catch (e) {
      notes = [];
    }
    return Promise.resolve();
  }

  function persist() {
    var data = JSON.stringify(notes);
    if (hostReady) {
      return hostSet(STORAGE_KEY, data);
    }
    localStorage.setItem(STORAGE_KEY, data);
    return Promise.resolve();
  }

  // ── 渲染 ───────────────────────────────────────────────
  function render() {
    noteList.innerHTML = '';

    if (notes.length === 0) {
      emptyState.classList.remove('hidden');
    } else {
      emptyState.classList.add('hidden');
      notes.forEach(function (note, i) {
        var li = document.createElement('li');
        li.className = 'note-item';
        li.innerHTML =
          '<span class="note-item-index">' + (i + 1) + '</span>' +
          '<span class="note-item-content">' + escapeHtml(note.content) + '</span>' +
          '<button class="btn btn-danger note-item-delete" data-index="' + i + '">删除</button>';
        noteList.appendChild(li);
      });
    }

    noteCount.textContent = notes.length + ' 条笔记';
  }

  // ── 操作 ───────────────────────────────────────────────
  function addNote() {
    var text = noteInput.value.trim();
    if (!text) return;

    notes.push({ content: text, createdAt: Date.now() });

    noteInput.value = '';
    saveBtn.disabled = true;
    persist().then(render).then(function () { noteInput.focus(); });
  }

  function deleteNote(index) {
    notes.splice(index, 1);
    persist().then(render);
  }

  // ── 总结 ───────────────────────────────────────────────
  function summarize() {
    if (!hostReady) {
      summarySection.classList.remove('hidden');
      summaryText.textContent = '（总结工具仅在宿主环境下可用）';
      return;
    }

    summarySection.classList.remove('hidden');
    summaryText.textContent = '分析中…';

    var noteContents = notes.map(function (n) { return n.content; });

    anna.tools.invoke({
      tool_id: 'summarize-tool',
      method: 'invoke',
      args: { notes: noteContents }
    }).then(function (result) {
      if (result && result.success && result.data) {
        summaryText.textContent = result.data.summary;
      } else if (result && result.error) {
        summaryText.textContent = '总结失败：' + result.error;
      } else {
        summaryText.textContent = '总结失败：未知返回格式';
      }
    }).catch(function (e) {
      summaryText.textContent = '总结失败：' + (e && e.message || e);
    });
  }

  // ── 事件绑定 ───────────────────────────────────────────
  noteInput.addEventListener('input', function () {
    saveBtn.disabled = noteInput.value.trim() === '';
  });

  noteInput.addEventListener('keydown', function (e) {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      addNote();
    }
  });

  saveBtn.addEventListener('click', addNote);
  summarizeBtn.addEventListener('click', summarize);

  noteList.addEventListener('click', function (e) {
    if (e.target.classList.contains('note-item-delete')) {
      var index = parseInt(e.target.getAttribute('data-index'), 10);
      deleteNote(index);
    }
  });

  // ── 工具 ───────────────────────────────────────────────
  function escapeHtml(text) {
    var div = document.createElement('div');
    div.appendChild(document.createTextNode(text));
    return div.innerHTML;
  }

  // ── 启动 ───────────────────────────────────────────────
  function startStandalone() {
    return loadNotes().then(function () {
      render();
    });
  }

  function startHost() {
    return AnnaAppRuntime.connect().then(function (runtime) {
      anna = runtime;
      hostReady = true;
      return anna.window.set_title({ title: 'Mini Notes' });
    }).then(function () {
      return loadNotes();
    }).then(function () {
      render();
      return anna.window.ready();
    }).catch(function (e) {
      // 宿主 SDK 加载了但 connect 失败 → 回退到独立模式
      hostReady = false;
      console.warn('[Mini Notes] Host connect failed, using standalone mode:', e);
      return startStandalone();
    });
  }

  // 判断是否在宿主环境中（SDK 是否已加载）
  if (typeof AnnaAppRuntime !== 'undefined') {
    startHost();
  } else {
    startStandalone();
  }
})();
