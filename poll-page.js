import { calculateResults, loadPolls, loadPoll, vote } from "./poll-service.js";

const polls = new Map();

function message(element, text) {
  element.textContent = text;
}

function storedVote(id) {
  // This is a convenience limit, not identity verification: clearing storage,
  // using private browsing, or another device can allow another vote.
  return localStorage.getItem(`bbpca-2027-priority-poll-${id}`);
}

function updateResults(poll) {
  if (poll.data) {
    const result = calculateResults(poll.data);
    poll.options.forEach((option, index) => {
      const text = `${result.options[index]} ${result.options[index] === 1 ? "vote" : "votes"} (${result.percentages[index]}%)`;
      option.result.textContent = text;
      option.progress.value = result.percentages[index];
      option.progress.setAttribute("aria-label", `${poll.labels[index]}: ${text}`);
    });
    poll.total.textContent = `Total combined votes: ${result.total}`;
  }
  let voted;
  try {
    voted = storedVote(poll.id);
  } catch {
    message(poll.status, "Browser storage is unavailable. Voting is disabled on this browser.");
    poll.buttons.forEach(button => { button.disabled = true; });
    return;
  }
  poll.buttons.forEach(button => { button.disabled = !poll.data || Boolean(voted) || poll.busy; });
  if (!poll.data) return;
  if (voted === "voted") message(poll.status, "Thank you for voting!");
  if (voted === "pending") message(poll.status, "Your vote is pending or could not be confirmed. Please do not vote again on this browser.");
  if (!voted && !poll.busy) message(poll.status, "");
}

function makePoll(card) {
  const id = card.dataset.poll;
  const choices = card.querySelector(".poll-choices");
  const labels = Array.from(choices.children, choice => choice.textContent.trim());
  const controls = card.querySelector(".poll-controls");
  controls.replaceChildren();
  const poll = { id, labels, buttons: [], options: [], data: null, busy: false };
  labels.forEach((label, index) => {
    const wrapper = document.createElement("div");
    wrapper.className = "poll-option";
    const button = document.createElement("button");
    button.type = "button";
    button.className = "button button-dark";
    button.textContent = `Vote: ${label}`;
    button.disabled = true;
    button.addEventListener("click", () => submitVote(poll, index + 1));
    const progress = document.createElement("progress");
    progress.max = 100;
    progress.value = 0;
    progress.setAttribute("aria-label", `${label}: results unavailable`);
    const result = document.createElement("p");
    result.className = "poll-result";
    result.textContent = "Results unavailable";
    wrapper.append(button, progress, result);
    controls.append(wrapper);
    poll.buttons.push(button);
    poll.options.push({ progress, result });
  });
  choices.hidden = true;
  poll.total = document.createElement("p");
  poll.total.textContent = "Total combined votes: unavailable";
  poll.status = document.createElement("p");
  poll.status.className = "poll-status";
  poll.status.setAttribute("role", "status");
  poll.status.textContent = "Loading poll results...";
  controls.append(poll.total, poll.status);

  return poll;
}

async function submitVote(poll, option) {
  const key = `bbpca-2027-priority-poll-${poll.id}`;
  try {
    if (storedVote(poll.id)) return;
    // Reserve the browser's vote before sending it. If the browser closes while
    // the network request is pending, it cannot accidentally send a second vote.
    localStorage.setItem(key, "pending");
  } catch {
    message(poll.status, "Browser storage is unavailable. Voting is disabled on this browser.");
    updateResults(poll);
    return;
  }
  poll.busy = true;
  updateResults(poll);
  message(poll.status, "Submitting your vote. Please keep this page open.");
  try {
    await vote(poll.id, option);
  } catch (error) {
    console.error("Vote failed:", error);
    // Only a definite rejection is safe to retry. Network failures may have
    // occurred after the server counted the vote, so keep the pending marker.
    const rejected = error.code === "permission-denied" || error.code === "invalid-argument" ||
      (typeof error.code === "string" && error.code.startsWith("auth/"));
    let cleared = false;
    if (rejected) {
      try {
        localStorage.removeItem(key);
        cleared = true;
      } catch (storageError) { console.error("Could not clear pending vote:", storageError); }
    }
    poll.busy = false;
    updateResults(poll);
    message(poll.status, rejected && cleared
      ? "Your vote was not accepted. Please check your connection and try again."
      : "Your vote could not be confirmed or its browser status could not be cleared. Please contact an administrator before trying again.");
    return;
  }
  let statusSaved = true;
  try {
    localStorage.setItem(key, "voted");
  } catch (error) {
    console.error("Could not save vote status:", error);
    statusSaved = false;
  }
  poll.busy = false;
  try {
    poll.data = await loadPoll(poll.id);
    updateResults(poll);
    if (!statusSaved) message(poll.status, "Your vote was counted, but this browser could not save its vote status.");
  } catch (error) {
    console.error("Refreshing poll results failed:", error);
    updateResults(poll);
    message(poll.status, "Thank you for voting! Your vote was counted, but results could not be refreshed.");
  }
}

document.querySelectorAll(".poll-card").forEach(card => {
  const poll = makePoll(card);
  polls.set(poll.id, poll);
});

// Keep buttons in other open tabs in sync with this browser's saved vote.
window.addEventListener("storage", event => {
  for (const [id, poll] of polls) {
    if (event.key === `bbpca-2027-priority-poll-${id}` || event.key === null) updateResults(poll);
  }
});

try {
  const data = await loadPolls();
  for (const [id, poll] of polls) {
    poll.data = data[id];
    message(poll.status, "");
    updateResults(poll);
  }
} catch (error) {
  console.error("Poll setup or loading failed:", error);
  polls.forEach(poll => {
    message(poll.status, `Poll results are unavailable: ${error.message}`);
  });
}
