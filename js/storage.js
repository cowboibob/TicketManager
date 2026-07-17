/**
 * storage.js
 * Manages client-side storage (localStorage) for tickets, daily history, and configurations.
 * Includes placeholders for future JIRA integration.
 */

const STORAGE_KEYS = {
  TICKETS: 'jira_tracker_tickets',
  HISTORY: 'jira_tracker_history',
  SETTINGS: 'jira_tracker_settings'
};

// Initial state if nothing is stored
const DEFAULT_TICKETS = [
  { id: '1', key: 'JIRA-101', title: 'Daily Standup & Sync', timeBookedToday: 0, isActive: false },
  { id: '2', key: 'JIRA-102', title: 'Refactoring UI Components', timeBookedToday: 0, isActive: false },
  { id: '3', key: 'JIRA-103', title: 'Code Review & PRs', timeBookedToday: 0, isActive: false }
];

/**
 * Loads current tickets. If empty, initializes with defaults.
 */
export function loadTickets() {
  const data = localStorage.getItem(STORAGE_KEYS.TICKETS);
  if (!data) {
    saveTickets(DEFAULT_TICKETS);
    return JSON.parse(JSON.stringify(DEFAULT_TICKETS));
  }
  return JSON.parse(data);
}

/**
 * Saves current tickets.
 */
export function saveTickets(tickets) {
  localStorage.setItem(STORAGE_KEYS.TICKETS, JSON.stringify(tickets));
}

/**
 * Loads historical logs.
 */
export function loadHistory() {
  const data = localStorage.getItem(STORAGE_KEYS.HISTORY);
  return data ? JSON.parse(data) : [];
}

/**
 * Saves historical logs.
 */
export function saveHistory(history) {
  localStorage.setItem(STORAGE_KEYS.HISTORY, JSON.stringify(history));
}

/**
 * Archives the current day's bookings.
 * Appends today's records to the history log, runs the adaptive sorting algorithm
 * to prepare the list for tomorrow, and resets today's active durations to 0.
 * @param {Array} tickets Current ticket array
 * @param {Function} sortAlgorithm Sorts the tickets based on history
 * @returns {Array} Reset and sorted tickets for the next day
 */
export function archiveCurrentDay(tickets, sortAlgorithm) {
  const history = loadHistory();
  const todayStr = new Date().toISOString().split('T')[0];

  // Prepare log entries for tickets with time booked today
  const entries = tickets
    .filter(t => t.timeBookedToday > 0)
    .map(t => ({
      key: t.key,
      title: t.title,
      duration: t.timeBookedToday // in seconds
    }));

  if (entries.length > 0) {
    // Check if we already have an entry for today (and merge or replace)
    const existingIndex = history.findIndex(h => h.date === todayStr);
    if (existingIndex !== -1) {
      // Merge: aggregate time if logged multiple times
      entries.forEach(newEntry => {
        const match = history[existingIndex].tickets.find(t => t.key === newEntry.key);
        if (match) {
          match.duration += newEntry.duration;
        } else {
          history[existingIndex].tickets.push(newEntry);
        }
      });
    } else {
      history.push({
        date: todayStr,
        tickets: entries
      });
    }
    saveHistory(history);
  }

  // Rank/re-sort the tickets template using the adaptive algorithm
  let nextDayTickets = sortAlgorithm(tickets, history);

  // Reset today's booked times and active status for all tickets
  nextDayTickets = nextDayTickets.map(t => ({
    ...t,
    timeBookedToday: 0,
    isActive: false
  }));

  saveTickets(nextDayTickets);
  return nextDayTickets;
}

/**
 * Mock JIRA API implementation.
 * Prepares the structural payload that would be sent to JIRA's worklog endpoint.
 * URL: /rest/api/2/issue/{issueIdOrKey}/worklog
 */
export async function syncWithJiraPlaceholder(ticketKey, timeInSeconds) {
  // Simulate JIRA API call delay
  return new Promise((resolve, reject) => {
    setTimeout(() => {
      if (!ticketKey) {
        reject(new Error("Invalid ticket key"));
        return;
      }
      
      const hours = (timeInSeconds / 3600).toFixed(2);
      const minutes = Math.round(timeInSeconds / 60);

      const jiraPayload = {
        comment: "Time logged via local TicketManager App",
        timeSpent: `${minutes}m`,
        started: new Date().toISOString()
      };

      console.log(`[JIRA API Placeholder] Syncing worklog to JIRA for ${ticketKey}:`, jiraPayload);
      
      resolve({
        success: true,
        issue: ticketKey,
        timeLoggedFormatted: `${hours}h (${minutes}m)`,
        syncedAt: new Date().toISOString(),
        worklogId: Math.floor(Math.random() * 1000000).toString()
      });
    }, 800); // 800ms artificial network latency
  });
}

/**
 * Exports all storage state as a JSON file string.
 */
export function exportBackup() {
  const backup = {
    tickets: loadTickets(),
    history: loadHistory(),
    version: '1.0.0',
    exportedAt: new Date().toISOString()
  };
  return JSON.stringify(backup, null, 2);
}

/**
 * Imports backup JSON data.
 */
export function importBackup(jsonString) {
  try {
    const data = JSON.parse(jsonString);
    if (!data.tickets || !data.history) {
      throw new Error("Missing tickets or history array.");
    }
    
    // Save to local storage
    saveTickets(data.tickets);
    saveHistory(data.history);
    return true;
  } catch (error) {
    console.error("Backup import failed:", error);
    throw new Error("Invalid backup JSON format: " + error.message);
  }
}
