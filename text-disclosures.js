document.addEventListener("click", (event) => {
  if (!(event.target instanceof Element)) return;
  const disclosure = event.target.closest(".founder-disclosure, .goals-full, #article-sources-list details");
  if (!disclosure || !disclosure.open) return;
  if (event.target.closest("a, button, summary, input, select, textarea, [contenteditable='true']")) return;
  if (window.getSelection()?.toString()) return;
  disclosure.open = false;
});
