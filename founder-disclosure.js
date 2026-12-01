document.querySelectorAll(".founder-disclosure .founder-content").forEach((article) => {
  article.addEventListener("click", (event) => {
    if (event.target instanceof Element && event.target.closest("a, button")) {
      return;
    }

    const disclosure = article.closest("details");
    if (disclosure) {
      disclosure.open = false;
    }
  });
});
