// =========================================================================
// ỨNG DỤNG THEO DÕI TIẾN ĐỘ DỰ ÁN & GIẢI NGÂN ĐẦU TƯ CÔNG
// UBND PHƯỜNG QUY NHƠN ĐÔNG
// =========================================================================

(function () {
  'use strict';

  const { APP_CONFIG, ROLES, STEP_TEMPLATES, STEP_STATUS_META, PROJECT_STATUS_META } = window;

  // STATE
  let state = {
    projects: [],
    currentView: 'dashboard',
    currentRole: 'chutich',
    viewMode: (window.innerWidth <= 640 ? 'cards' : 'table'), // 'table' | 'cards'
    searchQuery: '',
    filterStatus: 'all',
    filterSource: 'all',
    filterType: 'all',
    filterSector: 'all',
    filterStep: 'all',
    sortBy: 'priority',
    issueFilter: 'open',
    selectedProjectId: null,
    selectedTab: 'steps',
    highlightedStep: null,
    members: [],
    memberFilter: 'all'
  };

  // =======================================================================
  // STORAGE & HELPERS
  // =======================================================================
  function loadState() {
    try {
      const raw = localStorage.getItem(APP_CONFIG.storageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          state.projects = parsed.map(normalizeProjectSteps);
          return;
        }
      }
    } catch (e) {
      console.warn('Không đọc được localStorage:', e);
    }
    state.projects = JSON.parse(JSON.stringify(window.SAMPLE_PROJECTS));
    saveLocalOnly();
  }

  function saveLocalOnly() {
    try {
      localStorage.setItem(APP_CONFIG.storageKey, JSON.stringify(state.projects));
    } catch (e) {
      console.warn('Không lưu được localStorage:', e);
    }
  }

  let fbSaveTimer = null;
  function saveState() {
    saveLocalOnly();
    if (window.firebaseBackend && window.firebaseBackend.getCurrentUser()) {
      clearTimeout(fbSaveTimer);
      syncState.status = 'syncing';
      updateSyncUI();
      fbSaveTimer = setTimeout(async () => {
        try {
          await window.firebaseBackend.saveAllProjects(state.projects);
          syncState.status = 'synced';
          syncState.lastSyncLabel = fmtTimeShort(new Date());
          syncState.lastError = '';
          updateSyncUI();
        } catch (err) {
          syncState.status = 'error';
          syncState.lastError = 'Không đủ quyền hoặc lỗi lưu dữ liệu.';
          updateSyncUI();
          showToast('Không thể lưu dữ liệu (vui lòng kiểm tra quyền tài khoản).', 'warning');
        }
      }, 350);
      return;
    }
    if (authState.authRequiredByServer && !authState.token) {
      openLoginModal('Vui lòng đăng nhập với Google để lưu thay đổi.');
      return;
    }
    scheduleCloudPush();
  }

  // =======================================================================
  // SERVER AUTHENTICATION & RBAC (GOOGLE APPS SCRIPT CODE.GS)
  // =======================================================================
  const AUTH_STORAGE_KEY = 'qnd_auth_session_v1';
  const authState = {
    token: '',
    role: '',
    name: '',
    expiresAt: '',
    authRequiredByServer: false
  };

  function loadAuthSession() {
    try {
      const raw = sessionStorage.getItem(AUTH_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (parsed && parsed.token && (!parsed.expiresAt || Date.parse(parsed.expiresAt) > Date.now())) {
        authState.token = parsed.token;
        authState.role = parsed.role || '';
        authState.name = parsed.name || '';
        authState.expiresAt = parsed.expiresAt || '';
        if (authState.role && ROLES[authState.role]) {
          state.currentRole = authState.role;
        }
      } else {
        sessionStorage.removeItem(AUTH_STORAGE_KEY);
      }
    } catch (e) {}
  }

  function saveAuthSession(sess) {
    authState.token = sess.token || '';
    authState.role = sess.role || '';
    authState.name = sess.name || '';
    authState.expiresAt = sess.expiresAt || '';
    if (authState.role && ROLES[authState.role]) {
      state.currentRole = authState.role;
    }
    try {
      sessionStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify({
        token: authState.token,
        role: authState.role,
        name: authState.name,
        expiresAt: authState.expiresAt
      }));
    } catch (e) {}
  }

  function clearAuthSession() {
    authState.token = '';
    authState.role = '';
    authState.name = '';
    authState.expiresAt = '';
    try {
      sessionStorage.removeItem(AUTH_STORAGE_KEY);
    } catch (e) {}
  }

  function isServerAuthEnforced() {
    return Boolean(authState.token || authState.authRequiredByServer);
  }

  function canDo(perm) {
    if (!isServerAuthEnforced()) return true; // Legacy mode before deploying new Code.gs
    if (!authState.token) return false;
    const r = authState.role;
    if (r === 'chutich') return true;
    if (perm === 'addProject' || perm === 'editSteps') return r === 'chuyenvien';
    if (perm === 'editDisbursement') return r === 'ketoan';
    if (perm === 'reportIssue' || perm === 'editConstruction') return r === 'chuyenvien' || r === 'nhathau';
    return false;
  }

  function updateAuthUI() {
    const authBox = document.getElementById('authSessionBox');
    const legacyBox = document.getElementById('legacyRoleBox');
    const nameEl = document.getElementById('authUserName');
    const roleEl = document.getElementById('authUserRole');
    const isLoggedIn = Boolean(authState.token && authState.role);

    if (authBox && legacyBox) {
      authBox.hidden = !isLoggedIn;
      legacyBox.hidden = isLoggedIn;
      if (isLoggedIn) {
        if (nameEl) nameEl.textContent = authState.name || ROLES[authState.role]?.label || authState.role;
        if (roleEl) roleEl.textContent = `Quyền: ${ROLES[authState.role]?.label || authState.role}`;
      }
    }

    const addBtn = document.getElementById('btnAddProject');
    if (addBtn) addBtn.hidden = !canDo('addProject');
    const resetBtn = document.getElementById('btnResetDemo');
    if (resetBtn) resetBtn.hidden = !canDo('resetCatalog');
    const delBtn = document.getElementById('btnDeleteProject');
    if (delBtn) delBtn.hidden = !canDo('deleteProject');
    const qdBtn = document.getElementById('btnQuickDisburse');
    if (qdBtn) qdBtn.hidden = !canDo('editDisbursement');
    const navMembers = document.getElementById('navMembers');
    const canManage = Boolean(authState.token && authState.role === 'chutich');
    if (navMembers) navMembers.hidden = !canManage;
    if (!canManage && state.currentView === 'members' && typeof switchView === 'function') {
      switchView('dashboard');
    }
  }

  function openLoginModal(errText = '') {
    const bd = document.getElementById('loginModalBackdrop');
    const errEl = document.getElementById('loginErrorMsg');
    const inp = document.getElementById('loginPinInput');
    if (!bd) return;
    if (errEl) {
      errEl.textContent = errText;
      errEl.hidden = !errText;
    }
    if (inp) inp.value = '';
    bd.hidden = false;
    setTimeout(() => inp && inp.focus(), 50);
  }

  // =======================================================================
  // CLOUD AUTO-SYNC (GOOGLE SHEETS + APPS SCRIPT)
  // =======================================================================
  const syncState = {
    url: '',
    status: 'offline', // 'offline' | 'syncing' | 'synced' | 'error'
    lastUpdatedAt: '',
    lastSyncLabel: '',
    lastError: '',
    pushTimer: null,
    pollTimer: null,
    isPushing: false,
    isPulling: false,
    pendingRemote: null
  };

  function getConfiguredSyncUrl() {
    try {
      const params = new URLSearchParams(window.location.search);
      const fromQuery = (params.get('sync') || '').trim();
      if (fromQuery && fromQuery.startsWith('https://script.google.com/')) {
        localStorage.setItem(APP_CONFIG.syncUrlStorageKey, fromQuery);
        return fromQuery;
      }
      const saved = (localStorage.getItem(APP_CONFIG.syncUrlStorageKey) || '').trim();
      if (saved) return saved;
    } catch (e) {}
    return (APP_CONFIG.defaultSyncUrl || '').trim();
  }

  function fmtTimeShort(d) {
    const pad = (n) => String(n).padStart(2, '0');
    return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  }

  function updateSyncUI() {
    const pill = document.getElementById('btnSyncStatus');
    const txt = document.getElementById('syncStatusText');
    const modalLbl = document.getElementById('syncModalStatusLabel');
    const modalTime = document.getElementById('syncModalLastTime');
    const shareSec = document.getElementById('shareLinkSection');
    const shareOut = document.getElementById('shareLinkOutput');
    if (!pill || !txt) return;

    pill.classList.remove('synced', 'syncing', 'error');
    if (!syncState.url) {
      txt.textContent = 'Chưa bật đồng bộ';
      if (modalLbl) modalLbl.textContent = 'Chưa kết nối Google Sheets (đang lưu cục bộ trên máy này)';
      if (modalTime) modalTime.textContent = '';
      if (shareSec) shareSec.style.display = 'none';
      return;
    }

    if (shareSec && shareOut) {
      shareSec.style.display = 'block';
      const base = window.location.origin && window.location.origin !== 'null'
        ? window.location.origin + window.location.pathname
        : window.location.href.split('?')[0];
      shareOut.value = (syncState.url === (APP_CONFIG.defaultSyncUrl || '').trim()) ? base : `${base}?sync=${encodeURIComponent(syncState.url)}`;
    }

    if (syncState.status === 'syncing') {
      pill.classList.add('syncing');
      txt.textContent = 'Đang đồng bộ...';
      if (modalLbl) modalLbl.textContent = 'Đang đồng bộ với Google Sheets...';
    } else if (syncState.status === 'synced') {
      pill.classList.add('synced');
      txt.textContent = syncState.lastSyncLabel ? `Đã đồng bộ (${syncState.lastSyncLabel})` : 'Đã đồng bộ Cloud';
      if (modalLbl) modalLbl.textContent = 'Đã kết nối & tự động đồng bộ mỗi 15 giây';
      if (modalTime) modalTime.textContent = syncState.lastSyncLabel ? `Lần đồng bộ gần nhất: ${syncState.lastSyncLabel}` : '';
    } else if (syncState.status === 'error') {
      pill.classList.add('error');
      txt.textContent = 'Lỗi đồng bộ';
      if (modalLbl) modalLbl.textContent = 'Lỗi kết nối: ' + (syncState.lastError || 'Không thể liên hệ Google Apps Script');
    } else {
      txt.textContent = 'Sẵn sàng đồng bộ';
    }
  }

  function isUserActivelyTyping() {
    const el = document.activeElement;
    if (!el) return false;
    const tag = el.tagName;
    if (tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT') return false;
    return Boolean(el.closest('.modal-backdrop:not([hidden])'));
  }

  function applyPendingRemoteIfAny() {
    if (!syncState.pendingRemote) return;
    if (isUserActivelyTyping()) return;
    const pending = syncState.pendingRemote;
    syncState.pendingRemote = null;
    state.projects = pending.data.map(normalizeProjectSteps);
    syncState.lastUpdatedAt = pending.updatedAt;
    saveLocalOnly();
    renderAll();
    showToast('Đã cập nhật dữ liệu mới nhất từ đồng nghiệp', 'info');
  }

  async function pullFromCloud(isInitial = false) {
    if (!syncState.url || syncState.isPulling || syncState.isPushing) return;
    syncState.isPulling = true;
    if (isInitial) {
      syncState.status = 'syncing';
      updateSyncUI();
    }
    try {
      const sep = syncState.url.includes('?') ? '&' : '?';
      const tokParam = authState.token ? `&token=${encodeURIComponent(authState.token)}` : '';
      const resp = await fetch(`${syncState.url}${sep}t=${Date.now()}${tokParam}`, { method: 'GET' });
      if (!resp.ok) throw new Error('HTTP ' + resp.status);
      const res = await resp.json();
      if (res && res.authRequired && res.ok === false) {
        authState.authRequiredByServer = true;
        clearAuthSession();
        updateAuthUI();
        syncState.status = 'error';
        syncState.lastError = res.error || 'Cần đăng nhập mã PIN';
        if (isInitial) openLoginModal(res.error || '');
        return;
      }
      if (!res || res.ok === false) throw new Error(res?.error || 'Phản hồi không hợp lệ');

      if (res.authRequired) {
        authState.authRequiredByServer = true;
        if (res.role && ROLES[res.role]) {
          authState.role = res.role;
          authState.name = res.name || authState.name;
          state.currentRole = res.role;
        }
        updateAuthUI();
      }

      if (res.data === null || !Array.isArray(res.data) || (isInitial && res.data.length === 0 && state.projects.length > 0)) {
        // Google Sheet còn trống (hoặc mảng rỗng []) trong khi bản mới đã nạp sẵn danh mục 2027 → tự động đẩy lên làm bản gốc
        syncState.isPulling = false;
        await pushToCloudNow(true);
        return;
      }

      if (res.updatedAt && res.updatedAt !== syncState.lastUpdatedAt) {
        if (isUserActivelyTyping() && !isInitial) {
          syncState.pendingRemote = { data: res.data, updatedAt: res.updatedAt };
        } else {
          const hadPrev = Boolean(syncState.lastUpdatedAt);
          state.projects = res.data.map(normalizeProjectSteps);
          syncState.lastUpdatedAt = res.updatedAt;
          saveLocalOnly();
          renderAll();
          if (hadPrev) {
            showToast('Có cập nhật mới từ đồng nghiệp — đã tự động đồng bộ', 'info');
          }
        }
      }

      syncState.status = 'synced';
      syncState.lastSyncLabel = fmtTimeShort(new Date());
      syncState.lastError = '';
    } catch (err) {
      console.warn('Lỗi pullFromCloud:', err);
      syncState.status = 'error';
      syncState.lastError = err.message;
    } finally {
      syncState.isPulling = false;
      updateSyncUI();
    }
  }

  async function pushToCloudNow(silent = false) {
    if (!syncState.url) return;
    if (authState.authRequiredByServer && !authState.token) {
      openLoginModal('Vui lòng đăng nhập mã PIN để lưu thay đổi lên hệ thống.');
      return;
    }
    syncState.isPushing = true;
    syncState.status = 'syncing';
    updateSyncUI();
    try {
      const resp = await fetch(syncState.url, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action: 'save',
          token: authState.token || '',
          data: state.projects
        })
      });
      if (!resp.ok) throw new Error('HTTP ' + resp.status);
      const res = await resp.json();
      if (res && res.authRequired && res.ok === false) {
        authState.authRequiredByServer = true;
        clearAuthSession();
        updateAuthUI();
        syncState.status = 'error';
        syncState.lastError = res.error || 'Phiên đăng nhập đã hết hạn';
        openLoginModal(res.error || 'Phiên đăng nhập đã hết hạn.');
        return;
      }
      if (res && res.forbidden) {
        syncState.status = 'error';
        syncState.lastError = res.error || 'Không đủ quyền thực hiện thao tác này';
        showToast(syncState.lastError, 'warning');
        syncState.isPushing = false;
        pullFromCloud(false);
        return;
      }
      if (!res || res.ok === false) throw new Error(res?.error || 'Lưu thất bại');

      if (res.updatedAt) syncState.lastUpdatedAt = res.updatedAt;
      syncState.status = 'synced';
      syncState.lastSyncLabel = fmtTimeShort(new Date());
      syncState.lastError = '';
      if (!silent) showToast('Đã đồng bộ lên Google Sheets');
    } catch (err) {
      console.warn('Lỗi pushToCloudNow:', err);
      syncState.status = 'error';
      syncState.lastError = err.message;
      if (!silent) showToast('Lưu cục bộ thành công, nhưng chưa đồng bộ được lên Cloud', 'warning');
    } finally {
      syncState.isPushing = false;
      updateSyncUI();
    }
  }

  function scheduleCloudPush() {
    if (!syncState.url) return;
    clearTimeout(syncState.pushTimer);
    syncState.status = 'syncing';
    updateSyncUI();
    syncState.pushTimer = setTimeout(() => {
      pushToCloudNow(true);
    }, 450);
  }

  function startCloudSyncLoop() {
    clearInterval(syncState.pollTimer);
    syncState.url = getConfiguredSyncUrl();
    updateSyncUI();
    if (!syncState.url) return;
    pullFromCloud(true);
    syncState.pollTimer = setInterval(() => {
      if (!document.hidden) pullFromCloud(false);
    }, APP_CONFIG.syncPollMs || 15000);
  }


  function fmtMoney(millions) {
    const val = Number(millions || 0);
    return val.toLocaleString('vi-VN', { maximumFractionDigits: 2 });
  }

  function fmtBillion(millions) {
    const val = Number(millions || 0);
    if (val >= 1000) {
      return (val / 1000).toLocaleString('vi-VN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' tỷ';
    }
    return fmtMoney(val) + ' tr';
  }

  function fmtDate(iso) {
    if (!iso) return '—';
    const parts = iso.split('-');
    if (parts.length !== 3) return iso;
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  }

  function nowTimestamp() {
    const d = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  function todayISO() {
    const d = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  }

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function getDisbursed(project) {
    return (project.disbursements || []).reduce((sum, d) => sum + Number(d.amount || 0), 0);
  }

  function getDisbursePct(project) {
    const plan = Number(project.yearPlan || 0);
    if (plan <= 0) return 0;
    return Math.min(100, Math.round((getDisbursed(project) / plan) * 1000) / 10);
  }

  function normalizeProjectSteps(project) {
    if (!project) return project;
    const existing = Array.isArray(project.steps) ? project.steps : [];
    const byStep = new Map(existing.map((s) => [Number(s.step), s]));
    project.steps = STEP_TEMPLATES.map((tpl) => {
      const found = byStep.get(tpl.step);
      return found
        ? {
            step: tpl.step,
            status: STEP_STATUS_META[found.status] ? found.status : 'chua_thuc_hien',
            planDate: found.planDate || '',
            actualDate: found.actualDate || '',
            docRef: found.docRef || '',
            owner: found.owner || '',
            note: found.note || ''
          }
        : { step: tpl.step, status: 'chua_thuc_hien', planDate: '', actualDate: '', docRef: '', owner: '', note: '' };
    });
    return project;
  }

  function getCurrentStep(project) {
    const steps = project.steps || [];
    const total = STEP_TEMPLATES.length;
    const active = steps.find((s) => s.status === 'vuong_mac' || s.status === 'cham_tien_do' || s.status === 'dang_thuc_hien');
    if (active) return active.step;
    const completed = steps.filter((s) => s.status === 'hoan_thanh' || s.status === 'mien_rut_gon');
    if (completed.length >= total) return total;
    return completed.length > 0 ? Math.min(total, completed[completed.length - 1].step + 1) : 1;
  }

  function getCompletedStepCount(project) {
    return (project.steps || []).filter((s) => s.status === 'hoan_thanh').length;
  }

  function getOpenIssuesCount(project) {
    return (project.issues || []).filter((i) => i.status === 'open').length;
  }

  function addHistory(project, text) {
    if (!project.history) project.history = [];
    project.history.unshift({
      time: nowTimestamp(),
      role: ROLES[state.currentRole].label,
      text
    });
  }

  function showToast(message, type = 'success') {
    const container = document.getElementById('toastContainer');
    const el = document.createElement('div');
    el.className = `toast toast-${type}`;
    el.textContent = message;
    container.appendChild(el);
    setTimeout(() => el.remove(), 3200);
  }

  // =======================================================================
  // RENDER ALL
  // =======================================================================
  function renderAll() {
    updateSidebarBadges();
    renderDashboard();
    renderProjectsView();
    renderDisbursementView();
    renderDirectivesView();
    renderMembersView();
    if (state.selectedProjectId) {
      const proj = state.projects.find((p) => p.id === state.selectedProjectId);
      if (proj) renderProjectDetail(proj);
      else closeProjectDetail();
    }
  }

  function updateSidebarBadges() {
    document.getElementById('navProjectCount').textContent = state.projects.length;
    const openIssues = state.projects.reduce((sum, p) => sum + getOpenIssuesCount(p), 0);
    const issueBadge = document.getElementById('navIssueCount');
    issueBadge.textContent = openIssues;
    issueBadge.style.display = openIssues > 0 ? 'inline-block' : 'none';
    const memberBadge = document.getElementById('navMemberCount');
    if (memberBadge) {
      const pendingCount = (state.members || []).filter((m) => m.role === 'viewer').length;
      memberBadge.textContent = pendingCount;
      memberBadge.style.display = pendingCount > 0 ? 'inline-block' : 'none';
    }
  }

  function renderMembersView() {
    const summaryEl = document.getElementById('membersSummary');
    const tableEl = document.getElementById('membersTable');
    if (!summaryEl || !tableEl) return;

    const all = (state.members || []).slice().sort((a, b) => {
      if (a.role === 'viewer' && b.role !== 'viewer') return -1;
      if (b.role === 'viewer' && a.role !== 'viewer') return 1;
      return String(a.email || '').localeCompare(String(b.email || ''));
    });

    const pendingCount = all.filter((m) => m.role === 'viewer').length;
    const adminCount = all.filter((m) => m.role === 'chutich').length;
    const approvedCount = all.length - pendingCount;

    summaryEl.innerHTML = `
      <div class="kpi-card">
        <div class="kpi-label">Tổng số thành viên</div>
        <div class="kpi-value">${all.length}</div>
        <div class="kpi-sub"><span>Tài khoản đã đăng nhập hệ thống</span></div>
      </div>
      <div class="kpi-card ${pendingCount > 0 ? 'kpi-amber' : ''}">
        <div class="kpi-label">Đang chờ cấp quyền</div>
        <div class="kpi-value" style="color:${pendingCount > 0 ? 'var(--amber)' : 'var(--slate-800)'}">${pendingCount}</div>
        <div class="kpi-sub"><span>Mặc định chỉ có quyền xem</span></div>
      </div>
      <div class="kpi-card kpi-emerald">
        <div class="kpi-label">Đã cấp quyền thao tác</div>
        <div class="kpi-value" style="color:var(--emerald)">${approvedCount}</div>
        <div class="kpi-sub"><span>Chuyên viên, Kế toán, Nhà thầu, Chủ tịch</span></div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Quản trị viên (Chủ tịch)</div>
        <div class="kpi-value">${adminCount}</div>
        <div class="kpi-sub"><span>Toàn quyền điều hành &amp; phân quyền</span></div>
      </div>
    `;

    const filtered = all.filter((m) => {
      if (state.memberFilter === 'viewer') return m.role === 'viewer';
      if (state.memberFilter === 'approved') return m.role !== 'viewer';
      return true;
    });

    const roleBadgeCls = {
      viewer: 'badge-info',
      nhathau: 'badge-warning',
      ketoan: 'badge-success',
      chuyenvien: 'badge-info',
      chutich: 'badge-danger'
    };

    if (filtered.length === 0) {
      tableEl.innerHTML = `
        <tbody>
          <tr><td class="empty-state">Chưa có thành viên nào trong mục này.</td></tr>
        </tbody>
      `;
      return;
    }

    const myUid = window.firebaseBackend?.getCurrentUser?.()?.uid || '';
    tableEl.innerHTML = `
      <thead>
        <tr>
          <th>Họ và tên</th>
          <th>Email đăng nhập</th>
          <th>Vai trò hiện tại</th>
          <th>Cấp / Đổi vai trò</th>
          <th>Cập nhật lúc</th>
        </tr>
      </thead>
      <tbody>
        ${filtered
          .map((m) => {
            const isMe = m.uid === myUid;
            const roleLabel = ROLES[m.role]?.label || m.role;
            const badgeCls = roleBadgeCls[m.role] || 'badge-info';
            const updatedLabel = m.updatedAt ? String(m.updatedAt).slice(0, 16).replace('T', ' ') : '—';
            return `
              <tr>
                <td><strong>${esc(m.displayName || '—')}</strong>${isMe ? ' <span class="badge badge-info">Bạn</span>' : ''}</td>
                <td>${esc(m.email || '—')}</td>
                <td><span class="badge ${badgeCls}">${esc(roleLabel)}</span></td>
                <td>
                  <select class="input-select member-role-select" data-member-uid="${esc(m.uid)}" aria-label="Cấp quyền cho ${esc(m.email || m.displayName)}" ${isMe ? 'disabled title="Không thể tự hạ quyền tài khoản quản trị hiện tại"' : ''}>
                    <option value="viewer" ${m.role === 'viewer' ? 'selected' : ''}>Chờ cấp quyền (Chỉ xem)</option>
                    <option value="nhathau" ${m.role === 'nhathau' ? 'selected' : ''}>Ban QLDA / Nhà thầu &amp; TVGS</option>
                    <option value="ketoan" ${m.role === 'ketoan' ? 'selected' : ''}>Kế toán / Tài chính phường</option>
                    <option value="chuyenvien" ${m.role === 'chuyenvien' ? 'selected' : ''}>Chuyên viên ĐTC / ĐC-XD</option>
                    <option value="chutich" ${m.role === 'chutich' ? 'selected' : ''}>Chủ tịch UBND phường</option>
                  </select>
                </td>
                <td class="tabular" style="font-size:12px;color:var(--slate-500)">${esc(updatedLabel)}</td>
              </tr>
            `;
          })
          .join('')}
      </tbody>
    `;

    tableEl.querySelectorAll('.member-role-select').forEach((sel) => {
      sel.addEventListener('change', async () => {
        const uid = sel.dataset.memberUid;
        const newRole = sel.value;
        sel.disabled = true;
        try {
          await window.firebaseBackend.updateUserRole(uid, newRole);
          showToast(`Đã cập nhật vai trò: ${ROLES[newRole]?.label || newRole}`);
        } catch (err) {
          showToast('Không thể cập nhật vai trò. Vui lòng thử lại.', 'warning');
        } finally {
          sel.disabled = false;
        }
      });
    });
  }

  // =======================================================================
  // VIEW 1: DASHBOARD
  // =======================================================================
  function renderDashboard() {
    const totalProjects = state.projects.length;
    const totalBudget = state.projects.reduce((s, p) => s + Number(p.totalBudget || 0), 0);
    const totalPlan = state.projects.reduce((s, p) => s + Number(p.yearPlan || 0), 0);
    const totalDisbursed = state.projects.reduce((s, p) => s + getDisbursed(p), 0);
    const disbursePct = totalPlan > 0 ? Math.round((totalDisbursed / totalPlan) * 1000) / 10 : 0;

    const completedCount = state.projects.filter((p) => p.status === 'hoan_thanh').length;
    const isCriticalAlert = (p) => p.status === 'vuong_mac' || p.status === 'cham_tien_do' || getOpenIssuesCount(p) > 0;
    const criticalAlerts = state.projects.filter(isCriticalAlert);
    const watchAlerts = state.projects.filter((p) => !isCriticalAlert(p) && getDisbursePct(p) < 35 && getCurrentStep(p) >= 6);
    const alerts = [...criticalAlerts, ...watchAlerts];
    const alertCount = alerts.length;
    const kpiTone = criticalAlerts.length > 0 ? 'crimson' : watchAlerts.length > 0 ? 'amber' : 'emerald';

    // 4 KPI Cards (UI/UX Pro Max: crisp SVG icon medallions & clear hierarchy)
    document.getElementById('kpiGrid').innerHTML = `
      <div class="kpi-card">
        <div class="kpi-top-row">
          <div class="kpi-label">Tổng số dự án trên địa bàn</div>
          <div class="kpi-icon-badge" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/></svg>
          </div>
        </div>
        <div class="kpi-value">${totalProjects} <span style="font-size:14px;font-weight:600;color:var(--slate-500)">dự án</span></div>
        <div class="kpi-sub">
          <span>Hoàn thành đưa vào SD: <strong>${completedCount}</strong></span>
          <span>Đang triển khai: <strong>${totalProjects - completedCount}</strong></span>
        </div>
      </div>

      <div class="kpi-card">
        <div class="kpi-top-row">
          <div class="kpi-label">Tổng mức đầu tư & Dự toán ${APP_CONFIG.fiscalYear}</div>
          <div class="kpi-icon-badge" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="5" width="20" height="14" rx="2"/><line x1="2" y1="10" x2="22" y2="10"/></svg>
          </div>
        </div>
        <div class="kpi-value">${fmtBillion(totalBudget)}</div>
        <div class="kpi-sub">
          <span>Đã phân bổ ${APP_CONFIG.fiscalYear}: <strong>${fmtBillion(totalPlan)}</strong></span>
        </div>
      </div>

      <div class="kpi-card kpi-emerald">
        <div class="kpi-top-row">
          <div class="kpi-label">Lũy kế giải ngân năm ${APP_CONFIG.fiscalYear}</div>
          <div class="kpi-icon-badge icon-emerald" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="23 6 13.5 15.5 8.5 10.5 1 18"/><polyline points="17 6 23 6 23 12"/></svg>
          </div>
        </div>
        <div class="kpi-value" style="color:${disbursePct >= 75 ? 'var(--emerald)' : disbursePct >= 50 ? 'var(--primary)' : 'var(--amber)'}">${disbursePct}%</div>
        <div class="kpi-sub">
          <span>Đã giải ngân: <strong>${fmtBillion(totalDisbursed)}</strong></span>
          <span>Chỉ tiêu: ${APP_CONFIG.disbursementTargetPct}%</span>
        </div>
        <div class="kpi-bar">
          <div class="kpi-bar-fill" style="width:${Math.min(100, disbursePct)}%;background:${disbursePct >= 75 ? 'var(--emerald)' : disbursePct >= 50 ? 'var(--primary)' : 'var(--amber)'}"></div>
        </div>
      </div>

      <div class="kpi-card kpi-${kpiTone}">
        <div class="kpi-top-row">
          <div class="kpi-label">Dự án cần Chủ tịch lưu ý</div>
          <div class="kpi-icon-badge icon-${kpiTone}" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>
          </div>
        </div>
        <div class="kpi-value" style="color:var(--${kpiTone})">${alertCount}</div>
        <div class="kpi-sub">
          <span>${alertCount > 0 ? `<strong>${criticalAlerts.length}</strong> vướng mắc/chậm • <strong>${watchAlerts.length}</strong> theo dõi giải ngân` : 'Tất cả dự án đang đúng tiến độ'}</span>
        </div>
      </div>
    `;

    
    // Budget Balance Card (Cân đối nguồn Luật NSNN 59/2026/QH16)
    const ceiling = APP_CONFIG.budgetCeiling2027;
    const balanceEl = document.getElementById('budgetBalanceCard');
    if (ceiling && balanceEl) {
      const allocDttt = state.projects
        .filter((p) => p.fundingSource === 'Nguồn vốn đầu tư tập trung')
        .reduce((s, p) => s + Number(p.yearPlan || 0), 0);
      const allocSdd = state.projects
        .filter((p) => p.fundingSource === 'Nguồn vốn cấp quyền sử dụng đất')
        .reduce((s, p) => s + Number(p.yearPlan || 0), 0);
      const allocTotal = state.projects.reduce((s, p) => s + Number(p.yearPlan || 0), 0);
      const unallocTotal = Math.round((ceiling.deliveredTotal - allocTotal) * 100) / 100;
      const unallocDttt = Math.round((ceiling.sources['Nguồn vốn đầu tư tập trung'].delivered - allocDttt) * 100) / 100;
      const unallocSdd = Math.round((ceiling.sources['Nguồn vốn cấp quyền sử dụng đất'].delivered - allocSdd) * 100) / 100;
      const isOver = unallocTotal < 0;

      balanceEl.innerHTML = `
        <div class="card-header" style="margin-bottom:12px">
          <div>
            <h2 class="card-title">Cân đối nguồn & Phân bổ dự toán chi ĐTPT năm 2027 (Luật NSNN 59/2026/QH16)</h2>
            <p class="card-desc">Đơn vị: Triệu đồng — Tự động trừ số vốn chưa phân bổ chi tiết khi thêm hoặc điều chỉnh dự toán dự án</p>
          </div>
          <span class="badge ${isOver ? 'badge-danger' : 'badge-info'}">${isOver ? 'CẢNH BÁO: Vượt trần dự toán!' : 'Đảm bảo cân đối nguồn 2027'}</span>
        </div>
        <div class="alloc-meter-wrap">
          <div class="alloc-meter-head">
            <span>Tỷ lệ phân bổ chi tiết trên dự toán được giao: <strong style="color:var(--emerald)">${Math.min(100, Math.round((allocTotal / ceiling.deliveredTotal) * 1000) / 10)}%</strong> (${fmtMoney(allocTotal)} / ${fmtMoney(ceiling.deliveredTotal)} trđ)</span>
            <span>Dự phòng chưa phân bổ: <strong style="color:${isOver ? 'var(--crimson)' : 'var(--amber)'}">${Math.max(0, Math.round((unallocTotal / ceiling.deliveredTotal) * 1000) / 10)}%</strong></span>
          </div>
          <div class="alloc-meter-track">
            <div class="alloc-meter-seg-alloc" style="width:${Math.min(100, Math.max(0, (allocTotal / ceiling.deliveredTotal) * 100))}%"></div>
            <div class="alloc-meter-seg-unalloc" style="width:${Math.max(0, Math.min(100, (unallocTotal / ceiling.deliveredTotal) * 100))}%"></div>
          </div>
        </div>
        <div class="budget-strip-grid">
          <div class="budget-stat">
            <div class="budget-stat-lbl">Dự toán nguồn gốc 2027</div>
            <div class="budget-stat-val">${fmtMoney(ceiling.totalSource)} tr</div>
            <div class="budget-stat-sub">ĐTTT: 3.327 • SDĐ: 82.750</div>
          </div>
          <div class="budget-stat">
            <div class="budget-stat-lbl">Tiết kiệm chi 5%</div>
            <div class="budget-stat-val">${fmtMoney(ceiling.savings5Pct)} tr</div>
            <div class="budget-stat-sub">ĐTTT: 166,35 • SDĐ: 4.137,5</div>
          </div>
          <div class="budget-stat stat-highlight">
            <div class="budget-stat-lbl">Dự toán được giao (sau TK 5%)</div>
            <div class="budget-stat-val" style="color:var(--primary)">${fmtMoney(ceiling.deliveredTotal)} tr</div>
            <div class="budget-stat-sub">ĐTTT: 3.160,65 • SDĐ: 78.612,5</div>
          </div>
          <div class="budget-stat">
            <div class="budget-stat-lbl">Đã phân bổ chi tiết (${state.projects.length} mục)</div>
            <div class="budget-stat-val" style="color:var(--emerald)">${fmtMoney(allocTotal)} tr</div>
            <div class="budget-stat-sub">ĐTTT: ${fmtMoney(allocDttt)} • SDĐ: ${fmtMoney(allocSdd)}</div>
          </div>
          <div class="budget-stat ${isOver ? 'stat-danger' : 'stat-warn'}">
            <div class="budget-stat-lbl">Chưa phân bổ chi tiết (dự phòng)</div>
            <div class="budget-stat-val" style="color:${isOver ? 'var(--crimson)' : 'var(--amber)'}">${fmtMoney(unallocTotal)} tr</div>
            <div class="budget-stat-sub">ĐTTT: ${fmtMoney(unallocDttt)} • SDĐ: ${fmtMoney(unallocSdd)}</div>
          </div>
        </div>
        <div style="font-size:11.5px;color:var(--slate-500)">
          (*) Thực hiện theo khoản 4 Điều 32, khoản 5–6 Điều 54 và Điều 60 Luật NSNN số 59/2026/QH16. Khoản chưa phân bổ chi tiết giao bổ sung khi dự án đủ điều kiện và báo cáo Thường trực HĐND / HĐND phường tại kỳ họp gần nhất.
        </div>
      `;
    }

    // Bar Chart: Kế hoạch vốn vs Đã giải ngân
    const maxPlan = Math.max(...state.projects.map((p) => Number(p.yearPlan || 0)), 1);
    const barHtml = state.projects
      .slice()
      .sort((a, b) => Number(b.yearPlan) - Number(a.yearPlan))
      .map((p) => {
        const disbursed = getDisbursed(p);
        const pct = getDisbursePct(p);
        const planW = (Number(p.yearPlan || 0) / maxPlan) * 100;
        const actualW = (disbursed / maxPlan) * 100;
        const colorCls = pct >= 80 ? 'good' : pct >= 40 ? '' : pct >= 20 ? 'warn' : 'low';
        return `
          <div class="bar-row" data-open-project="${p.id}">
            <div class="bar-row-top">
              <span class="bar-row-name" title="${esc(p.name)}">${esc(p.code)} — ${esc(p.name)}</span>
              <span class="bar-row-nums">${fmtMoney(disbursed)} / ${fmtMoney(p.yearPlan)} tr (${pct}%)</span>
            </div>
            <div class="bar-track">
              <div class="bar-plan-bg" style="width:${planW}%"></div>
              <div class="bar-actual-fill ${colorCls}" style="width:${actualW}%"></div>
            </div>
          </div>
        `;
      })
      .join('');
    document.getElementById('barChartContainer').innerHTML = barHtml || '<div class="empty-state">Chưa có dự án nào.</div>';

    // Donut Chart: Cơ cấu trạng thái (3D Extruded + Interactive Hover Pop-Out)
    const statusOrder = ['hoan_thanh', 'dung_tien_do', 'vuong_mac', 'cham_tien_do'];
    const statusShade = {
      hoan_thanh: '#047857',
      dung_tien_do: '#1e40af',
      vuong_mac: '#b45309',
      cham_tien_do: '#991b1b'
    };
    const counts = statusOrder.map((key) => ({
      key,
      meta: PROJECT_STATUS_META[key],
      shade: statusShade[key],
      count: state.projects.filter((p) => p.status === key).length
    }));
    const radius = 72;
    const circumference = 2 * Math.PI * radius;
    let offset = 0;
    const sliceGroups = [];
    const activeCount = counts.filter((x) => x.count > 0).length;

    counts.forEach((c) => {
      if (c.count <= 0) return;
      const len = (c.count / Math.max(totalProjects, 1)) * circumference;
      const gap = activeCount > 1 ? 3 : 0;
      const drawLen = Math.max(2, len - gap);
      sliceGroups.push(`
        <g class="donut-slice-g" data-status-key="${c.key}">
          <circle class="donut-seg-base" cx="100" cy="108" r="${radius}" fill="none" stroke="${c.shade}" stroke-width="24" stroke-dasharray="${drawLen} ${circumference - drawLen}" stroke-dashoffset="${-offset}" transform="rotate(-90 100 108)" />
          <circle class="donut-seg" cx="100" cy="100" r="${radius}" fill="none" stroke="${c.meta.color}" stroke-width="24" stroke-dasharray="${drawLen} ${circumference - drawLen}" stroke-dashoffset="${-offset}" transform="rotate(-90 100 100)" />
        </g>
      `);
      offset += len;
    });

    const donutContainer = document.getElementById('donutChartContainer');
    donutContainer.innerHTML = `
      <div class="donut-3d-stage" id="donut3dStage">
        <svg class="donut-3d-svg" viewBox="0 0 200 208" width="210" height="210">
          <defs>
            <linearGradient id="donutGloss" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#ffffff" stop-opacity="0.34"/>
              <stop offset="45%" stop-color="#ffffff" stop-opacity="0.04"/>
              <stop offset="100%" stop-color="#000000" stop-opacity="0.14"/>
            </linearGradient>
          </defs>
          <!-- 3D Extruded Neutral Track -->
          <circle cx="100" cy="108" r="${radius}" fill="none" stroke="#cbd5e1" stroke-width="24" />
          <circle cx="100" cy="100" r="${radius}" fill="none" stroke="#e2e8f0" stroke-width="24" />
          <!-- Interactive 3D Slices (Base + Top grouped together) -->
          ${sliceGroups.join('')}
          <!-- Specular Highlight Overlay -->
          <circle cx="100" cy="100" r="${radius}" fill="none" stroke="url(#donutGloss)" stroke-width="24" style="pointer-events:none" />
        </svg>
        <div class="donut-3d-center" id="donut3dCenter">
          <div class="donut-center-num" id="donutCenterNum">${totalProjects}</div>
          <div class="donut-center-lbl" id="donutCenterLbl">Tổng dự án</div>
        </div>
      </div>
      <div class="donut-legend" id="donutLegend">
        ${counts
          .map((c) => {
            const pct = totalProjects > 0 ? Math.round((c.count / totalProjects) * 100) : 0;
            return `
          <div class="donut-legend-item" data-status-key="${c.key}" style="--seg-color:${c.meta.color}" title="Đưa chuột để nổi khối • Nhấn để lọc danh mục">
            <span class="donut-legend-left"><i class="dot" style="background:${c.meta.color}"></i>${c.meta.label}</span>
            <strong class="tabular">${c.count} <span style="font-size:11px;font-weight:500;color:var(--slate-400)">(${pct}%)</span></strong>
          </div>`;
          })
          .join('')}
      </div>
    `;

    // Bind 3D Donut Hover Pop-Out & Click-to-Filter
    const stageEl = document.getElementById('donut3dStage');
    const centerNumEl = document.getElementById('donutCenterNum');
    const centerLblEl = document.getElementById('donutCenterLbl');
    const countMap = Object.fromEntries(counts.map((c) => [c.key, c]));

    const activateStatus = (key) => {
      const info = countMap[key];
      if (!info || !stageEl) return;
      stageEl.classList.add('has-active');
      donutContainer.querySelectorAll('[data-status-key]').forEach((el) => {
        el.classList.toggle('is-active', el.dataset.statusKey === key);
      });
      const pct = totalProjects > 0 ? Math.round((info.count / totalProjects) * 100) : 0;
      centerNumEl.textContent = info.count;
      centerNumEl.style.color = info.meta.color;
      centerLblEl.textContent = `${info.meta.label} (${pct}%)`;
    };

    const resetStatus = () => {
      if (!stageEl) return;
      stageEl.classList.remove('has-active');
      donutContainer.querySelectorAll('.is-active').forEach((el) => el.classList.remove('is-active'));
      centerNumEl.textContent = totalProjects;
      centerNumEl.style.color = 'var(--slate-900)';
      centerLblEl.textContent = 'Tổng dự án';
    };

    donutContainer.querySelectorAll('[data-status-key]').forEach((el) => {
      el.addEventListener('mouseenter', () => activateStatus(el.dataset.statusKey));
      el.addEventListener('mouseleave', resetStatus);
      el.addEventListener('click', () => {
        const key = el.dataset.statusKey;
        state.filterStatus = key;
        const sel = document.getElementById('filterStatus');
        if (sel) sel.value = key;
        switchView('projects');
        renderProjectsView();
      });
    });

    // Alerts list (reuses `alerts` computed above for KPI parity)
    document.getElementById('alertList').innerHTML =
      alerts.length === 0
        ? '<div class="empty-state">Không có dự án nào gặp vướng mắc hoặc chậm tiến độ.</div>'
        : alerts
            .map((p) => {
              const openIssue = (p.issues || []).find((i) => i.status === 'open');
              const pct = getDisbursePct(p);
              const reason = openIssue
                ? openIssue.content
                : p.status === 'cham_tien_do'
                ? `Đang chậm tiến độ tại Bước ${getCurrentStep(p)} — Giải ngân mới đạt ${pct}%.`
                : `Tỷ lệ giải ngân còn thấp (${pct}%), cần đôn đốc hồ sơ thanh toán.`;
              const isCritical = isCriticalAlert(p);
              const badgeCls = isCritical ? PROJECT_STATUS_META[p.status].cls : 'badge-info';
              const badgeLabel = isCritical ? PROJECT_STATUS_META[p.status].label : 'Theo dõi giải ngân';
              return `
                <div class="alert-item ${isCritical ? 'alert-critical' : 'alert-info'}" data-open-project="${p.id}">
                  <div>
                    <div class="alert-title">${esc(p.code)} — ${esc(p.name)}</div>
                    <div class="alert-reason">${esc(reason)}</div>
                  </div>
                  <span class="badge ${badgeCls}">${badgeLabel}</span>
                </div>
              `;
            })
            .join('');

    // 8-Stage distribution
    document.getElementById('stageDistribution').innerHTML = STEP_TEMPLATES.map((tpl) => {
      const cnt = state.projects.filter((p) => getCurrentStep(p) === tpl.step).length;
      const pct = totalProjects > 0 ? Math.round((cnt / totalProjects) * 100) : 0;
      return `
        <div class="stage-dist-row">
          <div class="stage-num">B${tpl.step}</div>
          <div class="stage-dist-info">
            <div class="stage-dist-name">${esc(tpl.name.replace(/^Bước \d+: /, ''))}</div>
            <div class="stage-dist-bar"><div class="stage-dist-fill" style="width:${pct}%"></div></div>
          </div>
          <div class="stage-dist-count">${cnt}</div>
        </div>
      `;
    }).join('');
  }

  // =======================================================================
  // VIEW 2: PROJECTS LIST (TABLE & CARDS)
  // =======================================================================
  function getFilteredProjects() {
    const q = state.searchQuery.trim().toLowerCase();
    let list = state.projects.filter((p) => {
      if (state.filterStatus !== 'all' && p.status !== state.filterStatus) return false;
      if (state.filterSource !== 'all' && p.fundingSource !== state.filterSource) return false;
      if (state.filterType !== 'all' && p.projectType !== state.filterType) return false;
      if (state.filterSector !== 'all' && p.sector !== state.filterSector) return false;
      if (state.filterStep !== 'all' && String(getCurrentStep(p)) !== state.filterStep) return false;
      if (q) {
        const hay = `${p.code} ${p.name} ${p.investor || ''} ${p.projectType || ''} ${p.fundingSource || ''} ${p.policyDecisionNo || ''} ${p.decisionNo || ''} ${p.location} ${p.contractor} ${p.officer} ${p.sector}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const priorityRank = { vuong_mac: 0, cham_tien_do: 1, dung_tien_do: 2, hoan_thanh: 3 };
    list.sort((a, b) => {
      if (state.sortBy === 'priority') return (priorityRank[a.status] ?? 9) - (priorityRank[b.status] ?? 9);
      if (state.sortBy === 'budget_desc') return Number(b.totalBudget) - Number(a.totalBudget);
      if (state.sortBy === 'disburse_asc') return getDisbursePct(a) - getDisbursePct(b);
      if (state.sortBy === 'disburse_desc') return getDisbursePct(b) - getDisbursePct(a);
      if (state.sortBy === 'step_desc') return getCurrentStep(b) - getCurrentStep(a);
      return 0;
    });
    return list;
  }

  function renderMiniStepper(project) {
    return `
      <div class="mini-stepper" title="Tiến trình 10 bước Đầu tư công (Luật NSNN 59/2026/QH16)">
        ${(project.steps || [])
          .map((s) => {
            const meta = STEP_STATUS_META[s.status] || {};
            const tpl = STEP_TEMPLATES[s.step - 1];
            const tip = `${tpl ? tpl.name : 'Bước ' + s.step} — ${meta.label || s.status}`;
            return `<span class="mini-step-dot ${meta.pipe || ''}" title="${esc(tip)}"></span>`;
          })
          .join('')}
      </div>
    `;
  }

  function hasActiveProjectFilters() {
    return (
      state.filterStatus !== 'all' ||
      state.filterSource !== 'all' ||
      state.filterType !== 'all' ||
      state.filterSector !== 'all' ||
      state.filterStep !== 'all' ||
      state.searchQuery.trim() !== ''
    );
  }

  function clearProjectFilters() {
    state.filterStatus = 'all';
    state.filterSource = 'all';
    state.filterType = 'all';
    state.filterSector = 'all';
    state.filterStep = 'all';
    state.searchQuery = '';
    ['filterStatus', 'filterSource', 'filterType', 'filterSector', 'filterStep'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.value = 'all';
    });
    const searchEl = document.getElementById('globalSearch');
    if (searchEl) searchEl.value = '';
    renderProjectsView();
  }

  function renderProjectsView() {
    const container = document.getElementById('projectsContainer');
    const clearBtn = document.getElementById('btnClearFilters');
    if (clearBtn) clearBtn.hidden = !hasActiveProjectFilters();
    const list = getFilteredProjects();

    if (list.length === 0) {
      container.innerHTML = `<div class="card empty-state">
        <div>Không tìm thấy dự án nào phù hợp bộ lọc hiện tại.</div>
        ${hasActiveProjectFilters() ? '<button type="button" class="btn btn-outline btn-sm" id="btnEmptyClearFilters" style="margin-top:10px">✕ Xóa bộ lọc</button>' : ''}
      </div>`;
      const emptyBtn = document.getElementById('btnEmptyClearFilters');
      if (emptyBtn) emptyBtn.addEventListener('click', clearProjectFilters);
      return;
    }

    if (state.viewMode === 'table') {
      container.innerHTML = `
        <div class="card" style="padding:0;overflow:hidden;">
          <div class="table-responsive">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Mã & Tên dự án</th>
                  <th>Giai đoạn (10 bước)</th>
                  <th class="text-right">TMĐT / KH vốn</th>
                  <th>Giải ngân ${APP_CONFIG.fiscalYear}</th>
                  <th>Thi công</th>
                  <th>Trạng thái</th>
                  <th class="text-center">Thao tác</th>
                </tr>
              </thead>
              <tbody>
                ${list
                  .map((p) => {
                    const curStep = getCurrentStep(p);
                    const stepTpl = STEP_TEMPLATES[curStep - 1];
                    const disbursed = getDisbursed(p);
                    const dPct = getDisbursePct(p);
                    const dColor = dPct >= 80 ? 'emerald' : dPct >= 40 ? '' : dPct >= 20 ? 'amber' : 'crimson';
                    const stMeta = PROJECT_STATUS_META[p.status];
                    const openIssues = getOpenIssuesCount(p);
                    return `
                      <tr class="clickable-row" data-open-project="${p.id}">
                        <td class="proj-name-cell">
                          <div class="proj-name-main">${esc(p.name)}</div>
                          <div class="proj-name-sub">Mã: <strong>${esc(p.code)}</strong> • CĐT: ${esc(p.investor || "Ban Quản lý phường")} • ${esc(p.fundingSource || "")}${p.projectType ? " • " + esc(p.projectType) : ""}</div>
                        </td>
                        <td>
                          <div style="font-weight:600;font-size:12.5px;color:var(--slate-800)">Bước ${curStep}/10: ${esc(stepTpl.short)}</div>
                          ${renderMiniStepper(p)}
                        </td>
                        <td class="text-right tabular">
                          <div style="font-weight:700">${fmtMoney(p.totalBudget)} tr</div>
                          <div style="font-size:11.5px;color:var(--slate-500)">KH: ${fmtMoney(p.yearPlan)} tr</div>
                        </td>
                        <td>
                          <div class="progress-wrap">
                            <div class="progress-head tabular">
                              <span>${fmtMoney(disbursed)} tr</span>
                              <span>${dPct}%</span>
                            </div>
                            <div class="progress-bar"><div class="progress-fill ${dColor}" style="width:${dPct}%"></div></div>
                          </div>
                        </td>
                        <td>
                          <div class="progress-wrap" style="min-width:84px">
                            <div class="progress-head tabular">
                              <span>Thi công</span>
                              <span>${p.constructionPct || 0}%</span>
                            </div>
                            <div class="progress-bar"><div class="progress-fill emerald" style="width:${p.constructionPct || 0}%"></div></div>
                          </div>
                        </td>
                        <td>
                          <span class="badge ${stMeta.cls}">${stMeta.label}</span>
                          ${openIssues > 0 ? `<div style="margin-top:4px"><span class="badge badge-warning">${openIssues} vướng mắc</span></div>` : ''}
                        </td>
                        <td class="text-center">
                          <button class="btn btn-outline btn-sm" data-open-project="${p.id}" title="Xem chi tiết / chỉnh sửa dự án">Chi tiết</button>
                        </td>
                      </tr>
                    `;
                  })
                  .join('')}
              </tbody>
            </table>
          </div>
        </div>
      `;
    } else {
      container.innerHTML = `
        <div class="project-cards-grid">
          ${list
            .map((p) => {
              const curStep = getCurrentStep(p);
              const stepTpl = STEP_TEMPLATES[curStep - 1];
              const disbursed = getDisbursed(p);
              const dPct = getDisbursePct(p);
              const stMeta = PROJECT_STATUS_META[p.status];
              return `
                <div class="project-card" data-open-project="${p.id}">
                  <div class="project-card-top">
                    <span class="project-card-code">${esc(p.code)}</span>
                    <span class="badge ${stMeta.cls}">${stMeta.label}</span>
                  </div>
                  <div>
                    <div class="project-card-title">${esc(p.name)}</div>
                    <div class="project-card-meta">${esc(p.investor || "Ban Quản lý phường")} • ${esc(p.fundingSource || "")}${p.projectType ? " • " + esc(p.projectType) : ""}</div>
                  </div>
                  <div class="project-card-metrics">
                    <div>
                      <div class="metric-lbl">Tổng mức đầu tư</div>
                      <div class="metric-val">${fmtMoney(p.totalBudget)} tr</div>
                    </div>
                    <div>
                      <div class="metric-lbl">Giải ngân / KH năm</div>
                      <div class="metric-val">${fmtMoney(disbursed)} / ${fmtMoney(p.yearPlan)} tr (${dPct}%)</div>
                    </div>
                  </div>
                  <div>
                    <div style="display:flex;justify-content:space-between;font-size:12px;font-weight:600;margin-bottom:4px">
                      <span>Bước ${curStep}/10: ${esc(stepTpl.short)}</span>
                      <span>Thi công: ${p.constructionPct || 0}%</span>
                    </div>
                    ${renderMiniStepper(p)}
                  </div>
                  <div style="font-size:12px;color:var(--slate-500);display:flex;justify-content:space-between;border-top:1px solid var(--slate-100);padding-top:10px">
                    <span>Phụ trách: <strong>${esc(p.officer)}</strong></span>
                    <span style="color:var(--primary);font-weight:600">Mở hồ sơ →</span>
                  </div>
                </div>
              `;
            })
            .join('')}
        </div>
      `;
    }
  }

  // =======================================================================
  // VIEW 3: DISBURSEMENT LEDGER
  // =======================================================================
  function renderDisbursementView() {
    const totalPlan = state.projects.reduce((s, p) => s + Number(p.yearPlan || 0), 0);
    const totalDisbursed = state.projects.reduce((s, p) => s + getDisbursed(p), 0);
    const remaining = Math.max(0, totalPlan - totalDisbursed);
    const pct = totalPlan > 0 ? Math.round((totalDisbursed / totalPlan) * 1000) / 10 : 0;

    document.getElementById('disbursementSummary').innerHTML = `
      <div class="kpi-card">
        <div class="kpi-label">Tổng kế hoạch vốn năm ${APP_CONFIG.fiscalYear}</div>
        <div class="kpi-value">${fmtMoney(totalPlan)} <span style="font-size:14px;color:var(--slate-500)">triệu đồng</span></div>
        <div class="kpi-sub"><span>Phân bổ cho ${state.projects.length} dự án</span></div>
      </div>
      <div class="kpi-card kpi-emerald">
        <div class="kpi-label">Lũy kế đã giải ngân qua KBNN</div>
        <div class="kpi-value" style="color:var(--emerald)">${fmtMoney(totalDisbursed)} <span style="font-size:14px;color:var(--slate-500)">triệu đồng</span></div>
        <div class="kpi-sub"><span>Đạt <strong>${pct}%</strong> kế hoạch năm (Chỉ tiêu ${APP_CONFIG.disbursementTargetPct}%)</span></div>
      </div>
      <div class="kpi-card kpi-amber">
        <div class="kpi-label">Số vốn còn lại phải giải ngân</div>
        <div class="kpi-value" style="color:var(--amber)">${fmtMoney(remaining)} <span style="font-size:14px;color:var(--slate-500)">triệu đồng</span></div>
        <div class="kpi-sub"><span>Cần đôn đốc hoàn thiện hồ sơ thanh toán</span></div>
      </div>
    `;

    // Monthly Disbursement Chart (T1–T12)
    const chartEl = document.getElementById('monthlyDisbursementChart');
    const yearBadge = document.getElementById('monthlyChartYearBadge');
    if (yearBadge) yearBadge.textContent = `Năm ${APP_CONFIG.fiscalYear}`;
    if (chartEl) {
      const fy = String(APP_CONFIG.fiscalYear);
      const monthly = Array(12).fill(0);
      state.projects.forEach((p) => {
        (p.disbursements || []).forEach((d) => {
          if (!d.date) return;
          const m = String(d.date).match(/^(\d{4})-(\d{2})-/);
          if (m && m[1] === fy) {
            const idx = Number(m[2]) - 1;
            if (idx >= 0 && idx < 12) monthly[idx] += Number(d.amount || 0);
          }
        });
      });
      const cumulative = [];
      let run = 0;
      for (let i = 0; i < 12; i++) {
        run += monthly[i];
        cumulative.push(run);
      }
      const maxBar = Math.max(...monthly, 1);
      const maxCum = Math.max(...cumulative, totalPlan > 0 ? totalPlan : 1, 1);
      const W = 760, H = 210, padL = 52, padR = 20, padT = 18, padB = 30;
      const plotW = W - padL - padR;
      const plotH = H - padT - padB;
      const stepX = plotW / 12;
      const barW = Math.min(28, stepX * 0.54);

      const gridLines = [0, 0.25, 0.5, 0.75, 1].map((t) => {
        const y = padT + plotH * (1 - t);
        const val = Math.round(maxCum * t);
        return `
          <line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="#e2e8f0" stroke-width="1" stroke-dasharray="${t === 0 ? '' : '3 3'}" />
          <text x="${padL - 8}" y="${y + 4}" text-anchor="end" font-size="10.5" fill="#64748b">${val.toLocaleString('vi-VN')}</text>
        `;
      }).join('');

      const bars = monthly.map((val, i) => {
        const cx = padL + stepX * i + stepX / 2;
        const h = val > 0 ? Math.max(3, (val / maxBar) * (plotH * 0.88)) : 0;
        const y = padT + plotH - h;
        const label = `T${i + 1}`;
        return `
          <g>
            <rect x="${cx - barW / 2}" y="${y}" width="${barW}" height="${h}" rx="4" fill="#3b82f6">
              <title>${label}/${fy}: ${fmtMoney(val)} trđ (Lũy kế: ${fmtMoney(cumulative[i])} trđ)</title>
            </rect>
            <text x="${cx}" y="${H - 10}" text-anchor="middle" font-size="11" font-weight="600" fill="#475569">${label}</text>
          </g>
        `;
      }).join('');

      const linePts = cumulative.map((val, i) => {
        const cx = padL + stepX * i + stepX / 2;
        const cy = padT + plotH - (val / maxCum) * plotH;
        return `${cx.toFixed(1)},${cy.toFixed(1)}`;
      }).join(' ');

      const targetVal = totalPlan * (APP_CONFIG.disbursementTargetPct / 100);
      const targetY = padT + plotH - Math.min(1, targetVal / maxCum) * plotH;
      const dots = cumulative.map((val, i) => {
        const cx = padL + stepX * i + stepX / 2;
        const cy = padT + plotH - (val / maxCum) * plotH;
        return `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="3.2" fill="#059669" stroke="#ffffff" stroke-width="1.5"><title>Lũy kế T${i + 1}/${fy}: ${fmtMoney(val)} trđ</title></circle>`;
      }).join('');

      const hasAny = run > 0;
      chartEl.innerHTML = `
        <svg class="monthly-chart-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Biểu đồ giải ngân theo tháng từ tháng 1 đến tháng 12">
          ${gridLines}
          ${totalPlan > 0 ? `<line x1="${padL}" y1="${targetY.toFixed(1)}" x2="${W - padR}" y2="${targetY.toFixed(1)}" stroke="#d97706" stroke-width="1.2" stroke-dasharray="5 4" /><text x="${W - padR - 2}" y="${Math.max(12, targetY - 5).toFixed(1)}" text-anchor="end" font-size="10" font-weight="600" fill="#b45309">Chỉ tiêu ${APP_CONFIG.disbursementTargetPct}% (${fmtMoney(targetVal)} tr)</text>` : ''}
          ${bars}
          <polyline fill="none" stroke="#059669" stroke-width="2.2" points="${linePts}" />
          ${dots}
        </svg>
        <div class="monthly-chart-legend">
          <span><i style="background:#3b82f6"></i>Giải ngân trong tháng</span>
          <span><i style="background:#059669"></i>Lũy kế từ đầu năm</span>
          <span><i style="background:#d97706"></i>Chỉ tiêu giải ngân ${APP_CONFIG.disbursementTargetPct}%</span>
          ${!hasAny ? `<span style="margin-left:auto;color:var(--slate-400);font-style:italic">Chưa có chứng từ giải ngân trong năm ${fy}</span>` : ''}
        </div>
      `;
    }

    const rows = state.projects
      .map((p) => {
        const d = getDisbursed(p);
        const rem = Math.max(0, Number(p.yearPlan || 0) - d);
        const rPct = getDisbursePct(p);
        return `
          <tr class="clickable-row" data-open-project="${p.id}" data-open-tab="finance">
            <td><strong>${esc(p.code)}</strong></td>
            <td>${esc(p.name)}</td>
            <td>${esc(p.fundingSource)}</td>
            <td class="text-right tabular">${fmtMoney(p.totalBudget)}</td>
            <td class="text-right tabular">${fmtMoney(p.yearPlan)}</td>
            <td class="text-right tabular" style="font-weight:700;color:var(--emerald)">${fmtMoney(d)}</td>
            <td class="text-right tabular">${fmtMoney(rem)}</td>
            <td class="text-right tabular"><strong>${rPct}%</strong></td>
          </tr>
        `;
      })
      .join('');

    document.getElementById('disbursementTable').innerHTML = `
      <thead>
        <tr>
          <th>Mã DA</th>
          <th>Tên dự án</th>
          <th>Nguồn vốn</th>
          <th class="text-right">TMĐT (tr)</th>
          <th class="text-right">KH vốn (tr)</th>
          <th class="text-right">Đã giải ngân (tr)</th>
          <th class="text-right">Còn lại (tr)</th>
          <th class="text-right">Tỷ lệ</th>
        </tr>
      </thead>
      <tbody>${rows}</tbody>
      <tfoot>
        <tr>
          <td colspan="3">TỔNG CỘNG TOÀN PHƯỜNG QUY NHƠN ĐÔNG</td>
          <td class="text-right tabular">${fmtMoney(state.projects.reduce((s, p) => s + Number(p.totalBudget || 0), 0))}</td>
          <td class="text-right tabular">${fmtMoney(totalPlan)}</td>
          <td class="text-right tabular" style="color:var(--emerald)">${fmtMoney(totalDisbursed)}</td>
          <td class="text-right tabular">${fmtMoney(remaining)}</td>
          <td class="text-right tabular">${pct}%</td>
        </tr>
      </tfoot>
    `;

    // Recent transactions
    const allTx = [];
    state.projects.forEach((p) => {
      (p.disbursements || []).forEach((d) => {
        allTx.push({ ...d, projectId: p.id, projectCode: p.code, projectName: p.name });
      });
    });
    allTx.sort((a, b) => (b.date || '').localeCompare(a.date || ''));

    document.getElementById('recentTransactionsTable').innerHTML = `
      <thead>
        <tr>
          <th>Ngày giải ngân</th>
          <th>Số chứng từ KBNN</th>
          <th>Dự án</th>
          <th>Nội dung đợt giải ngân</th>
          <th class="text-right">Số tiền (Triệu đồng)</th>
        </tr>
      </thead>
      <tbody>
        ${
          allTx.length === 0
            ? '<tr><td colspan="5" class="empty-state">Chưa có chứng từ giải ngân nào.</td></tr>'
            : allTx
                .map(
                  (t) => `
          <tr class="clickable-row" data-open-project="${t.projectId}" data-open-tab="finance">
            <td class="tabular">${fmtDate(t.date)}</td>
            <td><strong>${esc(t.voucher || '—')}</strong></td>
            <td>${esc(t.projectCode)} — ${esc(t.projectName)}</td>
            <td>${esc(t.title)}</td>
            <td class="text-right tabular" style="font-weight:700;color:var(--emerald)">${fmtMoney(t.amount)}</td>
          </tr>`
                )
                .join('')
        }
      </tbody>
    `;
  }

  // =======================================================================
  // VIEW 4: DIRECTIVES & ISSUES
  // =======================================================================
  function renderDirectivesView() {
    const board = document.getElementById('directivesBoard');
    const items = [];
    state.projects.forEach((p) => {
      (p.issues || []).forEach((iss) => {
        if (state.issueFilter === 'all' || iss.status === state.issueFilter) {
          items.push({ project: p, issue: iss });
        }
      });
    });
    items.sort((a, b) => (b.issue.date || '').localeCompare(a.issue.date || ''));

    const attentionProjects = state.projects.filter(
      (p) => (p.status === 'cham_tien_do' || p.status === 'vuong_mac' || (getDisbursePct(p) < 35 && getCurrentStep(p) >= 6)) && getOpenIssuesCount(p) === 0
    );

    if (items.length === 0) {
      if (state.issueFilter !== 'resolved' && attentionProjects.length > 0) {
        board.innerHTML = `
          <div class="empty-state" style="padding:18px 16px 10px">Hiện chưa có phản ánh vướng mắc / bút phê nào được ghi nhận. Dưới đây là <strong>${attentionProjects.length}</strong> dự án cần Chủ tịch lưu ý theo dõi tiến độ & giải ngân:</div>
          ${attentionProjects
            .map((project) => {
              const pct = getDisbursePct(project);
              const reason = project.status === 'cham_tien_do'
                ? `Đang chậm tiến độ tại Bước ${getCurrentStep(project)} — Giải ngân mới đạt ${pct}%.`
                : `Đang ở Bước ${getCurrentStep(project)}/10 nhưng tỷ lệ giải ngân còn thấp (${pct}%), cần đôn đốc hồ sơ thanh toán.`;
              return `
                <div class="directive-card open">
                  <div class="directive-head">
                    <div>
                      <button class="directive-proj-link" data-open-project="${project.id}" data-open-tab="issues">
                        ${esc(project.code)} — ${esc(project.name)} ↗
                      </button>
                      <div style="font-size:12px;color:var(--slate-500);margin-top:2px">
                        Bước ${getCurrentStep(project)}/10 • Phụ trách: <strong>${esc(project.officer || 'Chưa phân công')}</strong>
                      </div>
                    </div>
                    <span class="badge ${PROJECT_STATUS_META[project.status].cls}">${PROJECT_STATUS_META[project.status].label}</span>
                  </div>
                  <div class="directive-body"><strong>Cảnh báo tiến độ:</strong> ${esc(reason)}</div>
                </div>
              `;
            })
            .join('')}
        `;
        return;
      }
      board.innerHTML = `<div class="empty-state">Không có vướng mắc nào trong mục này.</div>`;
      return;
    }

    board.innerHTML = items
      .map(({ project, issue }) => {
        const isOpen = issue.status === 'open';
        return `
          <div class="directive-card ${isOpen ? 'open' : 'resolved'}">
            <div class="directive-head">
              <div>
                <button class="directive-proj-link" data-open-project="${project.id}" data-open-tab="issues">
                  ${esc(project.code)} — ${esc(project.name)} ↗
                </button>
                <div style="font-size:12px;color:var(--slate-500);margin-top:2px">
                  Phản ánh bởi: <strong>${esc(issue.reporter)}</strong> • Ngày ${fmtDate(issue.date)} ${issue.deadline ? `• Hạn xử lý: <strong>${fmtDate(issue.deadline)}</strong>` : ''}
                </div>
              </div>
              <span class="badge ${isOpen ? 'badge-warning' : 'badge-success'}">${isOpen ? 'Đang xử lý' : 'Đã giải quyết'}</span>
            </div>
            <div class="directive-body"><strong>Vướng mắc:</strong> ${esc(issue.content)}</div>
            ${
              issue.directive
                ? `<div class="directive-reply-box"><strong>Bút phê / Chỉ đạo của Chủ tịch UBND phường:</strong> ${esc(issue.directive)}</div>`
                : `<div style="font-size:12.5px;color:var(--crimson);font-style:italic">Chưa có ý kiến chỉ đạo của Chủ tịch UBND phường.</div>`
            }
          </div>
        `;
      })
      .join('');
  }

  // =======================================================================
  // PROJECT DETAIL DRAWER
  // =======================================================================
  function openProjectDetail(projectId, tab = 'steps') {
    const proj = state.projects.find((p) => p.id === projectId);
    if (!proj) return;
    state.selectedProjectId = projectId;
    state.selectedTab = tab;
    state.highlightedStep = null;
    document.getElementById('projectDetailBackdrop').hidden = false;
    renderProjectDetail(proj);
  }

  function closeProjectDetail() {
    state.selectedProjectId = null;
    document.getElementById('projectDetailBackdrop').hidden = true;
  }

  function renderProjectDetail(proj) {
    const stMeta = PROJECT_STATUS_META[proj.status];
    const dPct = getDisbursePct(proj);
    const curStep = getCurrentStep(proj);

    document.getElementById('detailBadges').innerHTML = `
      <span class="badge badge-info">${esc(proj.code)}</span>
      <span class="badge ${stMeta.cls}">${stMeta.label}</span>
      <span class="badge badge-neutral">${esc(proj.sector)}</span>
      ${proj.projectType ? `<span class="badge badge-teal">${esc(proj.projectType)}</span>` : ""}
      <span class="badge badge-neutral">Bước ${curStep}/10</span>
    `;
    document.getElementById('detailProjectTitle').textContent = proj.name;
    document.getElementById('detailMeta').innerHTML = `
      ${esc(proj.location)} • TMĐT: <strong>${fmtMoney(proj.totalBudget)} tr</strong> • KH vốn ${APP_CONFIG.fiscalYear}: <strong>${fmtMoney(proj.yearPlan)} tr</strong> • Giải ngân: <strong>${fmtMoney(getDisbursed(proj))} tr (${dPct}%)</strong>
    `;

    // 8-Step Pipeline Bar
    document.getElementById('detailPipelineBar').innerHTML = STEP_TEMPLATES.map((tpl) => {
      const s = proj.steps.find((x) => x.step === tpl.step) || { step: tpl.step, status: 'chua_thuc_hien' };
      const pipeCls = STEP_STATUS_META[s.status]?.pipe || '';
      return `
        <div class="pipe-step ${pipeCls}" data-jump-step="${tpl.step}" title="${esc(tpl.name)}">
          <div class="pipe-num">B${tpl.step}</div>
          <div class="pipe-label">${esc(tpl.short)}</div>
        </div>
      `;
    }).join('');

    // Tab active state
    document.querySelectorAll('.drawer-tab').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.tab === state.selectedTab);
    });

    const body = document.getElementById('drawerBody');
    if (state.selectedTab === 'steps') renderDetailStepsTab(proj, body);
    else if (state.selectedTab === 'info') renderDetailInfoTab(proj, body);
    else if (state.selectedTab === 'finance') renderDetailFinanceTab(proj, body);
    else if (state.selectedTab === 'issues') renderDetailIssuesTab(proj, body);
    else if (state.selectedTab === 'history') renderDetailHistoryTab(proj, body);
  }

  function renderDetailStepsTab(proj, container) {
    container.innerHTML = `
      <div class="construction-slider-box">
        <div>
          <div style="font-weight:700;font-size:13.5px;color:var(--slate-900)">Tiến độ khối lượng thi công thực tế</div>
          <div style="font-size:12px;color:var(--slate-500)">Kéo thanh trượt để cập nhật nhanh % khối lượng ngoài hiện trường</div>
        </div>
        <input type="range" id="constructionRange" min="0" max="100" step="1" value="${proj.constructionPct || 0}" />
        <div style="min-width:56px;text-align:right;font-size:18px;font-weight:800;color:var(--primary)" id="constructionRangeVal">${proj.constructionPct || 0}%</div>
      </div>

      <div class="step-editor-list">
        ${STEP_TEMPLATES.map((tpl) => {
          const s = proj.steps.find((x) => x.step === tpl.step) || { step: tpl.step, status: 'chua_thuc_hien', planDate: '', actualDate: '', docRef: '', owner: '', note: '' };
          const meta = STEP_STATUS_META[s.status];
          const isHL = state.highlightedStep === tpl.step;
          return `
            <div class="step-card ${isHL ? 'highlight' : ''}" id="stepCard-${tpl.step}">
              <div class="step-card-header">
                <div class="step-card-title">
                  <span class="step-circle ${meta.pipe}">${tpl.step}</span>
                  <div>
                    <div>${esc(tpl.name)}</div>
                    <div style="font-size:11.5px;font-weight:400;color:var(--slate-500)">${esc(tpl.desc)}</div>
                    ${tpl.tag ? `<span class="step-tag-pill ${tpl.tagType || ''}">${esc(tpl.tag)}</span>` : ''}
                  </div>
                </div>
                <div class="step-card-actions">
                  ${s.status !== 'hoan_thanh' && s.status !== 'mien_rut_gon' ? `<button type="button" class="btn-complete-step" data-complete-step="${tpl.step}" title="Đánh dấu hoàn thành và chuyển sang bước tiếp theo">✓ Hoàn thành &amp; tiếp</button>` : ''}
                  <span class="badge ${meta.cls}">${meta.label}</span>
                </div>
              </div>
              <div class="step-fields">
                <div class="step-field">
                  <label>Trạng thái bước</label>
                  <select data-step="${tpl.step}" data-field="status">
                    <option value="chua_thuc_hien" ${s.status === 'chua_thuc_hien' ? 'selected' : ''}>Chưa thực hiện</option>
                    <option value="dang_thuc_hien" ${s.status === 'dang_thuc_hien' ? 'selected' : ''}>Đang thực hiện</option>
                    <option value="hoan_thanh" ${s.status === 'hoan_thanh' ? 'selected' : ''}>Hoàn thành</option>
                    <option value="mien_rut_gon" ${s.status === 'mien_rut_gon' ? 'selected' : ''}>Miễn / Gộp bước</option>
                    <option value="cham_tien_do" ${s.status === 'cham_tien_do' ? 'selected' : ''}>Chậm tiến độ</option>
                    <option value="vuong_mac" ${s.status === 'vuong_mac' ? 'selected' : ''}>Vướng mắc</option>
                  </select>
                </div>
                <div class="step-field">
                  <label>Số QĐ / Văn bản / Biên bản</label>
                  <input type="text" data-step="${tpl.step}" data-field="docRef" value="${esc(s.docRef)}" placeholder="VD: 42/QĐ-UBND" />
                </div>
                <div class="step-field">
                  <label>Ngày kế hoạch</label>
                  <input type="date" data-step="${tpl.step}" data-field="planDate" value="${esc(s.planDate)}" />
                </div>
                <div class="step-field">
                  <label>Ngày hoàn thành thực tế</label>
                  <input type="date" data-step="${tpl.step}" data-field="actualDate" value="${esc(s.actualDate)}" />
                </div>
                <div class="step-field span-2">
                  <label>Đơn vị / Người phụ trách</label>
                  <input type="text" data-step="${tpl.step}" data-field="owner" value="${esc(s.owner)}" placeholder="Cán bộ hoặc đơn vị thực hiện" />
                </div>
                <div class="step-field span-2">
                  <label>Ghi chú tiến độ / kết quả</label>
                  <input type="text" data-step="${tpl.step}" data-field="note" value="${esc(s.note)}" placeholder="Nhập ghi chú cập nhật..." />
                </div>
              </div>
            </div>
          `;
        }).join('')}
      </div>

      <div class="legal-footer-note">
        <div><strong>* Lưu ý Luật NSNN 59/2026/QH16:</strong> Kiểm soát chặt chẽ mốc khóa sổ giải ngân <strong>31/01 năm sau</strong>, không để nợ đọng xây dựng cơ bản.</div>
        <div><strong>* Từ 01/01/2027:</strong> Dự án nhóm C được xem xét cơ chế <strong>miễn/rút gọn</strong> bước phê duyệt chủ trương đầu tư (B3); công trình thiết kế 1 bước có thể gộp B5 vào B4.</div>
      </div>
    `;

    // Slider binding
    const slider = document.getElementById('constructionRange');
    const sliderVal = document.getElementById('constructionRangeVal');
    slider.addEventListener('input', () => {
      sliderVal.textContent = slider.value + '%';
    });
    slider.addEventListener('change', () => {
      proj.constructionPct = Number(slider.value);
      addHistory(proj, `Cập nhật khối lượng thi công thực tế đạt ${proj.constructionPct}%.`);
      saveState();
      renderAll();
      showToast(`Đã cập nhật khối lượng thi công: ${proj.constructionPct}%`);
    });

    // Step inline editors
    container.querySelectorAll('[data-step]').forEach((input) => {
      input.addEventListener('change', () => {
        const stepNum = Number(input.dataset.step);
        const field = input.dataset.field;
        const stepObj = proj.steps.find((x) => x.step === stepNum);
        if (!stepObj) return;
        stepObj[field] = input.value;

        // Auto-fill actualDate when marked complete
        if (field === 'status' && input.value === 'hoan_thanh' && !stepObj.actualDate) {
          stepObj.actualDate = todayISO();
        }
        // Auto-sync overall project status smartly
        if (field === 'status') {
          if (proj.steps.some((s) => s.status === 'vuong_mac')) proj.status = 'vuong_mac';
          else if (proj.steps.some((s) => s.status === 'cham_tien_do')) proj.status = 'cham_tien_do';
          else if (proj.steps.find((s) => s.step === 9)?.status === 'hoan_thanh') proj.status = 'hoan_thanh';
          else proj.status = 'dung_tien_do';
        }

        addHistory(proj, `Cập nhật Bước ${stepNum} (${field === 'status' ? STEP_STATUS_META[input.value].label : field}).`);
        saveState();
        renderAll();
        showToast(`Đã lưu cập nhật Bước ${stepNum}`);
      });
    });

    // Quick "Complete & Advance" button
    container.querySelectorAll('[data-complete-step]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const stepNum = Number(btn.dataset.completeStep);
        const stepObj = proj.steps.find((x) => x.step === stepNum);
        if (!stepObj) return;
        stepObj.status = 'hoan_thanh';
        if (!stepObj.actualDate) stepObj.actualDate = todayISO();
        const nextStep = proj.steps.find((x) => x.step === stepNum + 1);
        if (nextStep && nextStep.status === 'chua_thuc_hien') {
          nextStep.status = 'dang_thuc_hien';
        }
        if (proj.steps.some((s) => s.status === 'vuong_mac')) proj.status = 'vuong_mac';
        else if (proj.steps.some((s) => s.status === 'cham_tien_do')) proj.status = 'cham_tien_do';
        else if (proj.steps.find((s) => s.step === 9)?.status === 'hoan_thanh') proj.status = 'hoan_thanh';
        else proj.status = 'dung_tien_do';
        state.highlightedStep = nextStep ? nextStep.step : stepNum;
        addHistory(proj, `Hoàn thành Bước ${stepNum}${nextStep ? ` và chuyển sang Bước ${nextStep.step}.` : '.'}`);
        saveState();
        renderAll();
        showToast(nextStep ? `Đã hoàn thành Bước ${stepNum} → chuyển sang Bước ${nextStep.step}` : `Đã hoàn thành Bước ${stepNum}`);
      });
    });

    if (state.highlightedStep) {
      const target = document.getElementById(`stepCard-${state.highlightedStep}`);
      if (target) target.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }

  function renderDetailInfoTab(proj, container) {
    container.innerHTML = `
      <form id="editProjectInfoForm" class="card">
        <div class="form-grid">
          <div class="form-group span-2">
            <label>Tên dự án / công trình</label>
            <input type="text" name="name" value="${esc(proj.name)}" required />
          </div>
          <div class="form-group">
            <label>Mã dự án</label>
            <input type="text" name="code" value="${esc(proj.code)}" required />
          </div>
          <div class="form-group">
            <label>Trạng thái tổng thể</label>
            <select name="status">
              <option value="dung_tien_do" ${proj.status === 'dung_tien_do' ? 'selected' : ''}>Đúng tiến độ</option>
              <option value="cham_tien_do" ${proj.status === 'cham_tien_do' ? 'selected' : ''}>Chậm tiến độ</option>
              <option value="vuong_mac" ${proj.status === 'vuong_mac' ? 'selected' : ''}>Có vướng mắc</option>
              <option value="hoan_thanh" ${proj.status === 'hoan_thanh' ? 'selected' : ''}>Đã hoàn thành</option>
            </select>
          </div>
          <div class="form-group">
            <label>Lĩnh vực</label>
            <select name="sector">
              ${['Giao thông - Hạ tầng', 'Giáo dục', 'Thủy lợi - Thoát nước', 'Văn hóa - Thể thao', 'Chỉnh trang đô thị', 'Hành chính công']
                .map((s) => `<option value="${s}" ${proj.sector === s ? 'selected' : ''}>${s}</option>`)
                .join('')}
            </select>
          </div>
          <div class="form-group">
            <label>Địa điểm (Khu phố)</label>
            <input type="text" name="location" value="${esc(proj.location)}" required />
          </div>
          <div class="form-group">
            <label>Tổng mức đầu tư (Triệu đồng)</label>
            <input type="number" name="totalBudget" step="0.1" value="${proj.totalBudget}" required />
          </div>
          <div class="form-group">
            <label>Kế hoạch vốn năm ${APP_CONFIG.fiscalYear} (Triệu đồng)</label>
            <input type="number" name="yearPlan" step="0.1" value="${proj.yearPlan}" required />
          </div>
          <div class="form-group">
            <label>Chủ đầu tư</label>
            <input type="text" name="investor" value="${esc(proj.investor || 'Ban Quản lý phường')}" />
          </div>
          <div class="form-group">
            <label>Nhóm dự án năm 2027</label>
            <select name="projectType">
              ${['Chuyển tiếp (KC 2026 → HT 2027)', 'Khởi công mới năm 2027', 'Thanh toán công trình quyết toán', 'Bổ sung từ nguồn chưa phân bổ']
                .map((t) => `<option value="${t}" ${proj.projectType === t ? 'selected' : ''}>${t}</option>`)
                .join('')}
            </select>
          </div>
          <div class="form-group">
            <label>Nguồn vốn ngân sách phường 2027</label>
            <select name="fundingSource">
              ${['Nguồn vốn cấp quyền sử dụng đất', 'Nguồn vốn đầu tư tập trung', 'Ngân sách tỉnh hỗ trợ mục tiêu', 'Nguồn tăng thu ngân sách phường']
                .map((f) => `<option value="${f}" ${proj.fundingSource === f ? 'selected' : ''}>${f}</option>`)
                .join('')}
            </select>
          </div>
          <div class="form-group">
            <label>Mức chi ĐTC 05 năm 2026–2030 (Triệu đồng)</label>
            <input type="number" name="mediumTermPlan" step="0.01" value="${proj.mediumTermPlan || 0}" />
          </div>
          <div class="form-group">
            <label>KH vốn năm 2026 (Triệu đồng)</label>
            <input type="number" name="plan2026" step="0.01" value="${proj.plan2026 || 0}" />
          </div>
          <div class="form-group">
            <label>QĐ phê duyệt chủ trương đầu tư</label>
            <input type="text" name="policyDecisionNo" value="${esc(proj.policyDecisionNo || '')}" />
          </div>
          <div class="form-group">
            <label>Quyết định đầu tư dự án / BCKTKT</label>
            <input type="text" name="decisionNo" value="${esc(proj.decisionNo || '')}" />
          </div>
          <div class="form-group span-2">
            <label>Điều kiện giao dự toán (Điều 60 Luật 59/2026/QH16)</label>
            <input type="text" name="legalCondition" value="${esc(proj.legalCondition || '')}" />
          </div>
          <div class="form-group">
            <label>Chuyên viên / Cán bộ phụ trách</label>
            <input type="text" name="officer" value="${esc(proj.officer)}" />
          </div>
          <div class="form-group">
            <label>Nhà thầu thi công</label>
            <input type="text" name="contractor" value="${esc(proj.contractor)}" />
          </div>
          <div class="form-group">
            <label>Đơn vị Tư vấn giám sát (TVGS)</label>
            <input type="text" name="supervisor" value="${esc(proj.supervisor)}" />
          </div>
          <div class="form-group">
            <label>Ngày phê duyệt / bắt đầu</label>
            <input type="date" name="startDate" value="${esc(proj.startDate)}" />
          </div>
          <div class="form-group">
            <label>Ngày dự kiến hoàn thành</label>
            <input type="date" name="endDate" value="${esc(proj.endDate)}" />
          </div>
          <div class="form-group span-2">
            <label>Quy mô & mục tiêu đầu tư</label>
            <textarea name="scale" rows="3">${esc(proj.scale)}</textarea>
          </div>
        </div>
        <div class="modal-footer">
          <button type="submit" class="btn btn-primary">Lưu thay đổi thông tin dự án</button>
        </div>
      </form>
    `;

    document.getElementById('editProjectInfoForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      proj.name = fd.get('name').trim();
      proj.code = fd.get('code').trim();
      proj.status = fd.get('status');
      proj.sector = fd.get('sector');
      proj.location = fd.get('location').trim();
      proj.totalBudget = Number(fd.get('totalBudget') || 0);
      proj.yearPlan = Number(fd.get('yearPlan') || 0);
      proj.investor = (fd.get('investor') || '').trim();
      proj.projectType = fd.get('projectType') || '';
      proj.fundingSource = (fd.get('fundingSource') || '').trim();
      proj.mediumTermPlan = Number(fd.get('mediumTermPlan') || 0);
      proj.plan2026 = Number(fd.get('plan2026') || 0);
      proj.policyDecisionNo = (fd.get('policyDecisionNo') || '').trim();
      proj.decisionNo = (fd.get('decisionNo') || '').trim();
      proj.legalCondition = (fd.get('legalCondition') || '').trim();
      proj.officer = fd.get('officer').trim();
      proj.contractor = fd.get('contractor').trim();
      proj.supervisor = fd.get('supervisor').trim();
      proj.startDate = fd.get('startDate');
      proj.endDate = fd.get('endDate');
      proj.scale = fd.get('scale').trim();

      addHistory(proj, 'Chỉnh sửa thông tin chung của dự án.');
      saveState();
      renderAll();
      showToast('Đã lưu thông tin dự án thành công');
    });
  }

  function renderDetailFinanceTab(proj, container) {
    const disbursed = getDisbursed(proj);
    const remaining = Math.max(0, Number(proj.yearPlan || 0) - disbursed);
    const pct = getDisbursePct(proj);

    container.innerHTML = `
      <div class="kpi-grid kpi-grid-3" style="margin-bottom:16px">
        <div class="kpi-card">
          <div class="kpi-label">Kế hoạch vốn năm ${APP_CONFIG.fiscalYear}</div>
          <div class="kpi-value" style="font-size:21px">${fmtMoney(proj.yearPlan)} tr</div>
        </div>
        <div class="kpi-card kpi-emerald">
          <div class="kpi-label">Lũy kế đã giải ngân (${pct}%)</div>
          <div class="kpi-value" style="font-size:21px;color:var(--emerald)">${fmtMoney(disbursed)} tr</div>
        </div>
        <div class="kpi-card kpi-amber">
          <div class="kpi-label">Còn lại phải giải ngân</div>
          <div class="kpi-value" style="font-size:21px;color:var(--amber)">${fmtMoney(remaining)} tr</div>
        </div>
      </div>

      <div class="card" style="margin-bottom:16px">
        <h3 class="card-title" style="margin-bottom:12px">Thêm đợt tạm ứng / thanh toán mới</h3>
        <form id="addDisburseInlineForm" class="step-fields">
          <div class="step-field">
            <label>Ngày giải ngân</label>
            <input type="date" name="date" value="${todayISO()}" required />
          </div>
          <div class="step-field">
            <label>Số chứng từ KBNN</label>
            <input type="text" name="voucher" placeholder="VD: KB-2027-0420" />
          </div>
          <div class="step-field">
            <label>Số tiền (Triệu đồng)</label>
            <input type="number" name="amount" min="0.1" step="0.1" required placeholder="VD: 350" />
          </div>
          <div class="step-field">
            <label>Nội dung đợt giải ngân</label>
            <input type="text" name="title" required placeholder="Thanh toán khối lượng đợt..." />
          </div>
          <div class="step-field span-4" style="display:flex;justify-content:flex-end">
            <button type="submit" class="btn btn-success btn-sm">+ Ghi nhận giải ngân</button>
          </div>
        </form>
      </div>

      <div class="card" style="padding:0;overflow:hidden">
        <div class="table-responsive">
          <table class="data-table">
            <thead>
              <tr>
                <th>Ngày</th>
                <th>Số chứng từ KBNN</th>
                <th>Nội dung đợt giải ngân</th>
                <th class="text-right">Số tiền (Triệu đồng)</th>
                <th class="text-center">Xóa</th>
              </tr>
            </thead>
            <tbody>
              ${
                (proj.disbursements || []).length === 0
                  ? '<tr><td colspan="5" class="empty-state">Chưa có đợt giải ngân nào.</td></tr>'
                  : proj.disbursements
                      .map(
                        (d) => `
                <tr>
                  <td class="tabular">${fmtDate(d.date)}</td>
                  <td><strong>${esc(d.voucher || '—')}</strong></td>
                  <td>${esc(d.title)}</td>
                  <td class="text-right tabular" style="font-weight:700;color:var(--emerald)">${fmtMoney(d.amount)}</td>
                  <td class="text-center">
                    <button class="btn btn-danger-outline btn-sm" data-del-disb="${d.id}">Xóa</button>
                  </td>
                </tr>`
                      )
                      .join('')
              }
            </tbody>
          </table>
        </div>
      </div>
    `;

    document.getElementById('addDisburseInlineForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const amount = Number(fd.get('amount') || 0);
      const title = fd.get('title').trim();
      const voucher = fd.get('voucher').trim();
      const date = fd.get('date');
      proj.disbursements.push({
        id: 'd-' + Date.now(),
        date,
        title,
        voucher,
        amount
      });
      addHistory(proj, `Ghi nhận giải ngân "${title}" số tiền ${fmtMoney(amount)} triệu đồng (${voucher || 'chưa có số CT'}).`);
      saveState();
      renderAll();
      showToast('Đã ghi nhận đợt giải ngân mới');
    });

    container.querySelectorAll('[data-del-disb]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.delDisb;
        const target = proj.disbursements.find((x) => x.id === id);
        if (!target || !confirm(`Xóa đợt giải ngân "${target.title}" (${fmtMoney(target.amount)} tr)?`)) return;
        proj.disbursements = proj.disbursements.filter((x) => x.id !== id);
        addHistory(proj, `Xóa đợt giải ngân "${target.title}" (${fmtMoney(target.amount)} tr).`);
        saveState();
        renderAll();
        showToast('Đã xóa đợt giải ngân', 'info');
      });
    });
  }

  function renderDetailIssuesTab(proj, container) {
    container.innerHTML = `
      <div class="card" style="margin-bottom:16px">
        <h3 class="card-title" style="margin-bottom:10px">Phản ánh vướng mắc mới / Ghi bút phê chỉ đạo</h3>
        <form id="addIssueForm">
          <div class="form-grid">
            <div class="form-group span-2">
              <label>Nội dung vướng mắc / đề xuất tháo gỡ</label>
              <textarea name="content" rows="2" required placeholder="Mô tả rõ vướng mắc về GPMB, thủ tục, thời tiết, năng lực nhà thầu..."></textarea>
            </div>
            <div class="form-group">
              <label>Ý kiến chỉ đạo / Bút phê của Chủ tịch (nếu có)</label>
              <input type="text" name="directive" placeholder="Giao cán bộ/tổ công tác xử lý..." />
            </div>
            <div class="form-group">
              <label>Thời hạn xử lý</label>
              <input type="date" name="deadline" />
            </div>
          </div>
          <div style="display:flex;justify-content:flex-end;margin-top:8px">
            <button type="submit" class="btn btn-primary btn-sm">+ Lưu vướng mắc / Chỉ đạo</button>
          </div>
        </form>
      </div>

      <div class="directives-board">
        ${
          (proj.issues || []).length === 0
            ? '<div class="card empty-state">Dự án hiện không có vướng mắc nào được ghi nhận.</div>'
            : proj.issues
                .map((iss) => {
                  const isOpen = iss.status === 'open';
                  return `
                    <div class="directive-card ${isOpen ? 'open' : 'resolved'}">
                      <div class="directive-head">
                        <div style="font-size:12px;color:var(--slate-500)">
                          Phản ánh bởi: <strong>${esc(iss.reporter)}</strong> • Ngày ${fmtDate(iss.date)} ${iss.deadline ? `• Hạn xử lý: <strong>${fmtDate(iss.deadline)}</strong>` : ''}
                        </div>
                        <div style="display:flex;gap:6px;align-items:center">
                          <span class="badge ${isOpen ? 'badge-warning' : 'badge-success'}">${isOpen ? 'Chưa xử lý' : 'Đã giải quyết'}</span>
                          <button class="btn btn-outline btn-sm" data-toggle-issue="${iss.id}">
                            ${isOpen ? 'Đánh dấu đã xử lý' : 'Mở lại'}
                          </button>
                        </div>
                      </div>
                      <div class="directive-body"><strong>Vướng mắc:</strong> ${esc(iss.content)}</div>
                      <div class="form-group" style="margin-top:8px">
                        <label style="font-size:11.5px;color:var(--primary)">Bút phê / Chỉ đạo của Chủ tịch UBND phường (chỉnh sửa trực tiếp & nhấn Lưu)</label>
                        <div style="display:flex;gap:8px">
                          <input type="text" id="dirInput-${iss.id}" value="${esc(iss.directive || '')}" placeholder="Nhập chỉ đạo của Chủ tịch UBND phường..." style="flex:1" />
                          <button class="btn btn-primary btn-sm" data-save-dir="${iss.id}">Lưu bút phê</button>
                        </div>
                      </div>
                    </div>
                  `;
                })
                .join('')
        }
      </div>
    `;

    document.getElementById('addIssueForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      proj.issues.unshift({
        id: 'iss-' + Date.now(),
        date: todayISO(),
        reporter: ROLES[state.currentRole].label,
        content: fd.get('content').trim(),
        directive: fd.get('directive').trim(),
        deadline: fd.get('deadline'),
        status: 'open'
      });
      if (proj.status === 'dung_tien_do') proj.status = 'vuong_mac';
      addHistory(proj, 'Ghi nhận vướng mắc / đề xuất tháo gỡ mới.');
      saveState();
      renderAll();
      showToast('Đã lưu vướng mắc mới');
    });

    container.querySelectorAll('[data-save-dir]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.saveDir;
        const iss = proj.issues.find((x) => x.id === id);
        if (!iss) return;
        iss.directive = document.getElementById(`dirInput-${id}`).value.trim();
        addHistory(proj, `Cập nhật bút phê chỉ đạo: "${iss.directive}".`);
        saveState();
        renderAll();
        showToast('Đã lưu bút phê chỉ đạo của Chủ tịch');
      });
    });

    container.querySelectorAll('[data-toggle-issue]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.toggleIssue;
        const iss = proj.issues.find((x) => x.id === id);
        if (!iss) return;
        iss.status = iss.status === 'open' ? 'resolved' : 'open';
        addHistory(proj, iss.status === 'resolved' ? 'Đánh dấu vướng mắc đã được giải quyết.' : 'Mở lại theo dõi vướng mắc.');
        saveState();
        renderAll();
        showToast(iss.status === 'resolved' ? 'Đã đánh dấu xử lý xong vướng mắc' : 'Đã mở lại vướng mắc', 'info');
      });
    });
  }

  function renderDetailHistoryTab(proj, container) {
    const logs = proj.history || [];
    container.innerHTML = `
      <div class="audit-list">
        ${
          logs.length === 0
            ? '<div class="card empty-state">Chưa có lịch sử cập nhật.</div>'
            : logs
                .map(
                  (h) => `
          <div class="audit-item">
            <div><span class="audit-role">${esc(h.role)}:</span> ${esc(h.text)}</div>
            <div class="audit-time tabular">${esc(h.time)}</div>
          </div>`
                )
                .join('')
        }
      </div>
    `;
  }

  // =======================================================================
  // EXPORT CSV / JSON & PRINT REPORT
  // =======================================================================
  function exportCSV() {
    const headers = [
      'Mã dự án', 'Danh mục dự án', 'Chủ đầu tư', 'Nhóm dự án 2027', 'Nguồn vốn',
      'QĐ phê duyệt chủ trương ĐT', 'Quyết định đầu tư dự án', 'TMĐT (trđ)',
      'Mức chi 05 năm 2026-2030 (trđ)', 'KH vốn 2026 (trđ)', 'Dự toán chi ĐTC 2027 (trđ)',
      'Đã giải ngân 2027 (trđ)', 'Tỷ lệ giải ngân (%)', 'Khối lượng TC (%)',
      'Bước hiện tại', 'Trạng thái', 'Điều kiện giao dự toán (Điều 60 Luật 59)'
    ];
    const rows = state.projects.map((p) => [
      p.code, p.name, p.investor || 'Ban Quản lý phường', p.projectType || '', p.fundingSource,
      p.policyDecisionNo || '', p.decisionNo || '', p.totalBudget,
      p.mediumTermPlan || 0, p.plan2026 || 0, p.yearPlan,
      getDisbursed(p), getDisbursePct(p), p.constructionPct || 0,
      `Bước ${getCurrentStep(p)}/10`, PROJECT_STATUS_META[p.status].label, p.legalCondition || ''
    ]);

    const csvLines = [headers, ...rows].map((row) =>
      row.map((cell) => `"${String(cell ?? '').replace(/"/g, '""')}"`).join(',')
    );
    const blob = new Blob(['\uFEFF' + csvLines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    downloadBlob(blob, `Bao_cao_Dau_tu_cong_Quy_Nhon_Dong_${todayISO()}.csv`);
    showToast('Đã xuất file Excel (CSV) chuẩn tiếng Việt');
  }

  function exportJSON() {
    const blob = new Blob([JSON.stringify(state.projects, null, 2)], { type: 'application/json' });
    downloadBlob(blob, `Du_lieu_Dau_tu_cong_Quy_Nhon_Dong_${todayISO()}.json`);
    showToast('Đã sao lưu toàn bộ dữ liệu ra file .json');
  }

  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  function printSummaryReport() {
    const totalBudget = state.projects.reduce((s, p) => s + Number(p.totalBudget || 0), 0);
    const totalPlan = state.projects.reduce((s, p) => s + Number(p.yearPlan || 0), 0);
    const totalDisbursed = state.projects.reduce((s, p) => s + getDisbursed(p), 0);
    const totalPct = totalPlan > 0 ? Math.round((totalDisbursed / totalPlan) * 1000) / 10 : 0;

    document.getElementById('printArea').innerHTML = `
      <div class="print-header">
        <div>
          <strong>${APP_CONFIG.committee}</strong><br/>
          Số: ..... /BC-UBND
        </div>
        <div>
          <strong>CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</strong><br/>
          <u>Độc lập - Tự do - Hạnh phúc</u><br/>
          <em>Quy Nhơn Đông, ngày ${fmtDate(todayISO())}</em>
        </div>
      </div>
      <div class="print-title">BÁO CÁO TÌNH HÌNH THỰC HIỆN DỰ ÁN VÀ GIẢI NGÂN VỐN ĐẦU TƯ CÔNG NĂM ${APP_CONFIG.fiscalYear}</div>
      <div class="print-subtitle">Địa bàn ${APP_CONFIG.locality} (Đơn vị tính: Triệu đồng)</div>
      <table class="print-table">
        <thead>
          <tr>
            <th>STT</th>
            <th>Tên dự án / Công trình</th>
            <th>Bước hiện tại</th>
            <th>TMĐT</th>
            <th>KH vốn ${APP_CONFIG.fiscalYear}</th>
            <th>Đã giải ngân</th>
            <th>Tỷ lệ (%)</th>
            <th>KL TC (%)</th>
            <th>Trạng thái / Vướng mắc</th>
          </tr>
        </thead>
        <tbody>
          ${state.projects
            .map((p, idx) => {
              const d = getDisbursed(p);
              const pct = getDisbursePct(p);
              const openIss = (p.issues || []).find((i) => i.status === 'open');
              return `
                <tr>
                  <td style="text-align:center">${idx + 1}</td>
                  <td><strong>${esc(p.name)}</strong><br/><small>${esc(p.location)} — ${esc(p.decisionNo)}</small></td>
                  <td>Bước ${getCurrentStep(p)}/10 (${esc(STEP_TEMPLATES[getCurrentStep(p) - 1].short)})</td>
                  <td style="text-align:right">${fmtMoney(p.totalBudget)}</td>
                  <td style="text-align:right">${fmtMoney(p.yearPlan)}</td>
                  <td style="text-align:right">${fmtMoney(d)}</td>
                  <td style="text-align:right">${pct}%</td>
                  <td style="text-align:right">${p.constructionPct || 0}%</td>
                  <td>${PROJECT_STATUS_META[p.status].label}${openIss ? '<br/><small>Vướng: ' + esc(openIss.content) + '</small>' : ''}</td>
                </tr>
              `;
            })
            .join('')}
          <tr>
            <td colspan="3" style="text-align:center"><strong>TỔNG CỘNG (${state.projects.length} dự án)</strong></td>
            <td style="text-align:right"><strong>${fmtMoney(totalBudget)}</strong></td>
            <td style="text-align:right"><strong>${fmtMoney(totalPlan)}</strong></td>
            <td style="text-align:right"><strong>${fmtMoney(totalDisbursed)}</strong></td>
            <td style="text-align:right"><strong>${totalPct}%</strong></td>
            <td colspan="2"></td>
          </tr>
        </tbody>
      </table>
      <div class="print-sign">
        <div><strong>NGƯỜI LẬP BÁO CÁO</strong><br/><em>(Ký, ghi rõ họ tên)</em></div>
        <div><strong>TM. ỦY BAN NHÂN DÂN PHƯỜNG</strong><br/><strong>CHỦ TỊCH</strong><br/><br/><br/></div>
      </div>
    `;
    window.print();
  }

  function printSingleProject(proj) {
    document.getElementById('printArea').innerHTML = `
      <div class="print-header">
        <div><strong>${APP_CONFIG.committee}</strong><br/>PHIẾU THEO DÕI DỰ ÁN ĐẦU TƯ CÔNG</div>
        <div><strong>CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</strong><br/><u>Độc lập - Tự do - Hạnh phúc</u></div>
      </div>
      <div class="print-title">${esc(proj.name)}</div>
      <div class="print-subtitle">Mã dự án: ${esc(proj.code)} • Địa điểm: ${esc(proj.location)} • Ngày in: ${fmtDate(todayISO())}</div>
      <table class="print-table">
        <tr><th style="width:24%">Quyết định phê duyệt</th><td>${esc(proj.decisionNo)}</td><th style="width:20%">Nguồn vốn</th><td>${esc(proj.fundingSource)}</td></tr>
        <tr><th>Tổng mức đầu tư</th><td>${fmtMoney(proj.totalBudget)} triệu đồng</td><th>KH vốn ${APP_CONFIG.fiscalYear}</th><td>${fmtMoney(proj.yearPlan)} triệu đồng</td></tr>
        <tr><th>Đã giải ngân</th><td>${fmtMoney(getDisbursed(proj))} triệu đồng (${getDisbursePct(proj)}%)</td><th>Khối lượng TC</th><td>${proj.constructionPct || 0}%</td></tr>
        <tr><th>Nhà thầu thi công</th><td>${esc(proj.contractor)}</td><th>Cán bộ phụ trách</th><td>${esc(proj.officer)}</td></tr>
      </table>
      <h4 style="margin:10px 0 6px">TIẾN ĐỘ 10 BƯỚC QUY TRÌNH ĐẦU TƯ CÔNG (LUẬT NSNN 59/2026/QH16)</h4>
      <table class="print-table">
        <thead><tr><th>Bước</th><th>Trạng thái</th><th>Số QĐ / Văn bản</th><th>Ngày KH</th><th>Ngày HT</th><th>Ghi chú</th></tr></thead>
        <tbody>
          ${STEP_TEMPLATES.map((tpl) => {
            const s = proj.steps.find((x) => x.step === tpl.step) || { step: tpl.step, status: 'chua_thuc_hien', planDate: '', actualDate: '', docRef: '', owner: '', note: '' };
            return `<tr><td>${esc(tpl.name)}</td><td>${STEP_STATUS_META[s.status].label}</td><td>${esc(s.docRef)}</td><td>${fmtDate(s.planDate)}</td><td>${fmtDate(s.actualDate)}</td><td>${esc(s.note)}</td></tr>`;
          }).join('')}
        </tbody>
      </table>
      <div class="print-sign">
        <div><strong>CÁN BỘ PHỤ TRÁCH</strong><br/><br/>${esc(proj.officer)}</div>
        <div><strong>CHỦ TỊCH UBND PHƯỜNG</strong><br/><em>(Ký duyệt / Bút phê)</em></div>
      </div>
    `;
    window.print();
  }

  // =======================================================================
  // EVENT BINDINGS
  // =======================================================================
  function switchView(viewName) {
    if (viewName === 'members' && !(authState.token && authState.role === 'chutich')) {
      showToast('Chỉ Chủ tịch UBND phường mới có quyền truy cập mục quản lý thành viên.', 'warning');
      viewName = 'dashboard';
    }
    state.currentView = viewName;
    document.querySelectorAll('.nav-item[data-view]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.view === viewName);
    });
    document.querySelectorAll('.view-section').forEach((sec) => {
      sec.classList.toggle('active', sec.id === `view-${viewName}`);
    });
    const titles = {
      dashboard: ['Tổng quan điều hành Đầu tư công', `Địa bàn ${APP_CONFIG.locality} — Kế hoạch năm ${APP_CONFIG.fiscalYear}`],
      projects: ['Danh mục dự án Đầu tư công', 'Theo dõi chi tiết từ QĐ phê duyệt đến nghiệm thu, quyết toán'],
      disbursement: ['Tiến độ giải ngân qua Kho bạc Nhà nước', `Tổng hợp tạm ứng, thanh toán khối lượng năm ${APP_CONFIG.fiscalYear}`],
      directives: ['Vướng mắc & Bút phê chỉ đạo của Chủ tịch', 'Phối hợp tháo gỡ khó khăn GPMB, thủ tục và thi công'],
      members: ['Quản lý thành viên & Phân quyền', 'Duyệt tài khoản mới đăng nhập và cấp vai trò thao tác trên hệ thống']
    };
    document.getElementById('pageTitle').textContent = titles[viewName][0];
    document.getElementById('pageSubtitle').textContent = titles[viewName][1];
    document.getElementById('sidebar').classList.remove('open');
    const sbBg = document.getElementById('sidebarBackdrop'); if (sbBg) sbBg.hidden = true;
  }

  function bindEvents() {
    // Sidebar navigation
    document.querySelectorAll('.nav-item[data-view]').forEach((btn) => {
      btn.addEventListener('click', () => switchView(btn.dataset.view));
    });
    document.querySelectorAll('[data-goto]').forEach((btn) => {
      btn.addEventListener('click', () => switchView(btn.dataset.goto));
    });

    // Mobile menu drawer + backdrop
    const sidebarEl = document.getElementById('sidebar');
    const sidebarBackdropEl = document.getElementById('sidebarBackdrop');
    const closeMobileSidebar = () => {
      sidebarEl.classList.remove('open');
      if (sidebarBackdropEl) sidebarBackdropEl.hidden = true;
    };
    const openMobileSidebar = () => {
      sidebarEl.classList.add('open');
      if (sidebarBackdropEl) sidebarBackdropEl.hidden = false;
    };
    document.getElementById('mobileMenuBtn').addEventListener('click', () => {
      if (sidebarEl.classList.contains('open')) closeMobileSidebar();
      else openMobileSidebar();
    });
    const sidebarCloseBtn = document.getElementById('sidebarCloseBtn');
    if (sidebarCloseBtn) sidebarCloseBtn.addEventListener('click', closeMobileSidebar);
    if (sidebarBackdropEl) sidebarBackdropEl.addEventListener('click', closeMobileSidebar);

    // Role switcher
    const roleSelect = document.getElementById('roleSelect');
    roleSelect.addEventListener('change', () => {
      state.currentRole = roleSelect.value;
      document.getElementById('roleHint').textContent = ROLES[state.currentRole].hint;
      showToast(`Đang thao tác với vai trò: ${ROLES[state.currentRole].label}`, 'info');
    });

    // Global search
    document.getElementById('globalSearch').addEventListener('input', (e) => {
      state.searchQuery = e.target.value;
      if (state.currentView !== 'projects' && state.searchQuery.trim().length > 0) {
        switchView('projects');
      }
      renderProjectsView();
    });

    // Filters
    ['filterStatus', 'filterSource', 'filterType', 'filterSector', 'filterStep', 'sortProjects'].forEach((id) => {
      document.getElementById(id).addEventListener('change', (e) => {
        if (id === 'filterStatus') state.filterStatus = e.target.value;
        if (id === 'filterSource') state.filterSource = e.target.value;
        if (id === 'filterType') state.filterType = e.target.value;
        if (id === 'filterSector') state.filterSector = e.target.value;
        if (id === 'filterStep') state.filterStep = e.target.value;
        if (id === 'sortProjects') state.sortBy = e.target.value;
        renderProjectsView();
      });
    });

    // View mode toggle
    document.getElementById('viewModeTable').addEventListener('click', () => {
      state.viewMode = 'table';
      document.getElementById('viewModeTable').classList.add('active');
      document.getElementById('viewModeCards').classList.remove('active');
      renderProjectsView();
    });
    document.getElementById('viewModeCards').addEventListener('click', () => {
      state.viewMode = 'cards';
      document.getElementById('viewModeCards').classList.add('active');
      document.getElementById('viewModeTable').classList.remove('active');
      renderProjectsView();
    });
    const clearFiltersBtn = document.getElementById('btnClearFilters');
    if (clearFiltersBtn) clearFiltersBtn.addEventListener('click', clearProjectFilters);

    // Issue filter pills
    document.getElementById('issueFilterPills').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-issue-filter]');
      if (!btn) return;
      state.issueFilter = btn.dataset.issueFilter;
      document.querySelectorAll('#issueFilterPills .pill').forEach((p) => p.classList.toggle('active', p === btn));
      renderDirectivesView();
    });
    document.getElementById('memberFilterPills')?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-member-filter]');
      if (!btn) return;
      state.memberFilter = btn.dataset.memberFilter;
      document.querySelectorAll('#memberFilterPills .pill').forEach((p) => p.classList.toggle('active', p === btn));
      renderMembersView();
    });

    // Delegated clicks to open project detail
    document.addEventListener('click', (e) => {
      const openEl = e.target.closest('[data-open-project]');
      if (openEl) {
        openProjectDetail(openEl.dataset.openProject, openEl.dataset.openTab || 'steps');
        return;
      }
      const jumpEl = e.target.closest('[data-jump-step]');
      if (jumpEl && state.selectedProjectId) {
        state.selectedTab = 'steps';
        state.highlightedStep = Number(jumpEl.dataset.jumpStep);
        const proj = state.projects.find((p) => p.id === state.selectedProjectId);
        if (proj) renderProjectDetail(proj);
      }
    });

    // Drawer tabs & actions
    document.querySelectorAll('.drawer-tab').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.selectedTab = btn.dataset.tab;
        state.highlightedStep = null;
        const proj = state.projects.find((p) => p.id === state.selectedProjectId);
        if (proj) renderProjectDetail(proj);
      });
    });

    document.getElementById('btnCloseDetail').addEventListener('click', closeProjectDetail);
    document.getElementById('projectDetailBackdrop').addEventListener('click', (e) => {
      if (e.target.id === 'projectDetailBackdrop') closeProjectDetail();
    });

    document.getElementById('btnPrintSingleProject').addEventListener('click', () => {
      const proj = state.projects.find((p) => p.id === state.selectedProjectId);
      if (proj) printSingleProject(proj);
    });

    document.getElementById('btnDeleteProject').addEventListener('click', () => {
      const proj = state.projects.find((p) => p.id === state.selectedProjectId);
      if (!proj || !confirm(`Bạn chắc chắn muốn xóa dự án "${proj.name}" khỏi hệ thống?`)) return;
      state.projects = state.projects.filter((p) => p.id !== proj.id);
      saveState();
      closeProjectDetail();
      renderAll();
      showToast('Đã xóa dự án khỏi danh mục', 'warning');
    });

    // Add Project Modal
    const addBackdrop = document.getElementById('addProjectBackdrop');
    document.getElementById('btnAddProject').addEventListener('click', () => {
      document.getElementById('newCode').value = `QND-${APP_CONFIG.fiscalYear}-${String(state.projects.length + 1).padStart(2, '0')}`;
      document.getElementById('newStartDate').value = todayISO();
      document.getElementById('newEndDate').value = `${APP_CONFIG.fiscalYear}-12-30`;
      addBackdrop.hidden = false;
    });
    document.getElementById('btnCloseAddModal').addEventListener('click', () => (addBackdrop.hidden = true));
    document.getElementById('btnCancelAdd').addEventListener('click', () => (addBackdrop.hidden = true));
    addBackdrop.addEventListener('click', (e) => {
      if (e.target === addBackdrop) addBackdrop.hidden = true;
    });

    document.getElementById('addProjectForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const decisionNo = document.getElementById('newDecisionNo').value.trim();
      const startDate = document.getElementById('newStartDate').value;
      const newProj = {
        id: 'proj-' + Date.now(),
        code: document.getElementById('newCode').value.trim(),
        name: document.getElementById('newName').value.trim(),
        investor: document.getElementById('newInvestor').value.trim() || 'Ban Quản lý phường',
        projectType: document.getElementById('newProjectType').value,
        sector: document.getElementById('newSector').value,
        location: document.getElementById('newLocation').value.trim(),
        fundingSource: document.getElementById('newFundingSource').value,
        totalBudget: Number(document.getElementById('newTotalBudget').value || 0),
        prevDisbursed2025: 0,
        mediumTermPlan: Number(document.getElementById('newMediumTermPlan').value || 0),
        plan2026: Number(document.getElementById('newPlan2026').value || 0),
        yearPlan: Number(document.getElementById('newYearPlan').value || 0),
        constructionPct: 0,
        status: 'dung_tien_do',
        policyDecisionNo: document.getElementById('newPolicyDecisionNo').value.trim(),
        decisionNo: decisionNo || 'Đang hoàn thiện số QĐ',
        legalCondition: document.getElementById('newLegalCondition').value.trim(),
        officer: document.getElementById('newOfficer').value.trim(),
        contractor: document.getElementById('newContractor').value.trim() || 'Chưa lựa chọn',
        supervisor: document.getElementById('newSupervisor').value.trim() || 'Chưa lựa chọn',
        startDate,
        endDate: document.getElementById('newEndDate').value,
        scale: document.getElementById('newScale').value.trim(),
        steps: window.makeDefaultSteps(decisionNo, startDate),
        disbursements: [],
        issues: [],
        history: [{ time: nowTimestamp(), role: ROLES[state.currentRole].label, text: 'Khởi tạo hồ sơ dự án mới trên hệ thống.' }]
      };
      state.projects.unshift(newProj);
      saveState();
      e.target.reset();
      addBackdrop.hidden = true;
      renderAll();
      openProjectDetail(newProj.id, 'steps');
      showToast('Đã khởi tạo dự án mới thành công');
    });

    // Quick Disbursement Modal
    const qdBackdrop = document.getElementById('quickDisburseBackdrop');
    document.getElementById('btnQuickDisburse').addEventListener('click', () => {
      if (state.projects.length === 0) {
        showToast('Chưa có dự án nào. Vui lòng bấm "Thêm dự án mới" trước.', 'warning');
        return;
      }
      const sel = document.getElementById('qdProject');
      sel.innerHTML = state.projects
        .map((p) => {
          const full = `${p.code} — ${p.name}`;
          const label = full.length > 68 ? full.slice(0, 68).replace(/\s+\S*$/, '') + '…' : full;
          return `<option value="${p.id}" title="${esc(full)}">${esc(label)}</option>`;
        })
        .join('');
      document.getElementById('qdDate').value = todayISO();
      qdBackdrop.hidden = false;
    });
    document.getElementById('btnCloseQuickDisburse').addEventListener('click', () => (qdBackdrop.hidden = true));
    document.getElementById('btnCancelQuickDisburse').addEventListener('click', () => (qdBackdrop.hidden = true));

    document.getElementById('quickDisburseForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const proj = state.projects.find((p) => p.id === document.getElementById('qdProject').value);
      if (!proj) return;
      const amount = Number(document.getElementById('qdAmount').value || 0);
      const title = document.getElementById('qdTitle').value.trim();
      const voucher = document.getElementById('qdVoucher').value.trim();
      proj.disbursements.push({
        id: 'd-' + Date.now(),
        date: document.getElementById('qdDate').value,
        title,
        voucher,
        amount
      });
      addHistory(proj, `Ghi nhận giải ngân "${title}" số tiền ${fmtMoney(amount)} triệu đồng.`);
      saveState();
      e.target.reset();
      qdBackdrop.hidden = true;
      renderAll();
      showToast(`Đã ghi nhận giải ngân ${fmtMoney(amount)} tr cho ${proj.code}`);
    });

    // Reports & Backup
    document.getElementById('btnPrintReport').addEventListener('click', printSummaryReport);
    document.getElementById('btnExportCSV').addEventListener('click', exportCSV);
    document.getElementById('btnExportJSON').addEventListener('click', exportJSON);
    document.getElementById('btnImportJSON').addEventListener('click', () => document.getElementById('jsonFileInput').click());
    document.getElementById('jsonFileInput').addEventListener('change', (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const data = JSON.parse(reader.result);
          if (!Array.isArray(data)) throw new Error('File không đúng định dạng danh sách dự án.');
          state.projects = data.map(normalizeProjectSteps);
          saveState();
          renderAll();
          showToast(`Đã nhập thành công ${data.length} dự án từ file .json`);
        } catch (err) {
          alert('Lỗi đọc file JSON: ' + err.message);
        }
      };
      reader.readAsText(file);
      e.target.value = '';
    });

    document.getElementById('btnResetDemo').addEventListener('click', () => {
      const answer = prompt(
        'Thao tác này sẽ ghi đè toàn bộ danh mục hiện tại bằng danh mục chuẩn 2027 (5 khoản mục / 29.000 trđ).\nĐể xác nhận, vui lòng nhập chính xác: KHOI PHUC'
      );
      if (answer === null) return;
      if (answer.trim().toUpperCase() !== 'KHOI PHUC') {
        showToast('Đã hủy khôi phục (mã xác nhận chưa đúng).', 'warning');
        return;
      }
      state.projects = JSON.parse(JSON.stringify(window.SAMPLE_PROJECTS));
      saveState();
      renderAll();
      showToast('Đã khôi phục danh mục chính thức năm 2027', 'info');
    });


    // Cloud Sync Modal & Listeners
    const syncBackdrop = document.getElementById('syncModalBackdrop');
    const openSyncModal = () => {
      document.getElementById('syncUrlInput').value = syncState.url || '';
      updateSyncUI();
      syncBackdrop.hidden = false;
    };
    document.getElementById('btnSyncStatus').addEventListener('click', openSyncModal);
    document.getElementById('btnCloseSyncModal').addEventListener('click', () => (syncBackdrop.hidden = true));
    syncBackdrop.addEventListener('click', (e) => {
      if (e.target === syncBackdrop) syncBackdrop.hidden = true;
    });

    document.getElementById('syncConfigForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const val = document.getElementById('syncUrlInput').value.trim();
      if (!val || !val.startsWith('https://script.google.com/')) {
        showToast('Vui lòng nhập đúng link Web App Google Apps Script (bắt đầu bằng https://script.google.com/)', 'warning');
        return;
      }
      localStorage.setItem(APP_CONFIG.syncUrlStorageKey, val);
      syncState.url = val;
      syncState.lastUpdatedAt = '';
      startCloudSyncLoop();
      showToast('Đã lưu link đồng bộ — đang kết nối Google Sheets...', 'info');
    });

    document.getElementById('btnManualSyncNow').addEventListener('click', () => {
      if (!syncState.url) {
        showToast('Chưa có đường link đồng bộ', 'warning');
        return;
      }
      pullFromCloud(true);
    });

    document.getElementById('btnForcePushCloud').addEventListener('click', () => {
      if (!syncState.url) {
        showToast('Chưa có đường link đồng bộ', 'warning');
        return;
      }
      if (!confirm('Đẩy toàn bộ dữ liệu hiện tại trên máy bạn lên Google Sheets (ghi đè bản trên Sheets)?')) return;
      pushToCloudNow(false);
    });

    document.getElementById('btnDisconnectSync').addEventListener('click', () => {
      localStorage.removeItem(APP_CONFIG.syncUrlStorageKey);
      clearInterval(syncState.pollTimer);
      clearTimeout(syncState.pushTimer);
      syncState.url = '';
      syncState.status = 'offline';
      syncState.lastUpdatedAt = '';
      document.getElementById('syncUrlInput').value = '';
      updateSyncUI();
      showToast('Đã ngắt đồng bộ Cloud (quay về lưu cục bộ)', 'info');
    });

    document.getElementById('btnCopyShareLink').addEventListener('click', async () => {
      const inp = document.getElementById('shareLinkOutput');
      if (!inp.value) return;
      try {
        await navigator.clipboard.writeText(inp.value);
        showToast('Đã sao chép link chia sẻ kèm cấu hình đồng bộ');
      } catch (e) {
        inp.select();
        document.execCommand('copy');
        showToast('Đã sao chép link chia sẻ');
      }
    });

    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && syncState.url) pullFromCloud(false);
    });
    document.addEventListener('focusout', () => {
      setTimeout(applyPendingRemoteIfAny, 250);
    });

    // Google Sign-In / Logout modal listeners
    const loginBackdrop = document.getElementById('loginModalBackdrop');
    const closeLogin = () => { if (loginBackdrop) loginBackdrop.hidden = true; };
    document.getElementById('btnOpenLoginModal')?.addEventListener('click', () => openLoginModal(''));
    document.getElementById('btnCloseLoginModal')?.addEventListener('click', closeLogin);
    document.getElementById('btnCancelLogin')?.addEventListener('click', closeLogin);
    loginBackdrop?.addEventListener('click', (e) => {
      if (e.target === loginBackdrop) closeLogin();
    });
    document.getElementById('btnSubmitLogin')?.addEventListener('click', async () => {
      const errEl = document.getElementById('loginErrorMsg');
      const wrap = document.getElementById('loginFallbackLinkWrap');
      const link = document.getElementById('loginFallbackLink');
      const btn = document.getElementById('btnSubmitLogin');
      if (errEl) errEl.hidden = true;
      if (wrap) wrap.hidden = true;
      if (!window.firebaseBackend) {
        if (errEl) {
          errEl.textContent = 'Đang khởi tạo dịch vụ đăng nhập, vui lòng thử lại sau giây lát.';
          errEl.hidden = false;
        }
        return;
      }
      if (btn) {
        btn.disabled = true;
        btn.textContent = 'Đang mở đăng nhập...';
      }
      try {
        const user = await window.firebaseBackend.signInGoogle();
        if (user) {
          closeLogin();
          showToast(`Đã đăng nhập: ${user.displayName || user.email}`);
        }
      } catch (err) {
        if (errEl) {
          errEl.textContent = err?.code === 'auth/unauthorized-domain'
            ? 'Tên miền này chưa được cấp phép đăng nhập. Vui lòng chờ khoảng 60 giây rồi tải lại trang.'
            : 'Chưa thể mở cửa sổ đăng nhập Google (' + (err?.code || err?.message || 'lỗi không xác định') + ').';
          errEl.hidden = false;
        }
        if (err?.standaloneUrl && wrap && link) {
          link.href = err.standaloneUrl;
          wrap.hidden = false;
        }
      } finally {
        if (btn) {
          btn.disabled = false;
          btn.textContent = 'Đăng nhập với Google';
        }
      }
    });
    document.getElementById('btnAuthLogout')?.addEventListener('click', async () => {
      clearAuthSession();
      updateAuthUI();
      if (window.firebaseBackend) {
        try {
          await window.firebaseBackend.signOutGoogle();
        } catch (e) {}
      }
      showToast('Đã đăng xuất', 'info');
    });

  }

  function setupFirebaseBridge() {
    if (!window.firebaseBackend) return;
    window.firebaseBackend.setCallbacks({
      onAuth: (user, profile) => {
        if (!user) {
          clearAuthSession();
          updateAuthUI();
          renderAll();
          return;
        }
        clearInterval(syncState.pollTimer);
        authState.authRequiredByServer = true;
        authState.token = user.uid;
        authState.role = profile?.role || 'nhathau';
        authState.name = profile?.displayName || user.displayName || user.email || 'Cán bộ';
        if (ROLES[authState.role]) state.currentRole = authState.role;
        syncState.url = 'cloud';
        syncState.status = 'synced';
        syncState.lastSyncLabel = fmtTimeShort(new Date());
        updateAuthUI();
        updateSyncUI();
        renderAll();
      },
      onData: (projects) => {
        if (Array.isArray(projects) && projects.length > 0) {
          state.projects = projects.map(normalizeProjectSteps);
          saveLocalOnly();
          syncState.status = 'synced';
          syncState.lastSyncLabel = fmtTimeShort(new Date());
          updateSyncUI();
          renderAll();
        }
      },
      onUsers: (users) => {
        state.members = Array.isArray(users) ? users : [];
        updateSidebarBadges();
        renderMembersView();
      },
      onError: () => {
        syncState.status = 'error';
        syncState.lastError = 'Không đủ quyền truy cập dữ liệu.';
        updateSyncUI();
      }
    });
    window.firebaseBackend.init().catch((err) => {
      console.warn('Chưa khởi tạo được kết nối Cloud:', err);
    });
  }

  // INIT
  loadState();
  loadAuthSession();
  bindEvents();
  updateAuthUI();
  document.getElementById('viewModeTable')?.classList.toggle('active', state.viewMode === 'table');
  document.getElementById('viewModeCards')?.classList.toggle('active', state.viewMode === 'cards');
  renderAll();
  // Defer Firebase bridge init so module script has evaluated
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      setupFirebaseBridge();
      if (!window.firebaseBackend) startCloudSyncLoop();
    });
  } else {
    setTimeout(() => {
      setupFirebaseBridge();
      if (!window.firebaseBackend) startCloudSyncLoop();
    }, 0);
  }
})();

