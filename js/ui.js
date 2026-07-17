/**
 * ui.js
 * Controls all DOM rendering, event handling, tab switches, and visual feedback.
 */

import { formatHMS, formatReadable, calculateElapsedSeconds } from './timer.js';
import { loadTickets, saveTickets, archiveCurrentDay, syncWithJiraPlaceholder, exportBackup, importBackup } from './storage.js';
import { sortTicketsForNextDay } from './algorithm.js';

// Application State (in-memory cache for active UI session)
let tickets = [];
let activeTicketId = null;
let startTimeMs = null;
let timerInterval = null;
let currentRecapWeekStart = getMonday(new Date());

/**
 * Initializes the UI. Loads tickets and wires event listeners.
 */
export function initUI() {
  tickets = loadTickets();
  
  // Restore running timer state if any ticket was saved as active
  const running = tickets.find(t => t.isActive);
  if (running) {
    activeTicketId = running.id;
    // If it was saved as active, we can estimate start time or default to Date.now()
    startTimeMs = Date.now();
    startTicker();
  }

  setupEventListeners();
  switchTab('tracker');
  renderTickets();
}

/**
 * Main event listener setup.
 */
function setupEventListeners() {
  // Tab Switching
  document.getElementById('tab-tracker').addEventListener('click', () => switchTab('tracker'));
  document.getElementById('tab-recap').addEventListener('click', () => switchTab('recap'));

  // Ticket creation
  const addForm = document.getElementById('add-ticket-form');
  addForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const keyInput = document.getElementById('ticket-key');
    const titleInput = document.getElementById('ticket-title');
    
    const key = keyInput.value.trim().toUpperCase();
    const title = titleInput.value.trim();
    
    if (!key || !title) {
      showToast('Please fill in both Ticket Key and Description', 'warning');
      return;
    }

    // Check if key already exists in active tickets
    if (tickets.some(t => t.key === key)) {
      showToast(`Ticket with key ${key} already exists!`, 'warning');
      return;
    }

    const newTicket = {
      id: Date.now().toString(),
      key,
      title,
      timeBookedToday: 0,
      isActive: false
    };

    tickets.push(newTicket);
    saveTickets(tickets);
    renderTickets();

    keyInput.value = '';
    titleInput.value = '';
    keyInput.focus();
    showToast(`Added ticket ${key}`);
  });

  // End Day action
  document.getElementById('btn-end-day').addEventListener('click', () => {
    showConfirmModal(
      'Complete and Archive Day?',
      'This will save all of today\'s logged hours to the history log, reset active timers to 0, and re-order the tickets for tomorrow based on your usage frequency and duration.',
      () => {
        // If there's an active timer, stop it first
        if (activeTicketId) {
          stopActiveTimer();
        }
        
        tickets = archiveCurrentDay(tickets, sortTicketsForNextDay);
        renderTickets();
        showToast('Day completed! Today\'s hours archived.', 'success');
      }
    );
  });

  // Weekly Recap navigation
  document.getElementById('recap-prev-week').addEventListener('click', () => {
    currentRecapWeekStart.setDate(currentRecapWeekStart.getDate() - 7);
    renderWeeklyRecap();
  });

  document.getElementById('recap-next-week').addEventListener('click', () => {
    currentRecapWeekStart.setDate(currentRecapWeekStart.getDate() + 7);
    renderWeeklyRecap();
  });

  document.getElementById('recap-curr-week').addEventListener('click', () => {
    currentRecapWeekStart = getMonday(new Date());
    renderWeeklyRecap();
  });

  // Backup & Import Settings
  document.getElementById('btn-export').addEventListener('click', () => {
    try {
      const backupStr = exportBackup();
      const blob = new Blob([backupStr], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `ticket_manager_backup_${new Date().toISOString().split('T')[0]}.json`;
      a.click();
      URL.revokeObjectURL(url);
      showToast('Backup JSON downloaded successfully!', 'success');
    } catch (err) {
      showToast('Failed to export backup: ' + err.message, 'error');
    }
  });

  document.getElementById('btn-import').addEventListener('click', () => {
    const fileInput = document.getElementById('import-file-input');
    fileInput.click();
  });

  document.getElementById('import-file-input').addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = function(evt) {
      try {
        const success = importBackup(evt.target.result);
        if (success) {
          tickets = loadTickets();
          renderTickets();
          if (activeTicketId) {
            stopActiveTimer();
          }
          showToast('Backup restored successfully!', 'success');
        }
      } catch (err) {
        showToast(err.message, 'error');
      }
    };
    reader.readAsText(file);
    e.target.value = ''; // Reset input
  });
}

