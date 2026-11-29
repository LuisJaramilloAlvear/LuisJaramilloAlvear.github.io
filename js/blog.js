/********************************************************
 * BLOG.JS – listado de artículos
 * Cada tarjeta lleva a la página propia del artículo (articulos/<slug>/),
 * generada por scripts/build_articles.py al publicar.
 * Usa las utilidades de main.js (window.ANTOL): cargar DESPUÉS de main.js.
 ********************************************************/

(() => {
  const A = window.ANTOL;
  const container = document.getElementById("blog-list");
  if (!A || !container) return;

  const card = (post, featured) => {
    const cover = (post.images || []).find(Boolean);
    return `
      <a class="blog-card fade-up${featured ? " featured" : ""}" href="${A.articleUrl(post)}">
        ${cover ? `<div class="blog-card-cover"><img src="${A.escapeHTML(A.assetUrl(cover))}" alt="" loading="lazy" decoding="async"></div>` : ""}
        <div class="blog-card-body">
          ${featured ? '<span class="blog-card-badge">Último artículo</span>' : ""}
          <span class="blog-date">${A.escapeHTML(A.formatDate(post.date))} · ${A.readingMinutes(post.content)} min de lectura</span>
          <strong class="blog-card-title">${A.escapeHTML(post.title)}</strong>
          <span class="blog-excerpt">${A.escapeHTML(post.excerpt)}</span>
          <span class="latest-more">Leer artículo →</span>
        </div>
      </a>`;
  };

  A.loadJSON("data/posts.json")
    .then(posts => {
      const list = A.visiblePosts(posts);
      if (!list.length) {
        container.innerHTML = `<p class="blog-empty">Pronto habrá publicaciones nuevas.</p>`;
        return;
      }
      container.innerHTML = list.map((p, i) => card(p, i === 0)).join("");
      A.observeReveals(container);
    })
    .catch(err => {
      console.error("Error cargando el blog:", err);
      container.innerHTML = `<p class="blog-empty">No se pudieron cargar las publicaciones.</p>`;
    });
})();
