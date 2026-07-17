/**
 * algorithm.js
 * Adaptive ticket sorting algorithm based on frequency and duration.
 */

// Weights for scoring function (modifiable)
const WEIGHTS = {
  FREQUENCY: 6.0,  // Weight for number of distinct days worked on
  DURATION: 4.0    // Weight for total hours spent
};

/**
 * Sorts tickets based on their historical frequency and duration.
 * Called when archiving the day, to prepare the order for the next day.
 * 
 * @param {Array} tickets Current active tickets array
 * @param {Array} history Historical log of past days
 * @returns {Array} New sorted copy of tickets
 */
export function sortTicketsForNextDay(tickets, history) {
  if (!history || history.length === 0) {
    // If no history, preserve current order
    return [...tickets];
  }

  // Map to store accumulated statistics per ticket key
  const statsMap = {};

  // Initialize stats for all current tickets to make sure they are tracked
  tickets.forEach(ticket => {
    statsMap[ticket.key] = {
      frequency: 0,
      totalDurationSeconds: 0
    };
  });

  // Calculate stats from history
  history.forEach(day => {
    // A ticket counts towards frequency once per day if duration > 0
    day.tickets.forEach(loggedTicket => {
      const key = loggedTicket.key;
      const duration = loggedTicket.duration || 0;

      if (duration > 0) {
        if (!statsMap[key]) {
          statsMap[key] = { frequency: 0, totalDurationSeconds: 0 };
        }
        statsMap[key].frequency += 1;
        statsMap[key].totalDurationSeconds += duration;
      }
    });
  });

  // Calculate scores and attach to tickets
  const scoredTickets = tickets.map(ticket => {
    const stats = statsMap[ticket.key] || { frequency: 0, totalDurationSeconds: 0 };
    const totalHours = stats.totalDurationSeconds / 3600;

    // Calculate score using weights
    const score = (stats.frequency * WEIGHTS.FREQUENCY) + (totalHours * WEIGHTS.DURATION);

    return {
      ...ticket,
      _score: score,
      _freq: stats.frequency,
      _durationHrs: totalHours
    };
  });

  // Sort: descending by score, tie-breaking by ticket key alphabetically
  scoredTickets.sort((a, b) => {
    if (b._score !== a._score) {
      return b._score - a._score;
    }
    return a.key.localeCompare(b.key);
  });

  // Strip temporary properties before returning
  return scoredTickets.map(({ _score, _freq, _durationHrs, ...ticket }) => ticket);
}