/**
 * Handles switching between Tracker and Recap views.
 */
function switchTab(tabName) {
  const trackerTab = document.getElementById('tab-tracker');
  const recapTab = document.getElementById('tab-recap');
  const trackerSection = document.getElementById('section-tracker');
  const recapSection = document.getElementById('section-recap');

  if (tabName === 'tracker') {
    trackerTab.classList.add('active');
    recapTab.classList.remove('active');
    trackerSection.style.display = 'block';
    recapSection.style.display = 'none';
    renderTickets();
  } else {
    trackerTab.classList.remove('active');
    recapTab.classList.add('active');
    trackerSection.style.display = 'none';
    recapSection.style.display = 'block';
    renderWeeklyRecap();
  }
}

/**
 * Renders the active tickets grid.
 */
function renderTickets() {
  const container = document.getElementById('tickets-container');
  container.innerHTML = '';

  if (tickets.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <p>No tickets added yet. Fill in the form above to add your first JIRA ticket!</p>
      </div>
    `;
    return;
  }

  tickets.forEach(ticket => {
    const isThisActive = ticket.id === activeTicketId;
    const currentSeconds = isThisActive 
      ? calculateElapsedSeconds(ticket.timeBookedToday, startTimeMs)
      : ticket.timeBookedToday;

    const card = document.createElement('div');
    card.className = `ticket-card ${isThisActive ? 'running' : ''}`;
    card.dataset.id = ticket.id;

    // Build ticket card structure
    card.innerHTML = `
      <div class="ticket-info">
        <span class="ticket-key">${escapeHtml(ticket.key)}</span>
        <h3 class="ticket-title">${escapeHtml(ticket.title)}</h3>
      </div>
      
      <div class="ticket-timer-display" id="display-${ticket.id}">
        ${formatHMS(currentSeconds)}
      </div>

      <div class="ticket-controls">
        <div class="adjust-buttons">
          <button class="btn-adjust btn-sub" title="Subtract 15 minutes" data-id="${ticket.id}">-15m</button>
          <button class="btn-adjust btn-add" title="Add 15 minutes" data-id="${ticket.id}">+15m</button>
        </div>
        <div class="action-buttons">
          <button class="btn-card-action btn-sync" title="Sync with JIRA" data-id="${ticket.id}">
            <svg class="icon" viewBox="0 0 24 24"><path fill="currentColor" d="M19 8l-4 4h3c0 3.31-2.69 6-6 6c-1.01 0-1.97-.25-2.8-.7l-1.46 1.46C8.97 19.54 10.43 20 12 20c4.42 0 8-3.58 8-8h3l-4-4zM6 12c0-3.31 2.69-6 6-6c1.01 0 1.97.25 2.8.7l1.46-1.46C15.03 4.46 13.57 4 12 4c-4.42 0-8 3.58-8 8H1l4 4l4-4H6z"/></svg>
          </button>
          <button class="btn-card-action btn-delete" title="Delete Ticket" data-id="${ticket.id}">
            <svg class="icon" viewBox="0 0 24 24"><path fill="currentColor" d="M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z"/></svg>
          </button>
        </div>
      </div>
    `;

    // Click anywhere on card (except controls) to toggle timer
    card.addEventListener('click', (e) => {
      if (e.target.closest('.ticket-controls')) return;
      toggleTimer(ticket.id);
    });

    // Add adjustment listeners
    card.querySelector('.btn-add').addEventListener('click', (e) => {
      e.stopPropagation();
      adjustTime(ticket.id, 15 * 60);
    });

    card.querySelector('.btn-sub').addEventListener('click', (e) => {
      e.stopPropagation();
      adjustTime(ticket.id, -15 * 60);
    });

    // Delete listener
    card.querySelector('.btn-delete').addEventListener('click', (e) => {
      e.stopPropagation();
      showConfirmModal(
        'Delete Ticket?',
        `Are you sure you want to delete ${ticket.key}? Historical logged logs for this key will remain in your weekly recap reports.`,
        () => deleteTicket(ticket.id)
      );
    });

    // Sync Jira listener
    card.querySelector('.btn-sync').addEventListener('click', (e) => {
      e.stopPropagation();
      triggerJiraSync(ticket);
    });

    container.appendChild(card);
  });
}

/**
 * Toggles a ticket's timer state.
 */
function toggleTimer(id) {
  const index = tickets.findIndex(t => t.id === id);
  if (index === -1) return;

  if (activeTicketId === id) {
    // Stop running timer
    stopActiveTimer();
  } else {
    // If another timer is running, stop it first
    if (activeTicketId) {
      stopActiveTimer();
    }
    // Start this timer
    activeTicketId = id;
    startTimeMs = Date.now();
    tickets[index].isActive = true;
    saveTickets(tickets);
    startTicker();
    renderTickets();
    showToast(`Started timer for ${tickets[index].key}`);
  }
}

/**
 * Stops the currently active timer. Saves accumulated time.
 */
function stopActiveTimer() {
  if (!activeTicketId) return;

  const index = tickets.findIndex(t => t.id === activeTicketId);
  if (index !== -1) {
    const elapsed = calculateElapsedSeconds(tickets[index].timeBookedToday, startTimeMs);
    tickets[index].timeBookedToday = elapsed;
    tickets[index].isActive = false;
    showToast(`Stopped timer for ${tickets[index].key}. Total: ${formatReadable(elapsed)}`);
  }

  activeTicketId = null;
  startTimeMs = null;
  saveTickets(tickets);
  stopTicker();
  renderTickets();
}

/**
 * Periodically increments the display of the active timer.
 */
function startTicker() {
  if (timerInterval) clearInterval(timerInterval);
  timerInterval = setInterval(() => {
    if (!activeTicketId) return;
    const ticket = tickets.find(t => t.id === activeTicketId);
    if (!ticket) return;

    const display = document.getElementById(`display-${activeTicketId}`);
    if (display) {
      const liveSeconds = calculateElapsedSeconds(ticket.timeBookedToday, startTimeMs);
      display.textContent = formatHMS(liveSeconds);
    }
  }, 250); // Tick faster than 1s to ensure visual updates align
}

function stopTicker() {
  if (timerInterval) {
    clearInterval(timerInterval);
    timerInterval = null;
  }
}

/**
 * Manually adjusts logged time for a ticket.
 */
function adjustTime(id, secondsDelta) {
  const index = tickets.findIndex(t => t.id === id);
  if (index === -1) return;

  let currentTotal = tickets[index].timeBookedToday;
  
  // If active, calculate elapsed time first, then apply adjustment
  if (activeTicketId === id) {
    currentTotal = calculateElapsedSeconds(currentTotal, startTimeMs);
    startTimeMs = Date.now(); // reset start mark to now
  }

  currentTotal = Math.max(0, currentTotal + secondsDelta);
  tickets[index].timeBookedToday = currentTotal;
  saveTickets(tickets);
  
  // Re-render
  renderTickets();
  
  const sign = secondsDelta > 0 ? '+' : '';
  const amt = Math.abs(secondsDelta / 60);
  showToast(`Adjusted ${tickets[index].key} by ${sign}${amt}m`);
}

/**
 * Deletes a ticket card.
 */
function deleteTicket(id) {
  if (activeTicketId === id) {
    stopActiveTimer();
  }
  tickets = tickets.filter(t => t.id !== id);
  saveTickets(tickets);
  renderTickets();
  showToast('Ticket deleted');
}

/**
 * Triggers the mock JIRA synchronization worklog process.
 */
async function triggerJiraSync(ticket) {
  // Determine time to book
  let currentTotal = ticket.timeBookedToday;
  if (activeTicketId === ticket.id) {
    currentTotal = calculateElapsedSeconds(currentTotal, startTimeMs);
  }

  if (currentTotal < 60) {
    showToast('Cannot sync: Booked time must be at least 1 minute.', 'warning');
    return;
  }

  const syncBtn = document.querySelector(`.ticket-card[data-id="${ticket.id}"] .btn-sync`);
  if (syncBtn) {
    syncBtn.classList.add('syncing');
    syncBtn.disabled = true;
  }

  showToast(`Syncing worklog for ${ticket.key} to JIRA...`, 'info');

  try {
    const result = await syncWithJiraPlaceholder(ticket.key, currentTotal);
    if (result.success) {
      showToast(`JIRA Synced: Booked ${result.timeLoggedFormatted} on ${result.issue}!`, 'success');
    }
  } catch (err) {
    showToast(`Sync failed: ${err.message}`, 'error');
  } finally {
    if (syncBtn) {
      syncBtn.classList.remove('syncing');
      syncBtn.disabled = false;
    }
  }
}

/**
 * Weekly Recap Render logic.
 * Aggregates logs for Monday to Friday for the selected week.
 */
function renderWeeklyRecap() {
  const monday = new Date(currentRecapWeekStart);
  
  // Get Mon-Fri Date objects
  const workWeek = [];
  for (let i = 0; i < 5; i++) {
    const day = new Date(monday);
    day.setDate(monday.getDate() + i);
    workWeek.push(day);
  }

  // Format header display
  const weekRangeEl = document.getElementById('recap-week-range');
  const formatShort = (d) => d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
  weekRangeEl.textContent = `${formatShort(workWeek[0])} - ${formatShort(workWeek[4])}`;

  // Read history log
  const history = JSON.parse(localStorage.getItem('jira_tracker_history')) || [];
  
  // We want to map ticketKey -> [MonSeconds, TueSeconds, WedSeconds, ThuSeconds, FriSeconds]
  const recapData = {};
  
  // Track total workweek duration
  let grandTotalSeconds = 0;

  // Initialize dates we care about (ISO YYYY-MM-DD)
  const isoDates = workWeek.map(d => d.toISOString().split('T')[0]);

  // Aggregate logs
  history.forEach(day => {
    const dateIdx = isoDates.indexOf(day.date);
    if (dateIdx !== -1) { // It's one of the Monday-Friday workdays for this week
      day.tickets.forEach(t => {
        if (!recapData[t.key]) {
          recapData[t.key] = {
            key: t.key,
            title: t.title,
            durations: [0, 0, 0, 0, 0] // Mon, Tue, Wed, Thu, Fri
          };
        }
        recapData[t.key].durations[dateIdx] += t.duration;
        grandTotalSeconds += t.duration;
      });
    }
  });

  const tableBody = document.getElementById('recap-table-body');
  const totalDisplay = document.getElementById('recap-total-hours');
  
  tableBody.innerHTML = '';
  totalDisplay.textContent = `${(grandTotalSeconds / 3600).toFixed(2)}h`;

  const rows = Object.values(recapData);

  if (rows.length === 0) {
    tableBody.innerHTML = `
      <tr>
        <td colspan="7" class="recap-empty">
          No time logs archived for this workweek (Mon-Fri).
        </td>
      </tr>
    `;
    return;
  }

  // Render rows
  rows.forEach(row => {
    const tr = document.createElement('tr');
    
    // Sum rows total
    const rowTotalSeconds = row.durations.reduce((sum, val) => sum + val, 0);
    const rowTotalHours = (rowTotalSeconds / 3600).toFixed(2);

    const formatHour = (sec) => sec > 0 ? `${(sec / 3600).toFixed(2)}h` : '-';

    tr.innerHTML = `
      <td class="col-ticket">
        <div class="recap-ticket-info">
          <span class="recap-key">${escapeHtml(row.key)}</span>
          <span class="recap-title">${escapeHtml(row.title)}</span>
        </div>
      </td>
      <td class="col-day">${formatHour(row.durations[0])}</td>
      <td class="col-day">${formatHour(row.durations[1])}</td>
      <td class="col-day">${formatHour(row.durations[2])}</td>
      <td class="col-day">${formatHour(row.durations[3])}</td>
      <td class="col-day">${formatHour(row.durations[4])}</td>
      <td class="col-total">${rowTotalHours}h</td>
    `;
    tableBody.appendChild(tr);
  });

  // Render visual breakdown bar chart below the table
  renderVisualBreakdown(rows, grandTotalSeconds);
}

/**
 * Renders visual bar indicators for weekly time allocations.
 */
function renderVisualBreakdown(rows, grandTotalSeconds) {
  const container = document.getElementById('recap-visual-breakdown');
  container.innerHTML = '';

  if (grandTotalSeconds === 0) return;

  const header = document.createElement('h4');
  header.textContent = 'Weekly Time Distribution';
  header.style.marginBottom = '1rem';
  header.style.color = 'var(--text-muted)';
  container.appendChild(header);

  // Sort rows by total duration descending
  const sortedRows = [...rows].sort((a, b) => {
    const sumA = a.durations.reduce((s, v) => s + v, 0);
    const sumB = b.durations.reduce((s, v) => s + v, 0);
    return sumB - sumA;
  });

  sortedRows.forEach(row => {
    const rowTotalSec = row.durations.reduce((sum, v) => sum + v, 0);
    const percentage = ((rowTotalSec / grandTotalSeconds) * 100).toFixed(1);
    const hours = (rowTotalSec / 3600).toFixed(2);

    const barWrapper = document.createElement('div');
    barWrapper.className = 'breakdown-row';
    barWrapper.innerHTML = `
      <div class="breakdown-label">
        <span class="breakdown-key">${escapeHtml(row.key)}</span>
        <span class="breakdown-hrs">${hours}h (${percentage}%)</span>
      </div>
      <div class="breakdown-track">
        <div class="breakdown-fill" style="width: ${percentage}%"></div>
      </div>
    `;
    container.appendChild(barWrapper);
  });
}

/**
 * Finds Monday of the week for a given date.
 */
function getMonday(d) {
  d = new Date(d);
  const day = d.getDay();
  // Monday is 1, Sunday is 0. If Sunday, go back 6 days, otherwise back (day - 1) days.
  const diff = d.getDate() - day + (day === 0 ? -6 : 1);
  return new Date(d.setDate(diff));
}

/**
 * Toast Notification Implementation.
 */
function showToast(message, type = 'info') {
  const container = document.getElementById('toast-container');
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.textContent = message;

  container.appendChild(toast);
  
  // Fade in, then remove
  setTimeout(() => toast.classList.add('visible'), 10);
  
  setTimeout(() => {
    toast.classList.remove('visible');
    toast.addEventListener('transitionend', () => toast.remove());
  }, 3500);
}

/**
 * Custom Confirmation Modal Implementation.
 */
function showConfirmModal(title, text, onConfirm) {
  const overlay = document.getElementById('modal-overlay');
  const modalTitle = document.getElementById('modal-title');
  const modalText = document.getElementById('modal-text');
  const confirmBtn = document.getElementById('modal-btn-confirm');
  const cancelBtn = document.getElementById('modal-btn-cancel');

  modalTitle.textContent = title;
  modalText.textContent = text;
  overlay.classList.add('visible');

  // Remove old event listeners
  const newConfirmBtn = confirmBtn.cloneNode(true);
  const newCancelBtn = cancelBtn.cloneNode(true);
  confirmBtn.parentNode.replaceChild(newConfirmBtn, confirmBtn);
  cancelBtn.parentNode.replaceChild(newCancelBtn, cancelBtn);

  newConfirmBtn.addEventListener('click', () => {
    overlay.classList.remove('visible');
    onConfirm();
  });

  newCancelBtn.addEventListener('click', () => {
    overlay.classList.remove('visible');
  });
}

/**
 * HTML escaper for rendering user inputs safely.
 */
function escapeHtml(unsafe) {
  return unsafe
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}
