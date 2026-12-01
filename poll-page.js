import { fields, calculateResults, loadPolls, loadPoll, vote, signIn, signOut, watchAuth, saveCounts } from "./poll-service.js";

const polls = new Map();
let signedIn = false;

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

function fillAdmin(poll) {
  if (!poll.data) return;
  poll.baseline = { ...poll.data };
  fields.forEach(field => { poll.inputs[field].value = poll.data[field]; });
}

function updateAdmin(poll) {
  poll.login.hidden = signedIn;
  poll.editor.hidden = !signedIn;
  poll.signout.hidden = !signedIn;
  poll.save.disabled = !poll.data;
}

function makePoll(card) {
  const id = card.dataset.poll;
  const choices = card.querySelector(".poll-choices");
  const labels = Array.from(choices.children, choice => choice.textContent.trim());
  const controls = card.querySelector(".poll-controls");
  controls.replaceChildren();
  const poll = { id, labels, buttons: [], options: [], inputs: {}, data: null, baseline: null, busy: false };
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

  const admin = document.createElement("details");
  admin.className = "admin";
  admin.innerHTML = `<summary>Administrative Vote Updates</summary>
    <p>Administrator sign-in is required to change totals.</p>
    <form class="admin-login">
      <label>Email <input type="email" name="email" autocomplete="username" required></label>
      <label>Password <input type="password" name="password" autocomplete="current-password" required></label>
      <button class="button button-dark" type="submit">Sign in</button>
    </form>
    <form class="admin-editor" hidden></form>
    <button class="button button-dark admin-signout" type="button" hidden>Sign out</button>
    <p class="admin-status" role="status"></p>`;
  controls.append(admin);
  poll.login = admin.querySelector(".admin-login");
  poll.editor = admin.querySelector(".admin-editor");
  poll.signout = admin.querySelector(".admin-signout");
  poll.adminStatus = admin.querySelector(".admin-status");
  ["Website", "Facebook", "Instagram"].forEach(source => {
    const group = document.createElement("fieldset");
    const legend = document.createElement("legend");
    legend.textContent = `${source} votes`;
    group.append(legend);
    labels.forEach((label, index) => {
      const field = `option${index + 1}${source}`;
      const inputLabel = document.createElement("label");
      inputLabel.textContent = `Option ${index + 1}: ${label}`;
      const input = document.createElement("input");
      input.type = "number";
      input.min = "0";
      input.max = "1000000000";
      input.step = "1";
      input.required = true;
      inputLabel.append(input);
      group.append(inputLabel);
      poll.inputs[field] = input;
    });
    poll.editor.append(group);
  });
  poll.save = document.createElement("button");
  poll.save.className = "button button-dark";
  poll.save.type = "submit";
  poll.save.textContent = "Save Changes";
  poll.editor.append(poll.save);
  poll.login.addEventListener("submit", async event => {
    event.preventDefault();
    const button = poll.login.querySelector("button");
    button.disabled = true;
    message(poll.adminStatus, "Signing in...");
    try {
      await signIn(poll.login.elements.email.value, poll.login.elements.password.value);
      poll.login.reset();
      message(poll.adminStatus, "Signed in. Only authorized administrators can save changes.");
    } catch (error) {
      console.error("Administrator sign-in failed:", error);
      message(poll.adminStatus, "Sign-in failed. Check your credentials and connection.");
    } finally { button.disabled = false; }
  });
  poll.signout.addEventListener("click", async () => {
    try {
      await signOut();
      message(poll.adminStatus, "Signed out.");
    } catch (error) {
      console.error("Sign-out failed:", error);
      message(poll.adminStatus, "Sign-out failed. Please try again.");
    }
  });
  poll.editor.addEventListener("submit", async event => {
    event.preventDefault();
    const changes = Object.fromEntries(fields.map(field => [field, Number(poll.inputs[field].value)]));
    poll.save.disabled = true;
    message(poll.adminStatus, "Saving changes...");
    try {
      const saved = await saveCounts(id, poll.baseline, changes);
      if (!saved) {
        message(poll.adminStatus, "No changes to save.");
        poll.save.disabled = false;
        return;
      }
    } catch (error) {
      console.error("Saving poll totals failed:", error);
      message(poll.adminStatus, `Changes were not saved: ${error.message}`);
      poll.save.disabled = false;
      return;
    }
    try {
      poll.data = await loadPoll(id);
      updateResults(poll);
      fillAdmin(poll);
      message(poll.adminStatus, "Changes saved.");
    } catch (error) {
      console.error("Refreshing poll totals failed:", error);
      message(poll.adminStatus, "Changes were saved, but results could not be refreshed. Reload the page before editing again.");
      return;
    }
    poll.save.disabled = false;
  });
  updateAdmin(poll);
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
    // Do not replace an administrator's in-progress edits.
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
    fillAdmin(poll);
    updateAdmin(poll);
  }
  await watchAuth(user => {
    signedIn = Boolean(user);
    polls.forEach(updateAdmin);
  });
} catch (error) {
  console.error("Poll setup or loading failed:", error);
  polls.forEach(poll => {
    message(poll.status, `Poll results are unavailable: ${error.message}`);
    message(poll.adminStatus, "Administrative updates are unavailable. Check the Firebase setup and reload the page.");
  });
}
