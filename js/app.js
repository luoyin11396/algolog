/* ==========================================================================
   AlgoLog · 界面与交互
   ========================================================================== */
(function () {
  'use strict';

  var Storage = window.AlgoLogStorage;
  if (!Storage) {
    console.error('AlgoLogStorage 未加载，请检查 js/storage.js。');
    return;
  }

  var URL_PATTERN = /^https?:\/\/\S+$/i;
  var MAX_IMPORT_BYTES = 5 * 1024 * 1024;

  var els = {
    formPanel: document.getElementById('formPanel'),
    recordForm: document.getElementById('recordForm'),
    formTitle: document.getElementById('formTitle'),
    formHint: document.getElementById('formHint'),
    editBadge: document.getElementById('editBadge'),
    recordTitle: document.getElementById('recordTitle'),
    recordUrl: document.getElementById('recordUrl'),
    recordDifficulty: document.getElementById('recordDifficulty'),
    recordStatus: document.getElementById('recordStatus'),
    recordDate: document.getElementById('recordDate'),
    recordTags: document.getElementById('recordTags'),
    recordNotes: document.getElementById('recordNotes'),
    submitButton: document.getElementById('submitButton'),
    cancelEditButton: document.getElementById('cancelEditButton'),
    formError: document.getElementById('formError'),
    themeToggle: document.getElementById('themeToggle'),
    themeLabel: document.getElementById('themeLabel'),
    statTotal: document.getElementById('statTotal'),
    statMastered: document.getElementById('statMastered'),
    statRate: document.getElementById('statRate'),
    difficultyBreakdown: document.getElementById('difficultyBreakdown'),
    listSummary: document.getElementById('listSummary'),
    searchInput: document.getElementById('searchInput'),
    filterDifficulty: document.getElementById('filterDifficulty'),
    filterStatus: document.getElementById('filterStatus'),
    sortSelect: document.getElementById('sortSelect'),
    recordList: document.getElementById('recordList'),
    importInput: document.getElementById('importInput'),
    importButton: document.getElementById('importButton'),
    exportJsonButton: document.getElementById('exportJsonButton'),
    exportMarkdownButton: document.getElementById('exportMarkdownButton'),
    toast: document.getElementById('toast')
  };

  var records = [];
  var editingId = null;
  var toastTimer = null;

  /* ---------- 初始化 ---------- */

  function init() {
    records = Storage.loadRecords();
    initTheme();
    els.recordDate.value = Storage.todayString();
    bindEvents();
    updateFormMode();
    renderAll();

    if (!Storage.isStorageAvailable()) {
      showToast('浏览器本地存储不可用，刷新后数据会丢失', 'error', 4000);
    }
  }

  function bindEvents() {
    els.recordForm.addEventListener('submit', handleSubmit);
    els.recordForm.addEventListener('input', function () {
      if (!els.formError.hidden) setFormError('');
    });
    els.recordForm.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && editingId) {
        event.preventDefault();
        cancelEdit();
      }
    });
    els.cancelEditButton.addEventListener('click', cancelEdit);

    els.recordList.addEventListener('click', handleListClick);

    els.searchInput.addEventListener('input', renderList);
    els.filterDifficulty.addEventListener('change', renderList);
    els.filterStatus.addEventListener('change', renderList);
    els.sortSelect.addEventListener('change', renderList);

    els.themeToggle.addEventListener('click', toggleTheme);
    els.importButton.addEventListener('click', function () {
      els.importInput.click();
    });
    els.importInput.addEventListener('change', handleImportFile);
    els.exportJsonButton.addEventListener('click', exportJson);
    els.exportMarkdownButton.addEventListener('click', exportMarkdown);
  }

  /* ---------- 主题 ---------- */

  function initTheme() {
    var stored = Storage.loadTheme();
    var systemDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    applyTheme(stored || (systemDark ? 'dark' : 'light'), false);
  }

  function applyTheme(theme, persist) {
    var nextTheme = theme === 'dark' ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', nextTheme);

    els.themeLabel.textContent = nextTheme === 'dark' ? '浅色模式' : '深色模式';
    els.themeToggle.setAttribute('aria-label', nextTheme === 'dark' ? '切换到浅色模式' : '切换到深色模式');

    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute('content', nextTheme === 'dark' ? '#111113' : '#FAFAF9');
    }

    if (persist && !Storage.saveTheme(nextTheme)) {
      showToast('主题偏好保存失败', 'error');
    }
  }

  function toggleTheme() {
    var current = document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
    applyTheme(current === 'dark' ? 'light' : 'dark', true);
  }

  /* ---------- 表单与编辑 ---------- */

  function handleSubmit(event) {
    event.preventDefault();
    setFormError('');

    var title = els.recordTitle.value.trim();
    var url = els.recordUrl.value.trim();
    var difficulty = els.recordDifficulty.value;
    var status = els.recordStatus.value;
    var date = els.recordDate.value;
    var tags = Storage.parseTags(els.recordTags.value);
    var notes = els.recordNotes.value.trim();

    if (!title) {
      setFormError('请填写题名。');
      els.recordTitle.focus();
      return;
    }

    if (url && !URL_PATTERN.test(url)) {
      setFormError('题目链接需要以 http:// 或 https:// 开头。');
      els.recordUrl.focus();
      return;
    }

    if (!date) {
      setFormError('请选择日期。');
      els.recordDate.focus();
      return;
    }

    if (Storage.DIFFICULTIES.indexOf(difficulty) === -1) difficulty = Storage.DEFAULT_DIFFICULTY;
    if (Storage.STATUSES.indexOf(status) === -1) status = Storage.DEFAULT_STATUS;

    var wasEditing = Boolean(editingId);

    if (wasEditing) {
      var index = records.findIndex(function (record) {
        return record.id === editingId;
      });

      if (index === -1) {
        editingId = null;
        updateFormMode();
        setFormError('要编辑的记录不存在，已取消编辑。');
        return;
      }

      records[index] = {
        id: records[index].id,
        title: title,
        url: url,
        difficulty: difficulty,
        status: status,
        tags: tags,
        date: date,
        notes: notes
      };
    } else {
      records.push({
        id: createUniqueId(),
        title: title,
        url: url,
        difficulty: difficulty,
        status: status,
        tags: tags,
        date: date,
        notes: notes
      });
    }

    var saved = persistRecords();
    resetForm();
    renderAll();
    els.recordTitle.focus();
    if (saved) showToast(wasEditing ? '已保存修改' : '已添加记录');
  }

  function startEdit(id) {
    var record = findRecord(id);
    if (!record) return;

    editingId = id;
    els.recordTitle.value = record.title;
    els.recordUrl.value = record.url;
    els.recordDifficulty.value = record.difficulty;
    els.recordStatus.value = record.status;
    els.recordDate.value = record.date;
    els.recordTags.value = record.tags.join(', ');
    els.recordNotes.value = record.notes;

    setFormError('');
    updateFormMode();
    scrollToForm();
  }

  function cancelEdit() {
    resetForm({ focus: true });
  }

  function resetForm(options) {
    els.recordForm.reset();
    els.recordDate.value = Storage.todayString();
    setFormError('');
    editingId = null;
    updateFormMode();

    if (options && options.focus) {
      els.recordTitle.focus();
    }
  }

  function updateFormMode() {
    var isEditing = Boolean(editingId);
    els.formPanel.classList.toggle('is-editing', isEditing);
    els.formTitle.textContent = isEditing ? '编辑记录' : '添加记录';
    els.formHint.textContent = isEditing ? '修改后点击“保存修改”' : '必填：题名和日期';
    els.submitButton.textContent = isEditing ? '保存修改' : '添加记录';
    els.cancelEditButton.hidden = !isEditing;
    els.editBadge.hidden = !isEditing;
  }

  function setFormError(message) {
    if (message) {
      els.formError.textContent = message;
      els.formError.hidden = false;
    } else {
      els.formError.textContent = '';
      els.formError.hidden = true;
    }
  }

  function scrollToForm() {
    var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (els.formPanel.scrollIntoView) {
      els.formPanel.scrollIntoView({
        behavior: reduceMotion ? 'auto' : 'smooth',
        block: 'start'
      });
    }
    els.recordTitle.focus({ preventScroll: true });
  }

  /* ---------- 记录操作 ---------- */

  function handleListClick(event) {
    var target = event.target;
    if (!target || typeof target.closest !== 'function') return;

    var button = target.closest('button[data-action]');
    if (!button) return;

    var action = button.getAttribute('data-action');
    if (action === 'clear-filters') {
      clearFilters({ focus: true });
      return;
    }

    var id = button.getAttribute('data-id');
    if (action === 'edit') {
      startEdit(id);
    } else if (action === 'delete') {
      deleteRecord(id);
    }
  }

  function clearFilters(options) {
    els.searchInput.value = '';
    els.filterDifficulty.value = '全部';
    els.filterStatus.value = '全部';
    renderList();
    if (options && options.focus) {
      els.searchInput.focus();
    }
  }

  function deleteRecord(id) {
    var record = findRecord(id);
    if (!record) return;

    if (!window.confirm('删除「' + record.title + '」这条记录？删除后无法恢复。')) {
      return;
    }

    records = records.filter(function (item) {
      return item.id !== id;
    });

    if (editingId === id) {
      resetForm();
    }

    var saved = persistRecords();
    renderAll();
    if (saved) showToast('已删除记录');
  }

  function findRecord(id) {
    return records.find(function (record) {
      return record.id === id;
    });
  }

  function createUniqueId() {
    var id = Storage.generateId();
    while (findRecord(id)) {
      id = Storage.generateId();
    }
    return id;
  }

  function persistRecords() {
    var ok = Storage.saveRecords(records);
    if (!ok) {
      showToast('本地保存失败：浏览器存储不可用或已满', 'error', 4000);
    }
    return ok;
  }

  /* ---------- 筛选、排序、渲染 ---------- */

  function getFilterState() {
    var search = els.searchInput.value.trim().toLowerCase();
    var difficulty = els.filterDifficulty.value;
    var status = els.filterStatus.value;
    var sort = els.sortSelect.value;

    return {
      search: search,
      difficulty: difficulty,
      status: status,
      sort: sort,
      hasActiveFilters: Boolean(search) || difficulty !== '全部' || status !== '全部'
    };
  }

  function getVisibleRecords() {
    var state = getFilterState();

    var visible = records.filter(function (record) {
      if (state.difficulty !== '全部' && record.difficulty !== state.difficulty) return false;
      if (state.status !== '全部' && record.status !== state.status) return false;

      if (state.search) {
        var haystack = [
          record.title,
          record.tags.join(' '),
          record.notes,
          record.url
        ].join(' ').toLowerCase();
        if (haystack.indexOf(state.search) === -1) return false;
      }

      return true;
    });

    visible.sort(function (a, b) {
      if (state.sort === 'date-asc') {
        return a.date.localeCompare(b.date) || compareTitle(a, b);
      }
      if (state.sort === 'title-asc') {
        return compareTitle(a, b);
      }
      if (state.sort === 'title-desc') {
        return compareTitle(b, a);
      }
      return b.date.localeCompare(a.date) || compareTitle(a, b);
    });

    return { visible: visible, state: state };
  }

  function compareTitle(a, b) {
    return a.title.localeCompare(b.title, 'zh-CN', { sensitivity: 'base' }) || String(a.id).localeCompare(String(b.id));
  }

  function renderAll() {
    renderStats();
    renderList();
  }

  function renderStats() {
    var total = records.length;
    var mastered = records.filter(function (record) {
      return record.status === '已掌握';
    }).length;
    var rate = total ? Math.round((mastered / total) * 100) : 0;

    els.statTotal.textContent = String(total);
    els.statMastered.textContent = String(mastered);
    els.statRate.textContent = String(rate);

    var counts = { '简单': 0, '中等': 0, '困难': 0 };
    records.forEach(function (record) {
      if (Object.prototype.hasOwnProperty.call(counts, record.difficulty)) {
        counts[record.difficulty] += 1;
      }
    });

    els.difficultyBreakdown.textContent = '';

    Storage.DIFFICULTIES.forEach(function (difficulty) {
      var count = counts[difficulty];
      var percent = total ? Math.round((count / total) * 100) : 0;

      var row = makeElement('div', 'dist-row');
      var label = makeElement('span', 'dist-label', difficulty);
      var track = makeElement('span', 'dist-track');
      var fill = makeElement('span', 'dist-fill dist-fill--' + difficultyClass(difficulty));
      fill.style.width = percent + '%';
      fill.setAttribute('aria-hidden', 'true');
      track.appendChild(fill);
      var value = makeElement('span', 'dist-count', String(count));

      row.appendChild(label);
      row.appendChild(track);
      row.appendChild(value);
      els.difficultyBreakdown.appendChild(row);
    });
  }

  function renderList() {
    var result = getVisibleRecords();
    var visible = result.visible;
    var state = result.state;
    var total = records.length;

    if (total === 0) {
      els.listSummary.textContent = '共 0 条记录';
    } else if (state.hasActiveFilters) {
      els.listSummary.textContent = '显示 ' + visible.length + ' / ' + total + ' 条记录';
    } else {
      els.listSummary.textContent = '共 ' + total + ' 条记录';
    }

    els.recordList.textContent = '';

    if (total === 0) {
      els.recordList.appendChild(buildEmptyState(
        '还没有记录',
        '从上面的表单添加第一道题，记录下你的思路和复盘。'
      ));
      return;
    }

    if (visible.length === 0) {
      var emptyState = buildEmptyState('没有符合条件的记录', '试试清空搜索或筛选条件。');
      var clearButton = makeElement('button', 'secondary-button empty-action', '清空筛选');
      clearButton.type = 'button';
      clearButton.setAttribute('data-action', 'clear-filters');
      emptyState.appendChild(clearButton);
      els.recordList.appendChild(emptyState);
      return;
    }

    var fragment = document.createDocumentFragment();
    visible.forEach(function (record) {
      fragment.appendChild(buildRecordElement(record));
    });
    els.recordList.appendChild(fragment);
  }

  function buildEmptyState(title, hint) {
    var wrapper = makeElement('div', 'empty-state');
    wrapper.appendChild(makeElement('p', 'empty-title', title));
    wrapper.appendChild(makeElement('p', 'empty-hint', hint));
    return wrapper;
  }

  function buildRecordElement(record) {
    var article = makeElement('article', 'record');
    var top = makeElement('div', 'record-top');
    var titleWrap = makeElement('div', 'record-title-wrap');
    var heading = makeElement('h3', 'record-title');

    if (record.url) {
      var link = makeElement('a', null, record.title);
      link.href = record.url;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.title = '打开题目链接';
      heading.appendChild(link);
    } else {
      heading.textContent = record.title;
    }
    titleWrap.appendChild(heading);

    var meta = makeElement('div', 'record-meta');
    meta.appendChild(makeElement('span', 'badge badge--' + difficultyClass(record.difficulty), record.difficulty));
    meta.appendChild(makeElement('span', 'badge badge--' + statusClass(record.status), record.status));
    meta.appendChild(makeElement('span', 'record-date', record.date));
    titleWrap.appendChild(meta);

    if (record.tags.length) {
      var tagsWrap = makeElement('div', 'record-tags');
      record.tags.forEach(function (tag) {
        tagsWrap.appendChild(makeElement('span', 'tag', '#' + tag));
      });
      titleWrap.appendChild(tagsWrap);
    }

    if (record.notes) {
      titleWrap.appendChild(makeElement('p', 'record-notes', record.notes));
    }

    var actions = makeElement('div', 'record-actions');
    var editButton = makeElement('button', 'text-button', '编辑');
    editButton.type = 'button';
    editButton.setAttribute('data-action', 'edit');
    editButton.setAttribute('data-id', record.id);
    editButton.setAttribute('aria-label', '编辑：' + record.title);

    var deleteButton = makeElement('button', 'text-button text-button--danger', '删除');
    deleteButton.type = 'button';
    deleteButton.setAttribute('data-action', 'delete');
    deleteButton.setAttribute('data-id', record.id);
    deleteButton.setAttribute('aria-label', '删除：' + record.title);

    actions.appendChild(editButton);
    actions.appendChild(deleteButton);

    top.appendChild(titleWrap);
    top.appendChild(actions);
    article.appendChild(top);
    return article;
  }

  function makeElement(tag, className, text) {
    var element = document.createElement(tag);
    if (className) element.className = className;
    if (text !== undefined && text !== null) element.textContent = text;
    return element;
  }

  function difficultyClass(difficulty) {
    if (difficulty === '简单') return 'easy';
    if (difficulty === '困难') return 'hard';
    return 'medium';
  }

  function statusClass(status) {
    if (status === '在刷') return 'doing';
    if (status === '已掌握') return 'done';
    return 'todo';
  }

  /* ---------- 导入 / 导出 ---------- */

  function handleImportFile(event) {
    var input = event.target;
    var file = input.files && input.files[0];
    if (!file) return;

    if (file.size > MAX_IMPORT_BYTES) {
      showToast('文件太大，最大支持 5 MB', 'error', 4000);
      input.value = '';
      return;
    }

    readFileText(file, function (text) {
      processImport(text);
      input.value = '';
    }, function () {
      showToast('读取文件失败，请重试', 'error');
      input.value = '';
    });
  }

  function readFileText(file, done, fail) {
    if (typeof file.text === 'function') {
      file.text().then(done).catch(fail);
      return;
    }

    var reader = new FileReader();
    reader.onload = function () {
      done(String(reader.result || ''));
    };
    reader.onerror = function () {
      fail();
    };
    reader.readAsText(file, 'utf-8');
  }

  function processImport(text) {
    var result = Storage.parseRecordsJson(text);
    if (!result.ok) {
      showToast(result.error || '导入失败', 'error', 5000);
      return;
    }

    var incoming = result.records;
    var message = '将用导入的 ' + incoming.length + ' 条记录覆盖当前的 ' + records.length + ' 条记录，确定吗？';
    if (!window.confirm(message)) return;

    records = incoming;
    editingId = null;
    els.recordForm.reset();
    els.recordDate.value = Storage.todayString();
    setFormError('');
    updateFormMode();

    els.searchInput.value = '';
    els.filterDifficulty.value = '全部';
    els.filterStatus.value = '全部';

    var saved = persistRecords();
    renderAll();
    if (saved) showToast('已导入 ' + incoming.length + ' 条记录');
  }

  function exportJson() {
    if (!records.length) {
      showToast('还没有记录可导出');
      return;
    }

    downloadFile(
      'algolog-' + Storage.todayString() + '.json',
      Storage.serializeRecords(records),
      'application/json;charset=utf-8'
    );
    showToast('已导出 JSON 备份');
  }

  function exportMarkdown() {
    var result = getVisibleRecords();
    var visible = result.visible;

    if (!visible.length) {
      showToast('没有可导出的记录');
      return;
    }

    var lines = ['# AlgoLog 刷题记录', '', '> 导出时间：' + formatDateTime(new Date())];
    if (result.state.hasActiveFilters) {
      lines.push('> 导出范围：当前筛选结果（' + visible.length + ' 条）');
    }
    lines.push('');

    visible.forEach(function (record) {
      lines.push('## ' + record.title);
      lines.push('');
      lines.push('- 难度：' + record.difficulty);
      lines.push('- 状态：' + record.status);
      lines.push('- 日期：' + record.date);
      lines.push('- 链接：' + (record.url || '无'));
      lines.push('- 标签：' + (record.tags.length ? record.tags.join('、') : '无'));

      if (record.notes) {
        lines.push('');
        lines.push('**思路 / 复盘**');
        lines.push('');
        lines.push(record.notes);
      }

      lines.push('');
      lines.push('---');
      lines.push('');
    });

    downloadFile(
      'algolog-' + Storage.todayString() + '.md',
      lines.join('\n').trim() + '\n',
      'text/markdown;charset=utf-8'
    );
    showToast('已导出 Markdown');
  }

  function downloadFile(filename, content, mimeType) {
    var blob = new Blob([content], { type: mimeType });
    var url = URL.createObjectURL(blob);
    var link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(function () {
      URL.revokeObjectURL(url);
    }, 1000);
  }

  function formatDateTime(date) {
    return date.getFullYear() + '-' + pad2(date.getMonth() + 1) + '-' + pad2(date.getDate()) +
      ' ' + pad2(date.getHours()) + ':' + pad2(date.getMinutes());
  }

  function pad2(value) {
    return value < 10 ? '0' + value : String(value);
  }

  /* ---------- 提示条 ---------- */

  function showToast(message, type, duration) {
    if (!els.toast) return;

    if (toastTimer) {
      window.clearTimeout(toastTimer);
      toastTimer = null;
    }

    els.toast.textContent = message;
    els.toast.className = 'toast is-visible' + (type === 'error' ? ' toast--error' : '');

    toastTimer = window.setTimeout(function () {
      els.toast.classList.remove('is-visible');
      toastTimer = null;
    }, typeof duration === 'number' ? duration : 2600);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
