/* ==========================================================================
   AlgoLog · 数据层
   - localStorage 读写
   - 记录校验与规范化
   - JSON 导入 / 导出
   ========================================================================== */
(function (root, factory) {
  'use strict';

  var api = factory(root);

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.AlgoLogStorage = api;
  }
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this), function (root) {
  'use strict';

  var RECORDS_KEY = 'algolog.records.v1';
  var THEME_KEY = 'algolog.theme.v1';
  var DIFFICULTIES = ['简单', '中等', '困难'];
  var STATUSES = ['待刷', '在刷', '已掌握'];
  var DEFAULT_DIFFICULTY = '中等';
  var DEFAULT_STATUS = '待刷';
  var URL_PATTERN = /^https?:\/\/\S+$/i;
  var DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

  function getStorage() {
    try {
      return root && root.localStorage ? root.localStorage : null;
    } catch (error) {
      return null;
    }
  }

  function getItem(key) {
    var storage = getStorage();
    if (!storage) return null;
    try {
      return storage.getItem(key);
    } catch (error) {
      return null;
    }
  }

  function setItem(key, value) {
    var storage = getStorage();
    if (!storage) return false;
    try {
      storage.setItem(key, value);
      return true;
    } catch (error) {
      return false;
    }
  }

  function isStorageAvailable() {
    var storage = getStorage();
    if (!storage) return false;
    var testKey = '__algolog_test__';
    try {
      storage.setItem(testKey, '1');
      storage.removeItem(testKey);
      return true;
    } catch (error) {
      return false;
    }
  }

  function pad2(value) {
    return value < 10 ? '0' + value : String(value);
  }

  function todayString(date) {
    var current = date instanceof Date ? date : new Date();
    return current.getFullYear() + '-' + pad2(current.getMonth() + 1) + '-' + pad2(current.getDate());
  }

  function generateId() {
    try {
      if (root && root.crypto && typeof root.crypto.randomUUID === 'function') {
        return root.crypto.randomUUID();
      }
    } catch (error) {
      /* 继续使用下面的降级方案 */
    }
    return 'r-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
  }

  function isPlainObject(value) {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
  }

  function isValidDateString(value) {
    if (typeof value !== 'string' || !DATE_PATTERN.test(value)) return false;
    var parts = value.split('-').map(Number);
    var year = parts[0];
    var month = parts[1];
    var day = parts[2];
    if (month < 1 || month > 12 || day < 1 || day > 31) return false;
    var date = new Date(Date.UTC(year, month - 1, day));
    return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
  }

  function parseTags(value) {
    var source = [];
    if (Array.isArray(value)) {
      source = value;
    } else if (typeof value === 'string') {
      source = value.split(/[,，]/);
    }

    var seen = Object.create(null);
    var tags = [];
    source.forEach(function (item) {
      if (typeof item !== 'string') return;
      var tag = item.trim().replace(/^#+/, '').trim();
      if (!tag) return;
      var key = tag.toLowerCase();
      if (seen[key]) return;
      seen[key] = true;
      tags.push(tag);
    });
    return tags;
  }

  function normalizeRecord(raw) {
    if (!isPlainObject(raw)) return null;

    var title = typeof raw.title === 'string' ? raw.title.trim() : '';
    if (!title) return null;

    var url = typeof raw.url === 'string' ? raw.url.trim() : '';
    if (url && !URL_PATTERN.test(url)) url = '';

    var difficulty = DIFFICULTIES.indexOf(raw.difficulty) !== -1 ? raw.difficulty : DEFAULT_DIFFICULTY;
    var status = STATUSES.indexOf(raw.status) !== -1 ? raw.status : DEFAULT_STATUS;
    var date = typeof raw.date === 'string' && isValidDateString(raw.date.trim()) ? raw.date.trim() : todayString();
    var id = typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : generateId();

    return {
      id: id,
      title: title,
      url: url,
      difficulty: difficulty,
      status: status,
      tags: parseTags(raw.tags),
      date: date,
      notes: typeof raw.notes === 'string' ? raw.notes.trim() : ''
    };
  }

  function ensureUniqueIds(records) {
    var seen = Object.create(null);
    records.forEach(function (record) {
      var id = record.id;
      while (seen[id]) {
        id = generateId();
      }
      record.id = id;
      seen[id] = true;
    });
    return records;
  }

  function parseRecordsJson(text) {
    var source = typeof text === 'string' ? text.replace(/^\uFEFF/, '') : '';
    var parsed;

    try {
      parsed = JSON.parse(source);
    } catch (error) {
      return { ok: false, error: '文件不是有效的 JSON。' };
    }

    if (!Array.isArray(parsed)) {
      return { ok: false, error: 'JSON 顶层必须是一个记录数组。' };
    }

    var errors = [];
    var records = [];

    parsed.forEach(function (item, index) {
      var position = '第 ' + (index + 1) + ' 条记录';

      if (!isPlainObject(item)) {
        errors.push(position + '不是对象。');
        return;
      }

      var title = typeof item.title === 'string' ? item.title.trim() : '';
      if (!title) {
        errors.push(position + '缺少题名。');
        return;
      }

      if (item.url !== undefined && item.url !== null && item.url !== '' &&
        (typeof item.url !== 'string' || !URL_PATTERN.test(item.url.trim()))) {
        errors.push(position + '的链接需要以 http:// 或 https:// 开头。');
        return;
      }

      if (item.difficulty !== undefined && item.difficulty !== null && item.difficulty !== '' &&
        DIFFICULTIES.indexOf(item.difficulty) === -1) {
        errors.push(position + '的难度只能是简单、中等或困难。');
        return;
      }

      if (item.status !== undefined && item.status !== null && item.status !== '' &&
        STATUSES.indexOf(item.status) === -1) {
        errors.push(position + '的状态只能是待刷、在刷或已掌握。');
        return;
      }

      if (item.date !== undefined && item.date !== null && item.date !== '' &&
        (typeof item.date !== 'string' || !isValidDateString(item.date.trim()))) {
        errors.push(position + '的日期格式应为 YYYY-MM-DD。');
        return;
      }

      var record = normalizeRecord(item);
      if (!record) {
        errors.push(position + '格式不正确。');
        return;
      }
      records.push(record);
    });

    if (errors.length) {
      var message = errors.slice(0, 3).join(' ');
      if (errors.length > 3) {
        message += ' 等共 ' + errors.length + ' 处问题。';
      }
      return { ok: false, error: message };
    }

    return { ok: true, records: ensureUniqueIds(records) };
  }

  function serializeRecords(records) {
    return JSON.stringify(records, null, 2);
  }

  function loadRecords() {
    var raw = getItem(RECORDS_KEY);
    if (!raw) return [];
    var result = parseRecordsJson(raw);
    return result.ok ? result.records : [];
  }

  function saveRecords(records) {
    return setItem(RECORDS_KEY, serializeRecords(records));
  }

  function loadTheme() {
    var theme = getItem(THEME_KEY);
    return theme === 'dark' || theme === 'light' ? theme : null;
  }

  function saveTheme(theme) {
    return setItem(THEME_KEY, theme === 'dark' ? 'dark' : 'light');
  }

  return {
    RECORDS_KEY: RECORDS_KEY,
    THEME_KEY: THEME_KEY,
    DIFFICULTIES: DIFFICULTIES,
    STATUSES: STATUSES,
    DEFAULT_DIFFICULTY: DEFAULT_DIFFICULTY,
    DEFAULT_STATUS: DEFAULT_STATUS,
    isStorageAvailable: isStorageAvailable,
    todayString: todayString,
    generateId: generateId,
    parseTags: parseTags,
    normalizeRecord: normalizeRecord,
    parseRecordsJson: parseRecordsJson,
    serializeRecords: serializeRecords,
    loadRecords: loadRecords,
    saveRecords: saveRecords,
    loadTheme: loadTheme,
    saveTheme: saveTheme
  };
});
