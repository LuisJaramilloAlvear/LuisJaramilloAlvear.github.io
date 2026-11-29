/********************************************************
 * BLOG.JS – listado de posts + modal + carrusel
 * Los posts se editan desde el panel (/admin) y viven en data/posts.json.
 * Usa las utilidades de main.js (window.ANTOL): cargar DESPUÉS de main.js.
 ********************************************************/

(() => {
  const A = window.ANTOL;
  const container = document.getElementById("blog-list");
  const modal = document.getElementById("blog-modal");

  if (!A || !container || !modal) return;

  const modalTitle = document.getElementById("modal-title");
  const modalDate = document.getElementById("modal-date");
  const modalContent = document.getElementById("modal-content");
  const carouselEl = modal.querySelector(".carousel");

  // "2026-02-05" -> "5 de febrero de 2026"
  const formatDate = value => {
    const iso = String(value ?? "").slice(0, 10);
    const d = new Date(`${iso}T12:00:00`);
    return isNaN(d)
      ? String(value ?? "")
      : d.toLocaleDateString("es-CL", { day: "numeric", month: "long", year: "numeric" });
  };

  // Markdown -> HTML seguro (si las librerías no cargan, párrafos simples)
  const renderContent = text => {
    const src = String(text ?? "");
    if (window.marked && window.DOMPurify) {
      return DOMPurify.sanitize(marked.parse(src));
    }
    return src
      .split(/\n\s*\n/)
      .map(p => `<p>${A.escapeHTML(p.trim())}</p>`)
      .join("");
  };

  const openPost = post => {
    modalTitle.textContent = post.title;
    modalDate.textContent = formatDate(post.date);
    modalContent.innerHTML = renderContent(post.content);
    A.buildCarousel(carouselEl, A.toMedia(post), post.title);
    A.openModal(modal);
  };

  A.loadJSON("data/posts.json")
    .then(posts => {
      posts = (Array.isArray(posts) ? posts : []).filter(p => !p.draft);

      if (!posts.length) {
        container.innerHTML = `<p class="blog-empty">Pronto habrá publicaciones nuevas.</p>`;
        return;
      }

      // Más recientes primero
      posts
        .sort((a, b) => String(b.date).localeCompare(String(a.date)))
        .forEach(post => {
          const card = document.createElement("button");
          card.type = "button";
          card.className = "blog-card fade-up";
          card.setAttribute("aria-haspopup", "dialog");

          card.innerHTML = `
            <strong class="blog-card-title">${A.escapeHTML(post.title)}</strong>
            <span class="blog-date">${A.escapeHTML(formatDate(post.date))}</span>
            <span class="blog-excerpt">${A.escapeHTML(post.excerpt)}</span>
          `;

          card.addEventListener("click", () => openPost(post));
          container.appendChild(card);
        });

      A.observeReveals(container);
    })
    .catch(err => {
      console.error("Error cargando el blog:", err);
      container.innerHTML = `<p class="blog-empty">No se pudieron cargar las publicaciones.</p>`;
    });
})();
