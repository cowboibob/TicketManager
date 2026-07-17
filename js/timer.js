/**
 * timer.js
 * Handles precision timing logic, formatting, and drift-free updates.
 */

/**
 * Formats a duration in seconds into HH:MM:SS.
 * @param {number} totalSeconds 
 * @returns {string} Formatted string "HH:MM:SS"
 */
export function formatHMS(totalSeconds) {
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = totalSeconds % 60;

  const pad = (num) => String(num).padStart(2, '0');
  return `${pad(h)}:${pad(m)}:${pad(s)}`;
}

/**
 * Formats a duration in seconds to a readable short string like "2h 15m".
 * @param {number} totalSeconds 
 * @returns {string} E.g. "0h 15m" or "2h 45m"
 */
export function formatReadable(totalSeconds) {
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  return `${h}h ${m}m`;
}

/**
 * Calculates current active time for a ticket that is currently running.
 * Uses Date.now() subtraction to guarantee accuracy against browser throttling.
 * @param {number} accumulatedTime Seconds logged before starting the timer
 * @param {number} startTimeMs Timestamp in ms when timer was started
 * @returns {number} Current total seconds
 */
export function calculateElapsedSeconds(accumulatedTime, startTimeMs) {
  if (!startTimeMs) return accumulatedTime;
  const elapsedMs = Date.now() - startTimeMs;
  return accumulatedTime + Math.floor(elapsedMs / 1000);
}
