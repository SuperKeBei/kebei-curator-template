/*!
 * Kebei Curator artifact apply template
 * Version: 1.0.0 (2026-05-05)
 * Spec: AGENT.md §9 v2.3
 *
 * Centralizes the MCP / Chat fallback logic so each daily artifact
 * only needs to inject its proposals + call KebeiApply.init(...).
 *
 * Notes:
 * - Toast/confirm messages are intentionally English to avoid
 *   §9 trap 2 (CJK in JS literals breaking under unknown iframe charset).
 *   The artifact HTML body still uses Chinese via HTML entities.
 * - Must be served with Content-Type: application/javascript; charset=utf-8.
 *   jsdelivr / cdnjs / unpkg / esm.sh all do this by default.
 */
(function (global) {
  'use strict';

  var SUPABASE_PROJECT_ID_DEFAULT = 'oaagsmvflgquazxsmezs';
  var EXEC_SQL_TOOL = 'mcp__eb6a36e8-b56a-4d74-a336-d66a05b39912__execute_sql';
  var SUPABASE_SQL_EDITOR_URL = 'https://supabase.com/dashboard/project/' + SUPABASE_PROJECT_ID_DEFAULT + '/sql/new';

  // -------- helpers --------

  function mcpAvailable() {
    return !!(global.cowork && typeof global.cowork.callMcpTool === 'function');
  }

  function getProposalById(id) {
    return (global.kebeiProposals || []).find(function (p) { return p.id === id; });
  }

  function collectSelected() {
    var nodes = document.querySelectorAll('input[type="checkbox"][data-proposal-id]:checked');
    return Array.prototype.slice.call(nodes)
      .map(function (cb) { return getProposalById(cb.getAttribute('data-proposal-id')); })
      .filter(Boolean);
  }

  function buildApplyToken(selected, artifactId) {
    var head = '/kebei-apply artifact=' + artifactId;
    var ids = 'ids=' + selected.map(function (p) { return p.id; }).join(',');
    var body = selected.map(function (p) {
      return '-- ' + p.id + ' (' + (p.name || '') + ')\n' + p.sql;
    }).join('\n\n');
    return [head, ids, '----- BEGIN SQL -----', body, '----- END SQL -----'].join('\n');
  }

  function setStatus(id, status) {
    var card = document.querySelector('[data-card-id="' + id + '"]');
    if (card) card.setAttribute('data-status', status);
  }

  function ensureToastEl() {
    var el = document.getElementById('kebei-toast');
    if (el) return el;
    el = document.createElement('div');
    el.id = 'kebei-toast';
    el.style.cssText = 'position:sticky;bottom:1rem;margin:1rem auto;padding:10px 16px;border-radius:8px;font-size:13px;text-align:center;max-width:600px;display:none;';
    document.body.appendChild(el);
    return el;
  }

  function showToast(msg, kind) {
    var el = ensureToastEl();
    el.textContent = msg;
    el.style.display = 'block';
    if (kind === 'error') {
      el.style.background = '#FCEBEB';
      el.style.color = '#791F1F';
    } else {
      el.style.background = '#EAF3DE';
      el.style.color = '#27500A';
    }
  }

  function updateSelectedCount() {
    var checked = document.querySelectorAll('input[type="checkbox"][data-proposal-id]:checked').length;
    var total = document.querySelectorAll('input[type="checkbox"][data-proposal-id]').length;
    var el = document.getElementById('kebei-selected-count');
    if (el) el.textContent = checked + ' / ' + total;
  }

  function selectAll(state) {
    var nodes = document.querySelectorAll('input[type="checkbox"][data-proposal-id]');
    Array.prototype.forEach.call(nodes, function (cb) { cb.checked = state; });
    updateSelectedCount();
  }

  // -------- main actions --------

  async function applyViaChat(selected, artifactId) {
    var token = buildApplyToken(selected, artifactId);
    try {
      await navigator.clipboard.writeText(token);
      showToast('MCP API not available - apply-token copied to clipboard. Paste into chat for Curator to execute.', 'success');
    } catch (e) {
      console.error('clipboard write failed', e);
      showToast('Failed to copy token. Open console to retrieve manually.', 'error');
    }
  }

  async function applyDirect(opts) {
    opts = opts || {};
    var projectId = opts.projectId || global.kebeiProjectId || SUPABASE_PROJECT_ID_DEFAULT;
    var artifactId = opts.artifactId || global.kebeiArtifactId || 'kebei-curator';
    var selected = collectSelected();
    if (!selected.length) return showToast('No proposals selected.', 'error');

    var msg = 'Apply ' + selected.length + ' proposal(s)?\n\n' + (mcpAvailable()
      ? 'Will use MCP execute_sql directly.'
      : 'MCP API NOT available - falling back to Chat path (copy token).');
    if (!confirm(msg)) return;

    if (!mcpAvailable()) {
      await applyViaChat(selected, artifactId);
      return;
    }

    var applied = 0;
    var failed = 0;
    for (var i = 0; i < selected.length; i++) {
      var p = selected[i];
      try {
        await global.cowork.callMcpTool(EXEC_SQL_TOOL, { project_id: projectId, query: p.sql });
        setStatus(p.id, 'applied');
        applied++;
      } catch (e) {
        setStatus(p.id, 'failed');
        failed++;
        console.error('MCP apply failed for ' + p.id, e);
      }
    }

    if (failed > 0 && applied === 0) {
      await applyViaChat(selected, artifactId);
    } else {
      showToast('Applied: ' + applied + ' / Failed: ' + failed, failed > 0 ? 'error' : 'success');
    }
  }

  async function copyAllSql() {
    var selected = collectSelected();
    if (!selected.length) return showToast('No proposals selected.', 'error');
    var sql = selected.map(function (p) { return '-- ' + p.id + '\n' + p.sql; }).join('\n\n');
    try {
      await navigator.clipboard.writeText(sql);
      global.open(SUPABASE_SQL_EDITOR_URL, '_blank');
      showToast(selected.length + ' SQL copied. Paste into Supabase SQL Editor and Run.', 'success');
    } catch (e) {
      console.error('clipboard write failed', e);
      showToast('Failed to copy SQL.', 'error');
    }
  }

  // -------- init --------

  function init(opts) {
    opts = opts || {};
    if (opts.proposals) global.kebeiProposals = opts.proposals;
    if (opts.artifactId) global.kebeiArtifactId = opts.artifactId;
    if (opts.projectId) global.kebeiProjectId = opts.projectId;

    document.addEventListener('change', function (e) {
      if (e.target && e.target.matches && e.target.matches('input[type="checkbox"][data-proposal-id]')) {
        updateSelectedCount();
      }
    });

    document.addEventListener('click', function (e) {
      var t = e.target && e.target.closest ? e.target.closest('[data-action]') : null;
      if (!t) return;
      var a = t.getAttribute('data-action');
      if (a === 'apply-direct') applyDirect(opts);
      else if (a === 'copy-sql') copyAllSql();
      else if (a === 'select-all') selectAll(true);
      else if (a === 'deselect-all') selectAll(false);
    });

    // Swap apply button label so user knows which mode
    var btn = document.querySelector('[data-action="apply-direct"]');
    if (btn) {
      // Use HTML entity for CJK to stay charset-safe
      btn.innerHTML = mcpAvailable()
        ? '&#x5957;&#x7528;&#x6240;&#x9078; (MCP &#x2713;)'
        : '&#x5957;&#x7528;&#x6240;&#x9078; (&#x2192; Chat)';
    }

    updateSelectedCount();
  }

  global.KebeiApply = {
    version: '1.0.0',
    init: init,
    applyDirect: applyDirect,
    copyAllSql: copyAllSql,
    selectAll: selectAll,
    mcpAvailable: mcpAvailable,
    buildApplyToken: buildApplyToken,
    showToast: showToast
  };
})(window);
