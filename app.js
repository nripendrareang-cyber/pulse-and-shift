/**
 * Pulse & Shift — Main Application Logic
 * Offline-first localStorage state, CRUD, Voice-to-Task routing, CSV/JSON backup & WhatsApp export.
 */

(function () {
  'use strict';

  const STORAGE_KEY = 'pulse_shift_state_v1';
  const SCHEMA_VERSION = 1;

  const STAFF_STATUSES = ['On Duty', 'Field Work', 'On Leave'];
  const STOCK_STATUSES = ['OK', 'Low', 'Critical'];

  // ---------- Utility Helpers ----------
  function uid(prefix) {
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  }

  function escapeHTML(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function todayISO() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function offsetISO(daysAgo) {
    const d = new Date();
    d.setDate(d.getDate() - daysAgo);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function currentMonthKey() {
    return todayISO().slice(0, 7);
  }

  function formatMonthLabel(monthKey) {
    const [y, m] = monthKey.split('-').map(Number);
    const d = new Date(y, m - 1, 1);
    return d.toLocaleDateString('en-IN', { month: 'short', year: 'numeric' });
  }

  function formatShortDate(iso) {
    if (!iso) return '—';
    if (iso === todayISO()) return 'Today';
    const d = new Date();
    d.setDate(d.getDate() + 1);
    const tmr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    if (iso === tmr) return 'Tomorrow';
    if (iso === offsetISO(1)) return 'Yesterday';
    const parsed = new Date(`${iso}T00:00:00`);
    if (Number.isNaN(parsed.getTime())) return iso;
    return parsed.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
  }

  function formatTimestamp(ts) {
    if (!ts) return '—';
    const d = new Date(ts);
    if (Number.isNaN(d.getTime())) return '—';
    const time = d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true });
    const dayKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    return dayKey === todayISO() ? `Today, ${time}` : `${formatShortDate(dayKey)}, ${time}`;
  }

  function formatINR(val) {
    const num = Number(val) || 0;
    return '₹' + num.toLocaleString('en-IN', { maximumFractionDigits: 0 });
  }

  // ---------- Default Sample Data ----------
  function createSampleState() {
    const now = Date.now();
    const today = todayISO();
    const yesterday = offsetISO(1);
    const twoDaysAgo = offsetISO(2);

    return {
      version: SCHEMA_VERSION,
      hasSampleData: true,
      settings: {
        theme: 'light',
        voiceLang: 'en-IN',
        defaultRoundTripKm: 120
      },
      staff: [
        { id: uid('st'), name: 'Dr. A. Sen', role: 'Medical Officer', status: 'On Duty', updatedAt: now - 3600000 * 2 },
        { id: uid('st'), name: 'Sr. M. Das', role: 'Staff Nurse (OT)', status: 'On Duty', updatedAt: now - 3600000 * 1.5 },
        { id: uid('st'), name: 'R. Roy', role: 'Lab Technician', status: 'Field Work', updatedAt: now - 1800000 },
        { id: uid('st'), name: 'P. Paul', role: 'Pharmacist', status: 'On Duty', updatedAt: now - 2400000 },
        { id: uid('st'), name: 'S. Debnath', role: 'X-Ray Radiographer', status: 'On Leave', updatedAt: now - 7200000 }
      ],
      stock: [
        { id: uid('sk'), name: 'Lab Reagents (CBC/Biochem)', status: 'Low', note: 'Order indent due this week', updatedAt: now - 2700000 },
        { id: uid('sk'), name: 'Oxygen Supply (B/D Type)', status: 'OK', note: '14 full cylinders ready', updatedAt: now - 3600000 },
        { id: uid('sk'), name: 'X-Ray / USG Readiness', status: 'Critical', note: 'USG probe check pending', updatedAt: now - 1200000 },
        { id: uid('sk'), name: 'Power Backup / DG Set', status: 'OK', note: 'Diesel tank at 80%', updatedAt: now - 5400000 },
        { id: uid('sk'), name: 'Vaccine ILR Cold Chain', status: 'OK', note: 'Temp +4.2°C logged', updatedAt: now - 4200000 }
      ],
      officeTasks: [
        { id: uid('ot'), title: 'Submit weekly lab reagent indent to CMO', priority: 'high', dueDate: today, done: false, createdAt: now - 3600000 * 3 },
        { id: uid('ot'), title: 'Call biomedical engineer for USG probe check', priority: 'high', dueDate: today, done: false, createdAt: now - 3600000 * 2 },
        { id: uid('ot'), title: 'Verify night shift nursing roster sign-off', priority: 'normal', dueDate: today, done: true, createdAt: now - 3600000 * 5 },
        { id: uid('ot'), title: 'Compile monthly OPD & referral report', priority: 'normal', dueDate: offsetISO(-1), done: false, createdAt: now - 3600000 * 4 }
      ],
      vehicleLogs: [
        { id: uid('vl'), type: 'distance', vehicle: 'car', km: 120, cost: 0, fuelType: '', quantity: 0, unit: '', odometer: 48240, date: today, note: 'SDH round-trip commute', createdAt: now - 1800000 },
        { id: uid('vl'), type: 'fuel', vehicle: 'car', km: 0, cost: 680, fuelType: 'CNG', quantity: 7.4, unit: 'kg', odometer: 48120, date: yesterday, note: 'Highway CNG station', createdAt: now - 86400000 },
        { id: uid('vl'), type: 'distance', vehicle: 'car', km: 120, cost: 0, fuelType: '', quantity: 0, unit: '', odometer: 48120, date: yesterday, note: 'SDH round-trip commute', createdAt: now - 86400000 - 3600000 },
        { id: uid('vl'), type: 'fuel', vehicle: 'scooter', km: 0, cost: 320, fuelType: 'Petrol', quantity: 3.1, unit: 'L', odometer: 12650, date: twoDaysAgo, note: 'Local town errands', createdAt: now - 86400000 * 2 }
      ],
      personalTasks: [
        { id: uid('pt'), title: 'Pay monthly electricity bill', isBill: true, dueDate: offsetISO(-2), done: false, createdAt: now - 86400000 },
        { id: uid('pt'), title: 'Renew home broadband plan', isBill: true, dueDate: offsetISO(-4), done: false, createdAt: now - 86400000 * 2 },
        { id: uid('pt'), title: 'Buy vegetables & milk on way home', isBill: false, dueDate: today, done: false, createdAt: now - 3600000 * 2 },
        { id: uid('pt'), title: 'Check scooter tire pressure', isBill: false, dueDate: today, done: true, createdAt: now - 3600000 * 6 }
      ]
    };
  }

  function createEmptyState(existingSettings) {
    return {
      version: SCHEMA_VERSION,
      hasSampleData: false,
      settings: existingSettings || {
        theme: 'light',
        voiceLang: 'en-IN',
        defaultRoundTripKm: 120
      },
      staff: [],
      stock: [],
      officeTasks: [],
      vehicleLogs: [],
      personalTasks: []
    };
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return createSampleState();
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return createSampleState();
      return {
        version: SCHEMA_VERSION,
        hasSampleData: Boolean(parsed.hasSampleData),
        settings: {
          theme: parsed.settings?.theme === 'dark' ? 'dark' : 'light',
          voiceLang: parsed.settings?.voiceLang || 'en-IN',
          defaultRoundTripKm: Math.max(1, Number(parsed.settings?.defaultRoundTripKm) || 120)
        },
        staff: Array.isArray(parsed.staff) ? parsed.staff : [],
        stock: Array.isArray(parsed.stock) ? parsed.stock : [],
        officeTasks: Array.isArray(parsed.officeTasks) ? parsed.officeTasks : [],
        vehicleLogs: Array.isArray(parsed.vehicleLogs) ? parsed.vehicleLogs : [],
        personalTasks: Array.isArray(parsed.personalTasks) ? parsed.personalTasks : []
      };
    } catch (_) {
      return createSampleState();
    }
  }

  // ---------- App State ----------
  let state = loadState();
  let activeTab = 'office';
  let vehicleFilter = 'all';
  let personalFilter = 'all';
  let overrideCategory = null; // null = auto-detect
  let toastTimer = null;
  let toastActionFn = null;

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (err) {
      showToast('Storage full! Please export a JSON backup.');
    }
  }

  // ---------- Theme ----------
  function applyTheme() {
    const isDark = state.settings.theme === 'dark';
    document.documentElement.classList.toggle('dark', isDark);
    const sun = document.getElementById('icon-sun');
    const moon = document.getElementById('icon-moon');
    if (sun && moon) {
      sun.classList.toggle('hidden', !isDark);
      moon.classList.toggle('hidden', isDark);
    }
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', isDark ? '#0f172a' : '#0d9488');
  }

  function toggleTheme() {
    state.settings.theme = state.settings.theme === 'dark' ? 'light' : 'dark';
    applyTheme();
    saveState();
  }

  // ---------- Toast ----------
  function showToast(message, actionLabel, actionFn) {
    const toast = document.getElementById('toast');
    const msgEl = document.getElementById('toast-message');
    const actEl = document.getElementById('toast-action');
    if (!toast || !msgEl || !actEl) return;

    msgEl.textContent = message;
    if (actionLabel && typeof actionFn === 'function') {
      toastActionFn = actionFn;
      actEl.textContent = actionLabel;
      actEl.classList.remove('hidden');
    } else {
      toastActionFn = null;
      actEl.classList.add('hidden');
    }

    toast.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toast.classList.add('hidden');
    }, actionLabel ? 4500 : 2800);
  }

  // ---------- Bottom Sheet Modal ----------
  function openSheet(title, htmlContent, onMount) {
    const backdrop = document.getElementById('sheet-backdrop');
    const titleEl = document.getElementById('sheet-title');
    const bodyEl = document.getElementById('sheet-body');
    titleEl.textContent = title;
    bodyEl.innerHTML = htmlContent;
    backdrop.classList.remove('hidden');
    if (typeof onMount === 'function') onMount(bodyEl);
  }

  function closeSheet() {
    const backdrop = document.getElementById('sheet-backdrop');
    backdrop.classList.add('hidden');
    document.getElementById('sheet-body').innerHTML = '';
  }

  // ---------- Tab Navigation ----------
  function switchTab(tab) {
    const allowed = ['office', 'personal', 'summary'];
    activeTab = allowed.includes(tab) ? tab : 'office';

    document.querySelectorAll('.tab-view').forEach((el) => {
      el.classList.toggle('hidden', el.id !== `tab-${activeTab}`);
    });
    document.querySelectorAll('.nav-tab').forEach((btn) => {
      const isActive = btn.dataset.tab === activeTab;
      btn.classList.toggle('active', isActive);
      btn.setAttribute('aria-current', isActive ? 'page' : 'false');
    });

    const subtitleMap = {
      office: 'Office Command Center',
      personal: 'Personal & Commute Mode',
      summary: 'Daily Summary & Backup'
    };
    document.getElementById('header-subtitle').textContent = subtitleMap[activeTab];

    if (location.hash !== `#${activeTab}`) {
      history.replaceState(null, '', `#${activeTab}`);
    }

    window.scrollTo({ top: 0, behavior: 'auto' });
    renderAll();
  }

  // ---------- Status Helpers ----------
  function staffPillClass(status) {
    if (status === 'On Duty') return 'status-ok';
    if (status === 'Field Work') return 'status-info';
    return 'status-warn';
  }

  function stockPillClass(status) {
    if (status === 'OK') return 'status-ok';
    if (status === 'Low') return 'status-warn';
    return 'status-crit';
  }

  // ---------- Rendering ----------
  function renderOfficeTab() {
    const onDutyCount = state.staff.filter((s) => s.status === 'On Duty').length;
    const alertCount = state.stock.filter((s) => s.status === 'Critical' || s.status === 'Low').length;
    const critCount = state.stock.filter((s) => s.status === 'Critical').length;
    const pendingTasks = state.officeTasks.filter((t) => !t.done).length;

    // Header nav badge
    const navBadge = document.getElementById('nav-badge-office');
    if (critCount > 0) {
      navBadge.textContent = critCount;
      navBadge.classList.remove('hidden');
    } else {
      navBadge.classList.add('hidden');
    }

    // KPI strip
    document.getElementById('office-kpi-strip').innerHTML = `
      <div class="ps-card p-2.5 text-center">
        <p class="text-[20px] font-extrabold tabular-nums text-primary leading-tight">${onDutyCount}/${state.staff.length}</p>
        <p class="text-[11px] font-semibold text-muted mt-0.5">On Duty</p>
      </div>
      <div class="ps-card p-2.5 text-center ${critCount > 0 ? '!border-red-400/60' : ''}">
        <p class="text-[20px] font-extrabold tabular-nums leading-tight ${critCount > 0 ? 'text-red-600 dark:text-red-400' : alertCount > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400'}">${alertCount}</p>
        <p class="text-[11px] font-semibold text-muted mt-0.5">Stock Alerts</p>
      </div>
      <div class="ps-card p-2.5 text-center">
        <p class="text-[20px] font-extrabold tabular-nums text-primary leading-tight">${pendingTasks}</p>
        <p class="text-[11px] font-semibold text-muted mt-0.5">Open Tasks</p>
      </div>
    `;

    // Sample banner
    const sampleBanner = document.getElementById('sample-banner');
    sampleBanner.classList.toggle('hidden', !state.hasSampleData);

    // Staff cards
    const staffContainer = document.getElementById('staff-list');
    if (state.staff.length === 0) {
      staffContainer.innerHTML = `<div class="col-span-2 ps-subtle p-4 text-center text-[13px] text-muted">No staff added yet. Tap <strong>+ Staff</strong> to start.</div>`;
    } else {
      staffContainer.innerHTML = state.staff.map((s) => `
        <div class="ps-subtle p-2.5 tap-card flex flex-col justify-between gap-2" data-cycle-staff="${escapeHTML(s.id)}">
          <div class="flex items-start justify-between gap-1">
            <div class="min-w-0">
              <p class="text-[13px] font-bold text-primary leading-tight truncate">${escapeHTML(s.name)}</p>
              <p class="text-[11px] text-muted truncate mt-0.5">${escapeHTML(s.role || 'Staff')}</p>
            </div>
            <button type="button" class="text-muted p-1 -mr-1 -mt-1 rounded-lg hover:bg-black/5" data-edit-staff="${escapeHTML(s.id)}" aria-label="Edit ${escapeHTML(s.name)}">
              <svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M12 20h9"></path><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"></path></svg>
            </button>
          </div>
          <div>
            <span class="status-pill ${staffPillClass(s.status)}">
              <span class="status-dot"></span>${escapeHTML(s.status)}
            </span>
          </div>
        </div>
      `).join('');
    }

    // Stock RYG cards (sort Critical -> Low -> OK)
    const rank = { Critical: 0, Low: 1, OK: 2 };
    const sortedStock = [...state.stock].sort((a, b) => (rank[a.status] ?? 3) - (rank[b.status] ?? 3));
    const stockContainer = document.getElementById('stock-list');
    if (sortedStock.length === 0) {
      stockContainer.innerHTML = `<div class="ps-subtle p-4 text-center text-[13px] text-muted">No facility items tracked yet. Tap <strong>+ Item</strong>.</div>`;
    } else {
      stockContainer.innerHTML = sortedStock.map((item) => `
        <div class="ps-subtle p-3 tap-card flex items-center justify-between gap-2.5 ${item.status === 'Critical' ? '!border-red-400/70' : item.status === 'Low' ? '!border-amber-400/60' : ''}" data-cycle-stock="${escapeHTML(item.id)}">
          <div class="min-w-0 flex-1">
            <p class="text-[13px] font-bold text-primary leading-snug">${escapeHTML(item.name)}</p>
            ${item.note ? `<p class="text-[11px] text-secondary truncate mt-0.5">${escapeHTML(item.note)}</p>` : ''}
            <p class="text-[10px] text-muted mt-1">Updated ${escapeHTML(formatTimestamp(item.updatedAt))}</p>
          </div>
          <div class="flex items-center gap-1.5 shrink-0">
            <span class="status-pill ${stockPillClass(item.status)}">
              <span class="status-dot"></span>${escapeHTML(item.status)}
            </span>
            <button type="button" class="text-muted p-1.5 rounded-lg" data-edit-stock="${escapeHTML(item.id)}" aria-label="Edit ${escapeHTML(item.name)}">
              <svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 20h9"></path><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"></path></svg>
            </button>
          </div>
        </div>
      `).join('');
    }

    // Office tasks (incomplete first, high priority first, then due date)
    const sortedTasks = [...state.officeTasks].sort((a, b) => {
      if (a.done !== b.done) return a.done ? 1 : -1;
      if (a.priority !== b.priority) return a.priority === 'high' ? -1 : 1;
      return (a.dueDate || '9999').localeCompare(b.dueDate || '9999');
    });
    const doneCount = state.officeTasks.filter((t) => t.done).length;
    document.getElementById('office-task-subtitle').textContent = `${pendingTasks} open · ${doneCount} completed`;

    const taskContainer = document.getElementById('office-task-list');
    if (sortedTasks.length === 0) {
      taskContainer.innerHTML = `<div class="ps-subtle p-4 text-center text-[13px] text-muted">No office tasks. Speak or type below!</div>`;
    } else {
      taskContainer.innerHTML = sortedTasks.map((t) => `
        <div class="ps-subtle p-3 flex items-start gap-2.5 ${t.done ? 'opacity-65' : ''}">
          <button type="button" class="task-check mt-0.5 ${t.done ? 'checked' : ''}" data-toggle-office="${escapeHTML(t.id)}" aria-label="Toggle complete">
            ${t.done ? '<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><polyline points="20 6 9 17 4 12"></polyline></svg>' : ''}
          </button>
          <div class="min-w-0 flex-1">
            <p class="text-[14px] font-semibold text-primary leading-snug ${t.done ? 'line-through' : ''}">${escapeHTML(t.title)}</p>
            <div class="flex items-center gap-1.5 flex-wrap mt-1.5">
              ${t.priority === 'high' && !t.done ? '<span class="status-pill status-crit !text-[10px] !py-0.5 !px-2">High</span>' : ''}
              <span class="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-black/5 dark:bg-white/10 text-secondary">${escapeHTML(formatShortDate(t.dueDate))}</span>
            </div>
          </div>
          <button type="button" class="text-muted p-1.5 rounded-lg shrink-0" data-delete-office="${escapeHTML(t.id)}" aria-label="Delete task">
            <svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6l-1 14H6L5 6"></path><path d="M10 11v6M14 11v6"></path><path d="M9 6V4h6v2"></path></svg>
          </button>
        </div>
      `).join('');
    }
  }

  function getMonthlyVehicleStats(monthKey) {
    const logs = state.vehicleLogs.filter((l) => (l.date || '').startsWith(monthKey));
    let totalKm = 0;
    let totalSpend = 0;
    let carKm = 0;
    let scooterKm = 0;
    let carSpend = 0;
    let scooterSpend = 0;
    let todayKm = 0;
    let todaySpend = 0;
    const today = todayISO();

    for (const l of logs) {
      const km = Number(l.km) || 0;
      const cost = Number(l.cost) || 0;
      totalKm += km;
      totalSpend += cost;
      if (l.vehicle === 'scooter') {
        scooterKm += km;
        scooterSpend += cost;
      } else {
        carKm += km;
        carSpend += cost;
      }
      if (l.date === today) {
        todayKm += km;
        todaySpend += cost;
      }
    }

    return {
      totalKm,
      totalSpend,
      carKm,
      scooterKm,
      carSpend,
      scooterSpend,
      todayKm,
      todaySpend,
      avgPerKm: totalKm > 0 ? totalSpend / totalKm : 0,
      count: logs.length
    };
  }

  function renderPersonalTab() {
    const mKey = currentMonthKey();
    const stats = getMonthlyVehicleStats(mKey);
    document.getElementById('commute-month-label').textContent = formatMonthLabel(mKey);
    document.getElementById('quick-km-value').textContent = state.settings.defaultRoundTripKm;
    document.getElementById('quick-km-hint').textContent = `Default ${state.settings.defaultRoundTripKm} km`;

    document.getElementById('commute-summary-metrics').innerHTML = `
      <div class="bg-white/10 rounded-xl p-2">
        <p class="text-[19px] font-extrabold tabular-nums leading-tight">${stats.totalKm}</p>
        <p class="text-[10px] text-teal-100 mt-0.5">Total km</p>
      </div>
      <div class="bg-white/10 rounded-xl p-2">
        <p class="text-[19px] font-extrabold tabular-nums leading-tight">${formatINR(stats.totalSpend)}</p>
        <p class="text-[10px] text-teal-100 mt-0.5">Fuel Spend</p>
      </div>
      <div class="bg-white/10 rounded-xl p-2">
        <p class="text-[19px] font-extrabold tabular-nums leading-tight">${stats.totalKm > 0 ? '₹' + stats.avgPerKm.toFixed(1) : '—'}</p>
        <p class="text-[10px] text-teal-100 mt-0.5">Cost / km</p>
      </div>
    `;

    document.getElementById('commute-vehicle-split').innerHTML = `
      <span>Car: ${stats.carKm} km · ${formatINR(stats.carSpend)}</span>
      <span>Scooter: ${stats.scooterKm} km · ${formatINR(stats.scooterSpend)}</span>
    `;

    // Vehicle filter chips
    document.querySelectorAll('#vehicle-filter-chips .chip').forEach((c) => {
      c.classList.toggle('active', c.dataset.vfilter === vehicleFilter);
    });

    const filteredLogs = state.vehicleLogs
      .filter((l) => vehicleFilter === 'all' || l.vehicle === vehicleFilter)
      .sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.createdAt || 0) - (a.createdAt || 0));

    const logContainer = document.getElementById('vehicle-log-list');
    if (filteredLogs.length === 0) {
      logContainer.innerHTML = `<div class="ps-subtle p-4 text-center text-[13px] text-muted">No vehicle entries yet. Use the quick buttons above or say "Filled 5 kg CNG ₹450".</div>`;
    } else {
      logContainer.innerHTML = filteredLogs.slice(0, 15).map((l) => {
        const isFuel = l.type === 'fuel' || Number(l.cost) > 0;
        const vehLabel = l.vehicle === 'scooter' ? 'Scooter' : 'Car';
        const mainText = isFuel
          ? `${l.fuelType || 'Fuel'} Refill${l.quantity ? ` · ${l.quantity} ${l.unit || 'L'}` : ''}`
          : `${l.km || 0} km Commute`;
        const subParts = [formatShortDate(l.date), vehLabel];
        if (l.odometer) subParts.push(`Odo ${Number(l.odometer).toLocaleString('en-IN')}`);
        if (l.note) subParts.push(l.note);
        return `
          <div class="ps-subtle p-2.5 flex items-center justify-between gap-2">
            <div class="flex items-center gap-2.5 min-w-0">
              <div class="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 text-[11px] font-extrabold ${isFuel ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300' : 'bg-teal-500/15 text-teal-700 dark:text-teal-300'}">
                ${isFuel ? 'FUEL' : 'KM'}
              </div>
              <div class="min-w-0">
                <p class="text-[13px] font-bold text-primary leading-tight truncate">${escapeHTML(mainText)}</p>
                <p class="text-[11px] text-muted truncate mt-0.5">${escapeHTML(subParts.join(' · '))}</p>
              </div>
            </div>
            <div class="flex items-center gap-1.5 shrink-0">
              <span class="text-[13px] font-extrabold tabular-nums text-primary">
                ${isFuel ? formatINR(l.cost) : `${l.km} km`}
              </span>
              <button type="button" class="text-muted p-1 rounded-lg" data-delete-vfuel="${escapeHTML(l.id)}" aria-label="Delete log">
                <svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
              </button>
            </div>
          </div>
        `;
      }).join('');
    }

    // Personal errands filter chips
    document.querySelectorAll('#personal-filter-chips .chip').forEach((c) => {
      c.classList.toggle('active', c.dataset.pfilter === personalFilter);
    });

    const pTasks = state.personalTasks
      .filter((t) => {
        if (personalFilter === 'bill') return Boolean(t.isBill);
        if (personalFilter === 'errand') return !t.isBill;
        return true;
      })
      .sort((a, b) => {
        if (a.done !== b.done) return a.done ? 1 : -1;
        return (a.dueDate || '9999').localeCompare(b.dueDate || '9999');
      });

    const pContainer = document.getElementById('personal-task-list');
    if (pTasks.length === 0) {
      pContainer.innerHTML = `<div class="ps-subtle p-4 text-center text-[13px] text-muted">No errands in this filter.</div>`;
    } else {
      pContainer.innerHTML = pTasks.map((t) => `
        <div class="ps-subtle p-3 flex items-start gap-2.5 ${t.done ? 'opacity-65' : ''}">
          <button type="button" class="task-check mt-0.5 ${t.done ? 'checked' : ''}" data-toggle-personal="${escapeHTML(t.id)}" aria-label="Toggle complete">
            ${t.done ? '<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><polyline points="20 6 9 17 4 12"></polyline></svg>' : ''}
          </button>
          <div class="min-w-0 flex-1">
            <p class="text-[14px] font-semibold text-primary leading-snug ${t.done ? 'line-through' : ''}">${escapeHTML(t.title)}</p>
            <div class="flex items-center gap-1.5 flex-wrap mt-1">
              ${t.isBill ? '<span class="status-pill status-info !text-[10px] !py-0.5 !px-2">Monthly Bill</span>' : ''}
              <span class="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-black/5 dark:bg-white/10 text-secondary">${escapeHTML(formatShortDate(t.dueDate))}</span>
            </div>
          </div>
          <button type="button" class="text-muted p-1.5 rounded-lg shrink-0" data-delete-personal="${escapeHTML(t.id)}" aria-label="Delete errand">
            <svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6l-1 14H6L5 6"></path><path d="M10 11v6M14 11v6"></path><path d="M9 6V4h6v2"></path></svg>
          </button>
        </div>
      `).join('');
    }
  }

  function buildWhatsAppSummary() {
    const dateStr = new Date().toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
    const onDuty = state.staff.filter((s) => s.status === 'On Duty').length;
    const field = state.staff.filter((s) => s.status === 'Field Work').length;
    const leave = state.staff.filter((s) => s.status === 'On Leave').length;

    const crit = state.stock.filter((s) => s.status === 'Critical');
    const low = state.stock.filter((s) => s.status === 'Low');
    const ok = state.stock.filter((s) => s.status === 'OK');

    const doneOffice = state.officeTasks.filter((t) => t.done).length;
    const openOffice = state.officeTasks.filter((t) => !t.done);

    const stats = getMonthlyVehicleStats(currentMonthKey());

    const lines = [
      `*Pulse & Shift — Daily Status*`,
      `Date: ${dateStr}`,
      ``,
      `*Staff Duty:* ${onDuty} On Duty | ${field} Field | ${leave} Leave`,
      `*Stock Status:* ${ok.length} OK | ${low.length} Low | ${crit.length} Critical`
    ];

    if (crit.length > 0) {
      lines.push(`CRITICAL: ${crit.map((i) => i.name).join(', ')}`);
    }
    if (low.length > 0) {
      lines.push(`LOW: ${low.map((i) => i.name).join(', ')}`);
    }

    lines.push(``);
    lines.push(`*Office Tasks:* ${doneOffice}/${state.officeTasks.length} Done`);
    openOffice.slice(0, 5).forEach((t) => {
      lines.push(`- [${t.priority === 'high' ? 'HIGH' : 'OPEN'}] ${t.title}`);
    });

    lines.push(``);
    lines.push(`*Commute:* Today ${stats.todayKm} km (${formatINR(stats.todaySpend)}) | Month ${stats.totalKm} km (${formatINR(stats.totalSpend)})`);

    return lines.join('\n');
  }

  function renderSummaryTab() {
    const dateStr = new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'short', year: 'numeric' });
    document.getElementById('summary-date').textContent = dateStr;

    const officeDone = state.officeTasks.filter((t) => t.done).length;
    const officeTotal = state.officeTasks.length;
    const crit = state.stock.filter((s) => s.status === 'Critical');
    const low = state.stock.filter((s) => s.status === 'Low');
    const stats = getMonthlyVehicleStats(currentMonthKey());

    const badge = document.getElementById('summary-health-badge');
    if (crit.length > 0) {
      badge.className = 'status-pill status-crit';
      badge.innerHTML = `<span class="status-dot"></span>${crit.length} Critical`;
    } else if (low.length > 0) {
      badge.className = 'status-pill status-warn';
      badge.innerHTML = `<span class="status-dot"></span>${low.length} Low`;
    } else {
      badge.className = 'status-pill status-ok';
      badge.innerHTML = `<span class="status-dot"></span>All Clear`;
    }

    document.getElementById('summary-kpi-grid').innerHTML = `
      <div class="ps-subtle p-3">
        <p class="text-[11px] font-semibold text-muted">Office Tasks Done</p>
        <p class="text-[20px] font-extrabold tabular-nums text-primary mt-0.5">${officeDone}/${officeTotal}</p>
      </div>
      <div class="ps-subtle p-3">
        <p class="text-[11px] font-semibold text-muted">Stock Alerts</p>
        <p class="text-[20px] font-extrabold tabular-nums mt-0.5 ${crit.length > 0 ? 'text-red-600 dark:text-red-400' : low.length > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400'}">${crit.length + low.length}</p>
      </div>
      <div class="ps-subtle p-3">
        <p class="text-[11px] font-semibold text-muted">Today Commute</p>
        <p class="text-[20px] font-extrabold tabular-nums text-primary mt-0.5">${stats.todayKm} km</p>
      </div>
      <div class="ps-subtle p-3">
        <p class="text-[11px] font-semibold text-muted">Monthly Fuel Spend</p>
        <p class="text-[20px] font-extrabold tabular-nums text-primary mt-0.5">${formatINR(stats.totalSpend)}</p>
      </div>
    `;

    const alertsBox = document.getElementById('summary-alerts-box');
    const alerts = [...crit, ...low];
    if (alerts.length === 0) {
      alertsBox.innerHTML = `<div class="ps-subtle p-2.5 text-[12px] text-emerald-700 dark:text-emerald-300 font-semibold">All tracked facility &amp; stock items are OK.</div>`;
    } else {
      alertsBox.innerHTML = alerts.map((a) => `
        <div class="ps-subtle px-3 py-2 flex items-center justify-between gap-2 ${a.status === 'Critical' ? '!border-red-400/60' : '!border-amber-400/60'}">
          <span class="text-[12px] font-semibold text-primary truncate">${escapeHTML(a.name)}</span>
          <span class="status-pill ${stockPillClass(a.status)} !text-[10px]"><span class="status-dot"></span>${escapeHTML(a.status)}</span>
        </div>
      `).join('');
    }

    document.getElementById('wa-preview').textContent = buildWhatsAppSummary();

    // Sync settings inputs
    document.getElementById('setting-default-km').value = state.settings.defaultRoundTripKm;
    document.getElementById('setting-voice-lang').value = state.settings.voiceLang;
  }

  function renderAll() {
    renderOfficeTab();
    renderPersonalTab();
    renderSummaryTab();
  }

  // ---------- Voice / Smart Capture ----------
  const voiceInput = document.getElementById('voice-input');
  const voicePreview = document.getElementById('voice-preview');
  const voiceParsedPills = document.getElementById('voice-parsed-pills');
  const micBtn = document.getElementById('mic-btn');
  const listeningStrip = document.getElementById('listening-strip');

  function updateVoicePreview() {
    const raw = voiceInput.value.trim();
    if (!raw) {
      voicePreview.classList.add('hidden');
      overrideCategory = null;
      return;
    }

    const parsed = window.PulseVoice.parseInput(raw);
    const chosenCat = overrideCategory || parsed.category;
    voicePreview.classList.remove('hidden');

    document.querySelectorAll('[data-override-cat]').forEach((chip) => {
      chip.classList.toggle('active', chip.dataset.overrideCat === chosenCat);
    });

    const pills = [];
    if (overrideCategory) {
      pills.push(`<span class="px-2 py-0.5 rounded-full bg-teal-500/15 text-teal-700 dark:text-teal-300 font-semibold">Manual</span>`);
    } else if (parsed.matchedKeywords.length > 0) {
      pills.push(`<span class="px-2 py-0.5 rounded-full bg-teal-500/15 text-teal-700 dark:text-teal-300 font-semibold">Auto: ${escapeHTML(parsed.matchedKeywords[0])}</span>`);
    }

    if (chosenCat === 'vehicle') {
      const v = window.PulseVoice.extractVehicleDetails(raw);
      if (v.km) pills.push(`<span class="px-2 py-0.5 rounded-full bg-black/5 dark:bg-white/10 text-secondary font-semibold">${v.km} km</span>`);
      if (v.quantity) pills.push(`<span class="px-2 py-0.5 rounded-full bg-black/5 dark:bg-white/10 text-secondary font-semibold">${v.quantity} ${v.unit}</span>`);
      if (v.cost) pills.push(`<span class="px-2 py-0.5 rounded-full bg-black/5 dark:bg-white/10 text-secondary font-semibold">${formatINR(v.cost)}</span>`);
      pills.push(`<span class="px-2 py-0.5 rounded-full bg-black/5 dark:bg-white/10 text-secondary font-semibold">${v.vehicle === 'scooter' ? 'Scooter' : 'Car'}</span>`);
    } else {
      if (parsed.priority === 'high') {
        pills.push(`<span class="status-pill status-crit !text-[10px] !py-0.5 !px-2">High</span>`);
      }
      if (chosenCat === 'personal' && parsed.isBill) {
        pills.push(`<span class="status-pill status-info !text-[10px] !py-0.5 !px-2">Bill</span>`);
      }
      pills.push(`<span class="px-2 py-0.5 rounded-full bg-black/5 dark:bg-white/10 text-secondary font-semibold">${escapeHTML(parsed.dueLabel)}</span>`);
    }

    voiceParsedPills.innerHTML = pills.join('');
  }

  function saveCapturedInput() {
    const raw = voiceInput.value.trim();
    if (!raw) {
      voiceInput.focus();
      return;
    }

    const parsed = window.PulseVoice.parseInput(raw);
    const category = overrideCategory || parsed.category;

    if (category === 'office') {
      state.officeTasks.unshift({
        id: uid('ot'),
        title: raw,
        priority: parsed.priority,
        dueDate: parsed.dueDate,
        done: false,
        createdAt: Date.now()
      });
      saveState();
      renderAll();
      showToast('Added to Office Tasks', 'View', () => switchTab('office'));
    } else if (category === 'personal') {
      state.personalTasks.unshift({
        id: uid('pt'),
        title: raw,
        isBill: parsed.isBill,
        dueDate: parsed.dueDate,
        done: false,
        createdAt: Date.now()
      });
      saveState();
      renderAll();
      showToast('Added to Personal Errands', 'View', () => switchTab('personal'));
    } else if (category === 'vehicle') {
      const v = window.PulseVoice.extractVehicleDetails(raw);
      const entry = {
        id: uid('vl'),
        type: v.entryType === 'fuel' || v.cost ? 'fuel' : 'distance',
        vehicle: v.vehicle,
        km: v.entryType === 'distance' ? (v.km ?? state.settings.defaultRoundTripKm) : (v.km || 0),
        cost: v.cost || 0,
        fuelType: v.entryType === 'fuel' ? v.fuelType : '',
        quantity: v.quantity || 0,
        unit: v.entryType === 'fuel' ? v.unit : '',
        odometer: v.odometer || null,
        date: parsed.dueDate || todayISO(),
        note: raw,
        createdAt: Date.now()
      };
      state.vehicleLogs.unshift(entry);
      saveState();
      renderAll();
      showToast(
        entry.type === 'fuel'
          ? `Logged ${entry.fuelType || 'fuel'} (${formatINR(entry.cost)})`
          : `Logged ${entry.km} km commute`,
        'View',
        () => switchTab('personal')
      );
    }

    voiceInput.value = '';
    overrideCategory = null;
    updateVoicePreview();
    voiceInput.blur();
  }

  const voiceController = window.PulseVoice.createVoiceController({
    onStateChange: (listening) => {
      micBtn.classList.toggle('listening', listening);
      listeningStrip.classList.toggle('hidden', !listening);
    },
    onTranscript: (text) => {
      voiceInput.value = text;
      updateVoicePreview();
    },
    onError: (msg) => {
      showToast(msg);
      voiceInput.focus();
    }
  });

  // ---------- Modal Forms ----------
  function openStaffSheet(existing) {
    const isEdit = Boolean(existing);
    openSheet(
      isEdit ? 'Edit Staff Member' : 'Add Staff Member',
      `
        <form id="form-staff" class="space-y-3">
          <div>
            <label class="block text-[12px] font-semibold text-secondary mb-1">Full Name</label>
            <input name="name" class="ps-input" required placeholder="e.g., Dr. A. Sen" value="${escapeHTML(existing?.name || '')}" />
          </div>
          <div>
            <label class="block text-[12px] font-semibold text-secondary mb-1">Role / Designation</label>
            <input name="role" class="ps-input" placeholder="e.g., Medical Officer, Nurse" value="${escapeHTML(existing?.role || '')}" />
          </div>
          <div>
            <label class="block text-[12px] font-semibold text-secondary mb-1">Duty Status</label>
            <select name="status" class="ps-input">
              ${STAFF_STATUSES.map((st) => `<option value="${st}" ${existing?.status === st ? 'selected' : ''}>${st}</option>`).join('')}
            </select>
          </div>
          <div class="flex gap-2 pt-2">
            ${isEdit ? `<button type="button" id="btn-del-staff" class="ps-btn ps-btn-danger">Delete</button>` : ''}
            <button type="submit" class="ps-btn ps-btn-primary flex-1">${isEdit ? 'Save Changes' : 'Add Staff'}</button>
          </div>
        </form>
      `,
      (root) => {
        root.querySelector('#form-staff').addEventListener('submit', (e) => {
          e.preventDefault();
          const fd = new FormData(e.target);
          const payload = {
            name: fd.get('name').trim(),
            role: fd.get('role').trim(),
            status: fd.get('status'),
            updatedAt: Date.now()
          };
          if (!payload.name) return;
          if (isEdit) {
            Object.assign(existing, payload);
            showToast(`Updated ${payload.name}`);
          } else {
            state.staff.push({ id: uid('st'), ...payload });
            showToast(`Added ${payload.name}`);
          }
          saveState();
          renderAll();
          closeSheet();
        });
        if (isEdit) {
          root.querySelector('#btn-del-staff').addEventListener('click', () => {
            state.staff = state.staff.filter((s) => s.id !== existing.id);
            saveState();
            renderAll();
            closeSheet();
            showToast(`Removed ${existing.name}`);
          });
        }
      }
    );
  }

  function openStockSheet(existing) {
    const isEdit = Boolean(existing);
    openSheet(
      isEdit ? 'Edit Facility / Stock Item' : 'Add Facility / Stock Item',
      `
        <form id="form-stock" class="space-y-3">
          <div>
            <label class="block text-[12px] font-semibold text-secondary mb-1">Item / System Name</label>
            <input name="name" class="ps-input" required placeholder="e.g., Oxygen Cylinders" value="${escapeHTML(existing?.name || '')}" />
          </div>
          <div>
            <label class="block text-[12px] font-semibold text-secondary mb-1">Status</label>
            <select name="status" class="ps-input">
              ${STOCK_STATUSES.map((st) => `<option value="${st}" ${existing?.status === st ? 'selected' : ''}>${st}</option>`).join('')}
            </select>
          </div>
          <div>
            <label class="block text-[12px] font-semibold text-secondary mb-1">Note (optional)</label>
            <input name="note" class="ps-input" placeholder="e.g., 14 cylinders ready" value="${escapeHTML(existing?.note || '')}" />
          </div>
          <div class="flex gap-2 pt-2">
            ${isEdit ? `<button type="button" id="btn-del-stock" class="ps-btn ps-btn-danger">Delete</button>` : ''}
            <button type="submit" class="ps-btn ps-btn-primary flex-1">${isEdit ? 'Save Item' : 'Add Item'}</button>
          </div>
        </form>
      `,
      (root) => {
        root.querySelector('#form-stock').addEventListener('submit', (e) => {
          e.preventDefault();
          const fd = new FormData(e.target);
          const payload = {
            name: fd.get('name').trim(),
            status: fd.get('status'),
            note: fd.get('note').trim(),
            updatedAt: Date.now()
          };
          if (!payload.name) return;
          if (isEdit) {
            Object.assign(existing, payload);
            showToast(`Updated ${payload.name}`);
          } else {
            state.stock.push({ id: uid('sk'), ...payload });
            showToast(`Added ${payload.name}`);
          }
          saveState();
          renderAll();
          closeSheet();
        });
        if (isEdit) {
          root.querySelector('#btn-del-stock').addEventListener('click', () => {
            state.stock = state.stock.filter((s) => s.id !== existing.id);
            saveState();
            renderAll();
            closeSheet();
            showToast(`Deleted ${existing.name}`);
          });
        }
      }
    );
  }

  function openOfficeTaskSheet() {
    openSheet(
      'New Office Task',
      `
        <form id="form-office-task" class="space-y-3">
          <div>
            <label class="block text-[12px] font-semibold text-secondary mb-1">Task Description</label>
            <input name="title" class="ps-input" required placeholder="e.g., Follow up on lab reagents" />
          </div>
          <div class="grid grid-cols-2 gap-2">
            <div>
              <label class="block text-[12px] font-semibold text-secondary mb-1">Priority</label>
              <select name="priority" class="ps-input">
                <option value="normal">Normal</option>
                <option value="high">High</option>
              </select>
            </div>
            <div>
              <label class="block text-[12px] font-semibold text-secondary mb-1">Due Date</label>
              <input name="dueDate" type="date" class="ps-input" value="${todayISO()}" />
            </div>
          </div>
          <button type="submit" class="ps-btn ps-btn-primary w-full mt-2">Add Office Task</button>
        </form>
      `,
      (root) => {
        root.querySelector('#form-office-task').addEventListener('submit', (e) => {
          e.preventDefault();
          const fd = new FormData(e.target);
          const title = fd.get('title').trim();
          if (!title) return;
          state.officeTasks.unshift({
            id: uid('ot'),
            title,
            priority: fd.get('priority'),
            dueDate: fd.get('dueDate') || todayISO(),
            done: false,
            createdAt: Date.now()
          });
          saveState();
          renderAll();
          closeSheet();
          showToast('Office task added');
        });
      }
    );
  }

  function openFuelSheet() {
    openSheet(
      'Log Fuel / CNG Refill',
      `
        <form id="form-fuel" class="space-y-3">
          <div class="grid grid-cols-2 gap-2">
            <div>
              <label class="block text-[12px] font-semibold text-secondary mb-1">Vehicle</label>
              <select name="vehicle" id="fuel-vehicle" class="ps-input">
                <option value="car">Car</option>
                <option value="scooter">Scooter</option>
              </select>
            </div>
            <div>
              <label class="block text-[12px] font-semibold text-secondary mb-1">Fuel Type</label>
              <select name="fuelType" id="fuel-type" class="ps-input">
                <option value="CNG">CNG (kg)</option>
                <option value="Petrol">Petrol (L)</option>
                <option value="Diesel">Diesel (L)</option>
              </select>
            </div>
          </div>
          <div class="grid grid-cols-2 gap-2">
            <div>
              <label class="block text-[12px] font-semibold text-secondary mb-1">Quantity (<span id="fuel-unit-label">kg</span>)</label>
              <input name="quantity" type="number" step="0.01" min="0" class="ps-input tabular-nums" placeholder="e.g., 7.5" />
            </div>
            <div>
              <label class="block text-[12px] font-semibold text-secondary mb-1">Cost (₹)</label>
              <input name="cost" type="number" step="1" min="1" required class="ps-input tabular-nums" placeholder="e.g., 680" />
            </div>
          </div>
          <div class="grid grid-cols-2 gap-2">
            <div>
              <label class="block text-[12px] font-semibold text-secondary mb-1">Date</label>
              <input name="date" type="date" class="ps-input" value="${todayISO()}" />
            </div>
            <div>
              <label class="block text-[12px] font-semibold text-secondary mb-1">Odometer (km)</label>
              <input name="odometer" type="number" min="0" class="ps-input tabular-nums" placeholder="Optional" />
            </div>
          </div>
          <div>
            <label class="block text-[12px] font-semibold text-secondary mb-1">Note</label>
            <input name="note" class="ps-input" placeholder="Station or trip note" />
          </div>
          <button type="submit" class="ps-btn ps-btn-primary w-full mt-2">Save Fuel Log</button>
        </form>
      `,
      (root) => {
        const vehSel = root.querySelector('#fuel-vehicle');
        const fuelSel = root.querySelector('#fuel-type');
        const unitLbl = root.querySelector('#fuel-unit-label');

        const syncUnit = () => {
          unitLbl.textContent = fuelSel.value === 'CNG' ? 'kg' : 'L';
        };
        vehSel.addEventListener('change', () => {
          if (vehSel.value === 'scooter') fuelSel.value = 'Petrol';
          syncUnit();
        });
        fuelSel.addEventListener('change', syncUnit);

        root.querySelector('#form-fuel').addEventListener('submit', (e) => {
          e.preventDefault();
          const fd = new FormData(e.target);
          const fuelType = fd.get('fuelType');
          const cost = Number(fd.get('cost')) || 0;
          if (cost <= 0) return;
          state.vehicleLogs.unshift({
            id: uid('vl'),
            type: 'fuel',
            vehicle: fd.get('vehicle'),
            km: 0,
            cost,
            fuelType,
            quantity: Number(fd.get('quantity')) || 0,
            unit: fuelType === 'CNG' ? 'kg' : 'L',
            odometer: Number(fd.get('odometer')) || null,
            date: fd.get('date') || todayISO(),
            note: fd.get('note').trim(),
            createdAt: Date.now()
          });
          saveState();
          renderAll();
          closeSheet();
          showToast(`Logged ${fuelType} refill (${formatINR(cost)})`);
        });
      }
    );
  }

  function openCustomDistanceSheet() {
    openSheet(
      'Log Commute Distance',
      `
        <form id="form-distance" class="space-y-3">
          <div class="flex gap-1.5">
            ${[60, 120, 180, 240].map((v) => `<button type="button" class="chip flex-1 justify-center" data-quick-km="${v}">${v} km</button>`).join('')}
          </div>
          <div class="grid grid-cols-2 gap-2">
            <div>
              <label class="block text-[12px] font-semibold text-secondary mb-1">Distance (km)</label>
              <input name="km" id="input-custom-km" type="number" step="0.5" min="0.5" required class="ps-input tabular-nums" value="${state.settings.defaultRoundTripKm}" />
            </div>
            <div>
              <label class="block text-[12px] font-semibold text-secondary mb-1">Vehicle</label>
              <select name="vehicle" class="ps-input">
                <option value="car">Car</option>
                <option value="scooter">Scooter</option>
              </select>
            </div>
          </div>
          <div class="grid grid-cols-2 gap-2">
            <div>
              <label class="block text-[12px] font-semibold text-secondary mb-1">Date</label>
              <input name="date" type="date" class="ps-input" value="${todayISO()}" />
            </div>
            <div>
              <label class="block text-[12px] font-semibold text-secondary mb-1">Odometer (km)</label>
              <input name="odometer" type="number" min="0" class="ps-input tabular-nums" placeholder="Optional" />
            </div>
          </div>
          <div>
            <label class="block text-[12px] font-semibold text-secondary mb-1">Note</label>
            <input name="note" class="ps-input" placeholder="e.g., SDH round-trip commute" />
          </div>
          <button type="submit" class="ps-btn ps-btn-primary w-full mt-2">Save Distance Log</button>
        </form>
      `,
      (root) => {
        const kmInput = root.querySelector('#input-custom-km');
        root.querySelectorAll('[data-quick-km]').forEach((btn) => {
          btn.addEventListener('click', () => {
            kmInput.value = btn.dataset.quickKm;
          });
        });
        root.querySelector('#form-distance').addEventListener('submit', (e) => {
          e.preventDefault();
          const fd = new FormData(e.target);
          const km = Number(fd.get('km')) || 0;
          if (km <= 0) return;
          state.vehicleLogs.unshift({
            id: uid('vl'),
            type: 'distance',
            vehicle: fd.get('vehicle'),
            km,
            cost: 0,
            fuelType: '',
            quantity: 0,
            unit: '',
            odometer: Number(fd.get('odometer')) || null,
            date: fd.get('date') || todayISO(),
            note: fd.get('note').trim() || 'Commute trip',
            createdAt: Date.now()
          });
          saveState();
          renderAll();
          closeSheet();
          showToast(`Logged ${km} km commute`);
        });
      }
    );
  }

  function openPersonalTaskSheet() {
    openSheet(
      'New Personal Errand / Bill',
      `
        <form id="form-personal-task" class="space-y-3">
          <div>
            <label class="block text-[12px] font-semibold text-secondary mb-1">Errand or Bill</label>
            <input name="title" class="ps-input" required placeholder="e.g., Pay electricity bill" />
          </div>
          <div class="grid grid-cols-2 gap-2 items-end">
            <div>
              <label class="block text-[12px] font-semibold text-secondary mb-1">Due Date</label>
              <input name="dueDate" type="date" class="ps-input" value="${todayISO()}" />
            </div>
            <label class="ps-subtle px-3 min-h-[44px] flex items-center gap-2 cursor-pointer">
              <input type="checkbox" name="isBill" class="w-4 h-4 accent-teal-600" />
              <span class="text-[13px] font-semibold text-primary">Monthly Bill</span>
            </label>
          </div>
          <button type="submit" class="ps-btn ps-btn-primary w-full mt-2">Save Errand</button>
        </form>
      `,
      (root) => {
        root.querySelector('#form-personal-task').addEventListener('submit', (e) => {
          e.preventDefault();
          const fd = new FormData(e.target);
          const title = fd.get('title').trim();
          if (!title) return;
          state.personalTasks.unshift({
            id: uid('pt'),
            title,
            isBill: Boolean(fd.get('isBill')),
            dueDate: fd.get('dueDate') || todayISO(),
            done: false,
            createdAt: Date.now()
          });
          saveState();
          renderAll();
          closeSheet();
          showToast('Errand added');
        });
      }
    );
  }

  // ---------- Exports & Backups ----------
  function downloadFile(filename, content, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function csvCell(val) {
    const s = String(val ?? '');
    if (/[",\n\r]/.test(s)) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  }

  function exportCSV() {
    const rows = [
      ['Section', 'Title / Item', 'Status / Type', 'Priority / Vehicle', 'Date', 'Distance (km)', 'Cost (INR)', 'Notes']
    ];
    state.staff.forEach((s) => rows.push(['Staff', s.name, s.status, s.role, formatTimestamp(s.updatedAt), '', '', '']));
    state.stock.forEach((k) => rows.push(['Stock', k.name, k.status, '', formatTimestamp(k.updatedAt), '', '', k.note || '']));
    state.officeTasks.forEach((t) => rows.push(['Office Task', t.title, t.done ? 'Done' : 'Open', t.priority, t.dueDate, '', '', '']));
    state.vehicleLogs.forEach((v) => rows.push([
      'Vehicle Log',
      v.type === 'fuel' ? `${v.fuelType} ${v.quantity || ''} ${v.unit || ''}`.trim() : 'Commute',
      v.type,
      v.vehicle,
      v.date,
      v.km || '',
      v.cost || '',
      [v.odometer ? `Odo ${v.odometer}` : '', v.note || ''].filter(Boolean).join(' | ')
    ]));
    state.personalTasks.forEach((p) => rows.push(['Personal', p.title, p.done ? 'Done' : 'Open', p.isBill ? 'Monthly Bill' : 'Errand', p.dueDate, '', '', '']));

    const csv = rows.map((r) => r.map(csvCell).join(',')).join('\n');
    downloadFile(`pulse-shift-report-${todayISO()}.csv`, csv, 'text/csv;charset=utf-8');
    showToast('CSV report downloaded');
  }

  function backupJSON() {
    const payload = JSON.stringify({ ...state, exportedAt: new Date().toISOString() }, null, 2);
    downloadFile(`pulse-shift-backup-${todayISO()}.json`, payload, 'application/json');
    showToast('JSON backup saved');
  }

  function restoreJSON(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        if (!parsed || typeof parsed !== 'object' || (!Array.isArray(parsed.officeTasks) && !Array.isArray(parsed.staff))) {
          showToast('Invalid Pulse & Shift backup file.');
          return;
        }
        state = {
          version: SCHEMA_VERSION,
          hasSampleData: Boolean(parsed.hasSampleData),
          settings: {
            theme: parsed.settings?.theme === 'dark' ? 'dark' : 'light',
            voiceLang: parsed.settings?.voiceLang || 'en-IN',
            defaultRoundTripKm: Math.max(1, Number(parsed.settings?.defaultRoundTripKm) || 120)
          },
          staff: Array.isArray(parsed.staff) ? parsed.staff : [],
          stock: Array.isArray(parsed.stock) ? parsed.stock : [],
          officeTasks: Array.isArray(parsed.officeTasks) ? parsed.officeTasks : [],
          vehicleLogs: Array.isArray(parsed.vehicleLogs) ? parsed.vehicleLogs : [],
          personalTasks: Array.isArray(parsed.personalTasks) ? parsed.personalTasks : []
        };
        saveState();
        applyTheme();
        renderAll();
        showToast('Backup restored successfully');
      } catch (_) {
        showToast('Could not read JSON backup file.');
      }
    };
    reader.readAsText(file);
  }

  function copyWhatsAppSummary() {
    const text = buildWhatsAppSummary();
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text)
        .then(() => showToast('WhatsApp summary copied!'))
        .catch(() => fallbackCopy(text));
    } else {
      fallbackCopy(text);
    }
  }

  function fallbackCopy(text) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand('copy');
      showToast('WhatsApp summary copied!');
    } catch (_) {
      showToast('Copy failed — open Preview to copy manually.');
    }
    ta.remove();
  }

  // ---------- Event Bindings ----------
  function bindEvents() {
    // Theme toggle
    document.getElementById('theme-toggle-btn').addEventListener('click', toggleTheme);
    document.getElementById('setting-theme-btn').addEventListener('click', toggleTheme);

    // Bottom navigation
    document.querySelectorAll('.nav-tab').forEach((btn) => {
      btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    });

    // Toast action
    document.getElementById('toast-action').addEventListener('click', () => {
      if (toastActionFn) toastActionFn();
      document.getElementById('toast').classList.add('hidden');
    });

    // Modal close
    document.getElementById('sheet-close-btn').addEventListener('click', closeSheet);
    document.getElementById('sheet-backdrop').addEventListener('click', (e) => {
      if (e.target.id === 'sheet-backdrop') closeSheet();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') closeSheet();
    });

    // Voice & text capture
    micBtn.addEventListener('click', () => {
      voiceController.start(state.settings.voiceLang);
    });
    document.getElementById('listening-stop-btn').addEventListener('click', () => voiceController.stop());
    voiceInput.addEventListener('input', () => {
      overrideCategory = null;
      updateVoicePreview();
    });
    document.getElementById('voice-form').addEventListener('submit', (e) => {
      e.preventDefault();
      saveCapturedInput();
    });
    document.getElementById('voice-save-btn').addEventListener('click', saveCapturedInput);
    document.getElementById('voice-cancel-btn').addEventListener('click', () => {
      voiceInput.value = '';
      overrideCategory = null;
      updateVoicePreview();
    });
    document.querySelectorAll('[data-override-cat]').forEach((chip) => {
      chip.addEventListener('click', () => {
        overrideCategory = chip.dataset.overrideCat;
        updateVoicePreview();
      });
    });

    // Add buttons
    document.getElementById('btn-add-staff').addEventListener('click', () => openStaffSheet(null));
    document.getElementById('btn-add-stock').addEventListener('click', () => openStockSheet(null));
    document.getElementById('btn-add-office-task').addEventListener('click', openOfficeTaskSheet);
    document.getElementById('btn-add-fuel').addEventListener('click', openFuelSheet);
    document.getElementById('btn-add-custom-km').addEventListener('click', openCustomDistanceSheet);
    document.getElementById('btn-add-personal-task').addEventListener('click', openPersonalTaskSheet);

    // Quick round-trip button
    document.getElementById('btn-quick-roundtrip').addEventListener('click', () => {
      const km = state.settings.defaultRoundTripKm;
      const entry = {
        id: uid('vl'),
        type: 'distance',
        vehicle: 'car',
        km,
        cost: 0,
        fuelType: '',
        quantity: 0,
        unit: '',
        odometer: null,
        date: todayISO(),
        note: 'Round-trip commute',
        createdAt: Date.now()
      };
      state.vehicleLogs.unshift(entry);
      saveState();
      renderAll();
      showToast(`Added +${km} km commute`, 'Undo', () => {
        state.vehicleLogs = state.vehicleLogs.filter((l) => l.id !== entry.id);
        saveState();
        renderAll();
      });
    });

    // Delegated clicks inside main
    document.getElementById('app-main').addEventListener('click', (e) => {
      const editStaffBtn = e.target.closest('[data-edit-staff]');
      if (editStaffBtn) {
        e.stopPropagation();
        const found = state.staff.find((s) => s.id === editStaffBtn.dataset.editStaff);
        if (found) openStaffSheet(found);
        return;
      }

      const staffCard = e.target.closest('[data-cycle-staff]');
      if (staffCard) {
        const s = state.staff.find((x) => x.id === staffCard.dataset.cycleStaff);
        if (s) {
          const next = STAFF_STATUSES[(STAFF_STATUSES.indexOf(s.status) + 1) % STAFF_STATUSES.length];
          s.status = next;
          s.updatedAt = Date.now();
          saveState();
          renderAll();
          showToast(`${s.name} → ${next}`);
        }
        return;
      }

      const editStockBtn = e.target.closest('[data-edit-stock]');
      if (editStockBtn) {
        e.stopPropagation();
        const found = state.stock.find((s) => s.id === editStockBtn.dataset.editStock);
        if (found) openStockSheet(found);
        return;
      }

      const stockCard = e.target.closest('[data-cycle-stock]');
      if (stockCard) {
        const item = state.stock.find((x) => x.id === stockCard.dataset.cycleStock);
        if (item) {
          const next = STOCK_STATUSES[(STOCK_STATUSES.indexOf(item.status) + 1) % STOCK_STATUSES.length];
          item.status = next;
          item.updatedAt = Date.now();
          saveState();
          renderAll();
          showToast(`${item.name} → ${next}`);
        }
        return;
      }

      const toggleOffice = e.target.closest('[data-toggle-office]');
      if (toggleOffice) {
        const t = state.officeTasks.find((x) => x.id === toggleOffice.dataset.toggleOffice);
        if (t) {
          t.done = !t.done;
          saveState();
          renderAll();
        }
        return;
      }

      const delOffice = e.target.closest('[data-delete-office]');
      if (delOffice) {
        const removed = state.officeTasks.find((x) => x.id === delOffice.dataset.deleteOffice);
        if (removed) {
          state.officeTasks = state.officeTasks.filter((x) => x.id !== removed.id);
          saveState();
          renderAll();
          showToast('Task removed', 'Undo', () => {
            state.officeTasks.unshift(removed);
            saveState();
            renderAll();
          });
        }
        return;
      }

      const delVehicle = e.target.closest('[data-delete-vfuel]');
      if (delVehicle) {
        const removed = state.vehicleLogs.find((x) => x.id === delVehicle.dataset.deleteVfuel);
        if (removed) {
          state.vehicleLogs = state.vehicleLogs.filter((x) => x.id !== removed.id);
          saveState();
          renderAll();
          showToast('Vehicle log removed', 'Undo', () => {
            state.vehicleLogs.unshift(removed);
            saveState();
            renderAll();
          });
        }
        return;
      }

      const togglePersonal = e.target.closest('[data-toggle-personal]');
      if (togglePersonal) {
        const t = state.personalTasks.find((x) => x.id === togglePersonal.dataset.togglePersonal);
        if (t) {
          t.done = !t.done;
          saveState();
          renderAll();
        }
        return;
      }

      const delPersonal = e.target.closest('[data-delete-personal]');
      if (delPersonal) {
        const removed = state.personalTasks.find((x) => x.id === delPersonal.dataset.deletePersonal);
        if (removed) {
          state.personalTasks = state.personalTasks.filter((x) => x.id !== removed.id);
          saveState();
          renderAll();
          showToast('Errand removed', 'Undo', () => {
            state.personalTasks.unshift(removed);
            saveState();
            renderAll();
          });
        }
        return;
      }
    });

    // Filters
    document.querySelectorAll('#vehicle-filter-chips .chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        vehicleFilter = chip.dataset.vfilter;
        renderPersonalTab();
      });
    });

    document.querySelectorAll('#personal-filter-chips .chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        personalFilter = chip.dataset.pfilter;
        renderPersonalTab();
      });
    });

    // Summary & Backup
    document.getElementById('btn-toggle-wa-preview').addEventListener('click', (e) => {
      const pre = document.getElementById('wa-preview');
      const willShow = pre.classList.contains('hidden');
      pre.classList.toggle('hidden', !willShow);
      e.target.textContent = willShow ? 'Hide Preview' : 'Show Preview';
    });
    document.getElementById('btn-copy-whatsapp').addEventListener('click', copyWhatsAppSummary);
    document.getElementById('btn-export-csv').addEventListener('click', exportCSV);
    document.getElementById('btn-backup-json').addEventListener('click', backupJSON);
    document.getElementById('input-restore-json').addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      if (file) restoreJSON(file);
      e.target.value = '';
    });

    // Settings
    document.getElementById('setting-default-km').addEventListener('change', (e) => {
      const val = Math.max(1, Math.min(2000, Number(e.target.value) || 120));
      state.settings.defaultRoundTripKm = val;
      saveState();
      renderPersonalTab();
      showToast(`Default commute set to ${val} km`);
    });
    document.getElementById('setting-voice-lang').addEventListener('change', (e) => {
      state.settings.voiceLang = e.target.value;
      saveState();
      showToast(`Voice language: ${e.target.value}`);
    });

    const clearSample = () => {
      state = createEmptyState(state.settings);
      saveState();
      renderAll();
      showToast('Sample data cleared. Fresh workspace ready.');
    };
    document.getElementById('btn-clear-sample').addEventListener('click', clearSample);
    document.getElementById('banner-clear-sample').addEventListener('click', clearSample);

    document.getElementById('btn-load-sample').addEventListener('click', () => {
      const prevSettings = state.settings;
      state = createSampleState();
      state.settings = prevSettings;
      saveState();
      renderAll();
      showToast('Sample data loaded');
    });

    // Online/Offline indicator
    const updateNetStatus = () => {
      document.getElementById('offline-pill').classList.toggle('hidden', navigator.onLine);
    };
    window.addEventListener('online', updateNetStatus);
    window.addEventListener('offline', updateNetStatus);
    updateNetStatus();
  }

  // ---------- Service Worker ----------
  function registerServiceWorker() {
    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
      navigator.serviceWorker.register('./sw.js').catch(() => {
        // Silent fallback if registration is unavailable in sandbox preview
      });
    }
  }

  // ---------- Init ----------
  function init() {
    applyTheme();
    bindEvents();
    const initialHash = location.hash.replace('#', '');
    switchTab(['office', 'personal', 'summary'].includes(initialHash) ? initialHash : 'office');
    registerServiceWorker();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
