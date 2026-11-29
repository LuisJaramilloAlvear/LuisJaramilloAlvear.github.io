/********************************************************
 * MAIN.JS – ANTOL DEV
 * - Carga el contenido desde data/site.json (editable en /admin)
 * - Utilidades compartidas (modal + carrusel) en window.ANTOL
 * - Menú móvil, animaciones, proyectos y formulario de contacto
 ********************************************************/

(() => {
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const currentYear = new Date().getFullYear();

  // Ruta hacia la raíz del sitio. Las páginas de artículos (articulos/x/)
  // declaran <html data-base="../../"> para que los archivos se encuentren.
  const BASE = document.documentElement.dataset.base || "";

  /* ================= UTILIDADES ================= */

  const escapeHTML = str =>
    String(str ?? "").replace(/[&<>"']/g, c => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    })[c]);

  // Lee "about.title" dentro de un objeto
  const getPath = (obj, path) =>
    path.split(".").reduce((o, k) => (o == null ? undefined : o[k]), obj);

  // Carga un JSON sin caché (así los cambios del panel se ven al tiro)
  const loadJSON = url =>
    fetch(BASE + url, { cache: "no-cache" }).then(res => {
      if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
      return res.json();
    });

  // Convierte un link de YouTube (watch, youtu.be, shorts) a formato embebido
  const toEmbedUrl = url => {
    if (!url) return "";
    const m = url.match(/(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([\w-]{11})/);
    return m ? `https://www.youtube.com/embed/${m[1]}` : url;
  };

  // El panel guarda rutas como "/assets/img/x.webp". Se quitan la barra inicial
  // para que funcionen también si el sitio vive en una subcarpeta (GitHub Pages).
  const assetUrl = src => {
    const s = String(src ?? "").trim();
    if (!s || /^([a-z]+:|\/\/|#)/i.test(s)) return s; // https:, mailto:, #ancla…
    return BASE + s.replace(/^\/+/, "");
  };

  // "¿Cómo actualizas 50 RF?" -> "como-actualizas-50-rf"
  // (la misma regla usa scripts/build_articles.py para crear las páginas)
  const slugify = str =>
    String(str ?? "")
      .normalize("NFD").replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 80)
      .replace(/-+$/g, "");

  const articleUrl = post => `${BASE}articulos/${slugify(post.title)}/`;

  // "2026-02-05" -> "5 de febrero de 2026"
  const formatDate = value => {
    const iso = String(value ?? "").slice(0, 10);
    const d = new Date(`${iso}T12:00:00`);
    return isNaN(d)
      ? String(value ?? "")
      : d.toLocaleDateString("es-CL", { day: "numeric", month: "long", year: "numeric" });
  };

  const readingMinutes = text =>
    Math.max(1, Math.round(String(text ?? "").split(/\s+/).filter(Boolean).length / 200));

  const visiblePosts = posts =>
    (Array.isArray(posts) ? posts : [])
      .filter(p => p && p.title && !p.draft)
      .sort((a, b) => String(b.date).localeCompare(String(a.date)));

  // Une imágenes + video de un proyecto/post en una lista para el carrusel
  const toMedia = item => [
    ...(item.images || []).filter(Boolean).map(src => ({ type: "image", src: assetUrl(src) })),
    ...(item.video ? [{ type: "video", src: toEmbedUrl(item.video) }] : [])
  ];

  /* ================= ANIMACIONES AL HACER SCROLL ================= */
  const observer = !reduceMotion && "IntersectionObserver" in window
    ? new IntersectionObserver(entries => {
        entries.forEach(entry => {
          if (entry.isIntersecting) {
            entry.target.classList.add("show");
            observer.unobserve(entry.target);
          }
        });
      }, { threshold: 0.15 })
    : null;

  // Se llama de nuevo después de insertar contenido dinámico
  const observeReveals = (root = document) => {
    root.querySelectorAll(".fade-up:not(.show), .fade-left:not(.show), .fade-right:not(.show)")
      .forEach(el => (observer ? observer.observe(el) : el.classList.add("show")));
  };

  /* ================= MODAL ================= */
  let activeModal = null;
  let lastFocused = null;

  function openModal(modal) {
    if (!modal) return;
    lastFocused = document.activeElement;
    activeModal = modal;
    modal.classList.add("show");
    document.body.classList.add("modal-open");
    modal.querySelector(".modal-content")?.scrollTo(0, 0);
    modal.querySelector(".modal-close")?.focus();
  }

  function closeModal(modal = activeModal) {
    if (!modal) return;
    modal.classList.remove("show");
    document.body.classList.remove("modal-open");

    // Vaciar el carrusel elimina los iframes y detiene los videos
    const carousel = modal.querySelector(".carousel");
    if (carousel) {
      carousel.innerHTML = "";
      carousel.hidden = true;
    }

    activeModal = null;
    lastFocused?.focus?.();
  }

  document.querySelectorAll(".modal").forEach(modal => {
    modal.addEventListener("click", e => {
      if (e.target === modal || e.target.closest(".modal-close")) closeModal(modal);
    });
  });

  document.addEventListener("keydown", e => {
    if (!activeModal) return;
    if (e.key === "Escape") closeModal();
    if (e.key === "ArrowRight") activeModal.querySelector(".carousel-btn.next")?.click();
    if (e.key === "ArrowLeft") activeModal.querySelector(".carousel-btn.prev")?.click();
  });

  /* ================= CARRUSEL =================
     Carga solo la imagen visible y sus vecinas. */
  function buildCarousel(container, media, altBase = "") {
    if (!container) return;
    container.innerHTML = "";

    if (!Array.isArray(media) || media.length === 0) {
      container.hidden = true;
      return;
    }

    container.hidden = false;
    const total = media.length;
    let index = 0;

    const viewport = document.createElement("div");
    viewport.className = "carousel-viewport";
    const track = document.createElement("div");
    track.className = "carousel-track";
    viewport.appendChild(track);

    const slides = media.map((item, i) => {
      const slide = document.createElement("div");
      slide.className = "carousel-item";
      slide.dataset.type = item.type;
      slide.dataset.src = item.src;
      slide.dataset.alt = `${altBase} – ${i + 1} de ${total}`;
      track.appendChild(slide);
      return slide;
    });

    const loadSlide = i => {
      const slide = slides[i];
      if (!slide || slide.dataset.loaded) return;
      slide.dataset.loaded = "1";

      if (slide.dataset.type === "video") {
        const iframe = document.createElement("iframe");
        iframe.src = slide.dataset.src;
        iframe.title = altBase || "Video";
        iframe.allow = "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture";
        iframe.allowFullscreen = true;
        slide.appendChild(iframe);
      } else {
        const img = document.createElement("img");
        img.src = slide.dataset.src;
        img.alt = slide.dataset.alt;
        img.decoding = "async";
        slide.appendChild(img);
      }
    };

    container.appendChild(viewport);

    let counter = null;
    if (total > 1) {
      const makeBtn = (cls, label, text) => {
        const b = document.createElement("button");
        b.type = "button";
        b.className = `carousel-btn ${cls}`;
        b.setAttribute("aria-label", label);
        b.textContent = text;
        return b;
      };
      const prev = makeBtn("prev", "Anterior", "‹");
      const next = makeBtn("next", "Siguiente", "›");

      counter = document.createElement("div");
      counter.className = "carousel-counter";
      counter.setAttribute("aria-live", "polite");

      prev.addEventListener("click", () => go(index - 1));
      next.addEventListener("click", () => go(index + 1));
      container.append(prev, next, counter);

      // Deslizar con el dedo
      let startX = null;
      viewport.addEventListener("touchstart", e => { startX = e.touches[0].clientX; }, { passive: true });
      viewport.addEventListener("touchend", e => {
        if (startX === null) return;
        const dx = e.changedTouches[0].clientX - startX;
        if (Math.abs(dx) > 40) go(index + (dx < 0 ? 1 : -1));
        startX = null;
      });
    }

    function go(i) {
      index = (i + total) % total;
      track.style.transform = `translateX(-${index * 100}%)`;
      loadSlide(index);
      loadSlide((index + 1) % total);
      loadSlide((index - 1 + total) % total);
      if (counter) counter.textContent = `${index + 1} / ${total}`;
    }

    go(0);
  }

  /* ================= CONTENIDO DESDE site.json ================= */

  function applySite(site) {
    const startYear = parseInt(getPath(site, "about.experienceStartYear"), 10);
    const years = startYear ? currentYear - startYear : "";
    // {años} en cualquier texto se reemplaza por los años de experiencia
    const fill = txt => String(txt ?? "").replace(/\{años\}/g, years);

    document.querySelectorAll("[data-text]").forEach(el => {
      const val = getPath(site, el.dataset.text);
      if (val != null && val !== "") el.textContent = fill(val);
    });

    document.querySelectorAll("[data-src]").forEach(el => {
      const val = getPath(site, el.dataset.src);
      if (val) el.src = assetUrl(val);
    });

    document.querySelectorAll("[data-href]").forEach(el => {
      const val = getPath(site, el.dataset.href);
      if (val) el.href = assetUrl(val);
      else el.hidden = true;
    });

    // Texto con párrafos separados por una línea en blanco
    document.querySelectorAll("[data-paragraphs]").forEach(el => {
      const val = fill(getPath(site, el.dataset.paragraphs));
      el.innerHTML = val
        .split(/\n\s*\n/)
        .map(p => `<p>${escapeHTML(p.trim()).replace(/\n/g, "<br>")}</p>`)
        .join("");
    });

    // WhatsApp
    const wa = String(getPath(site, "social.whatsapp") || "").replace(/\D/g, "");
    document.querySelectorAll("[data-whatsapp]").forEach(el => {
      if (!wa) { el.hidden = true; return; }
      const msg = el.hasAttribute("data-whatsapp-message") ? getPath(site, "social.whatsappMessage") : "";
      el.href = `https://wa.me/${wa}${msg ? `?text=${encodeURIComponent(msg)}` : ""}`;
    });

    const photoAlt = document.querySelector('[data-src="about.photo"]');
    if (photoAlt && site.about?.name) photoAlt.alt = `Foto de ${site.about.name}`;

    // Timeline
    const timeline = document.getElementById("timeline");
    if (timeline && Array.isArray(site.timeline)) {
      timeline.innerHTML = site.timeline.map(item => `
        <div class="timeline-item fade-up">
          <span class="timeline-year">${escapeHTML(item.period)}</span>
          <h4>${escapeHTML(item.title)}</h4>
          <p>${escapeHTML(fill(item.text))}</p>
        </div>
      `).join("");
    }

    renderSkills(site, fill);
    renderHome(site, fill);
  }

  /* ================= PORTADA, SERVICIOS, PROCESO, FORMACIÓN ================= */
  function renderHome(site, fill) {
    // Etiquetas de la portada
    const badges = document.getElementById("hero-badges");
    if (badges) {
      badges.innerHTML = (site.hero?.badges || [])
        .filter(Boolean)
        .map(b => `<li>${escapeHTML(fill(b))}</li>`)
        .join("");
    }

    // Servicios
    const services = document.getElementById("services-grid");
    if (services && Array.isArray(site.services)) {
      services.innerHTML = site.services.map((sv, i) => {
        const rgb = SKILL_COLORS[sv.color] || SKILL_COLORS.blue;
        const icon = SKILL_ICONS[sv.icon] || SKILL_ICONS.sparkles;
        return `
          <article class="service-card fade-up" style="--accent:${rgb};--i:${i}">
            <span class="service-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${icon}</svg>
            </span>
            <h3>${escapeHTML(sv.title)}</h3>
            <p>${escapeHTML(fill(sv.description))}</p>
            ${(sv.tags || []).length ? `<ul class="service-tags">${sv.tags.map(t => `<li>${escapeHTML(t)}</li>`).join("")}</ul>` : ""}
          </article>`;
      }).join("");
    }

    // Opciones del formulario según los servicios
    const select = document.getElementById("f-servicio");
    if (select && Array.isArray(site.services) && select.options.length <= 1) {
      [...site.services.map(sv => sv.title), "Otro / aún no lo tengo claro"].forEach(t => {
        const opt = document.createElement("option");
        opt.value = opt.textContent = t;
        select.appendChild(opt);
      });
    }

    // Cómo trabajo
    const steps = document.getElementById("process-steps");
    if (steps && Array.isArray(site.process)) {
      steps.innerHTML = site.process.map((st, i) => `
        <li class="process-step">
          <span class="process-num">${String(i + 1).padStart(2, "0")}</span>
          <h4>${escapeHTML(st.title)}</h4>
          <p>${escapeHTML(fill(st.text))}</p>
        </li>`).join("");
    }

    // Formación
    const certs = document.getElementById("certs-grid");
    const certList = (site.certifications || []).filter(c => c && c.title);
    if (certs) {
      certs.innerHTML = certList.map(c => {
        const inner = `
          <span class="cert-badge" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="9" r="6"/><path d="m8.5 13.5-1.5 8 5-3 5 3-1.5-8"/></svg>
          </span>
          <div>
            <h3>${escapeHTML(c.title)}</h3>
            <p class="cert-meta">${escapeHTML([c.issuer, c.year].filter(Boolean).join(" · "))}</p>
            ${c.detail ? `<p>${escapeHTML(c.detail)}</p>` : ""}
          </div>
          ${c.url ? '<span class="cert-link">Verificar ↗</span>' : ""}`;
        return c.url
          ? `<a class="cert-card fade-up" href="${escapeHTML(assetUrl(c.url))}" target="_blank" rel="noopener">${inner}</a>`
          : `<div class="cert-card fade-up">${inner}</div>`;
      }).join("");
    }

    // Recomendaciones
    const testi = document.getElementById("testimonials-grid");
    const testiList = (site.testimonials || []).filter(t => t && t.quote);
    if (testi) {
      testi.innerHTML = testiList.map(t => `
        <figure class="testimonial fade-up">
          <blockquote>“${escapeHTML(t.quote)}”</blockquote>
          <figcaption><strong>${escapeHTML(t.name)}</strong>${t.role ? `<span>${escapeHTML(t.role)}</span>` : ""}</figcaption>
        </figure>`).join("");
    }

    // Si no hay formación ni recomendaciones, se oculta la sección completa
    const credSection = document.getElementById("formacion");
    if (credSection) credSection.hidden = !certList.length && !testiList.length;
  }

  /* ================= ÚLTIMOS ARTÍCULOS ================= */
  function renderLatestPosts(posts) {
    const box = document.getElementById("latest-posts");
    if (!box) return;
    const list = visiblePosts(posts).slice(0, 3);
    if (!list.length) {
      document.getElementById("articulos").hidden = true;
      return;
    }
    box.innerHTML = list.map((p, i) => {
      const cover = (p.images || []).find(Boolean);
      return `
        <a class="latest-card fade-up" href="${articleUrl(p)}" style="--i:${i}">
          <div class="latest-cover${cover ? "" : " no-img"}">
            ${cover ? `<img src="${escapeHTML(assetUrl(cover))}" alt="" loading="lazy" decoding="async">` : `<span aria-hidden="true">ANTOL<b>DEV</b></span>`}
          </div>
          <div class="latest-body">
            <span class="latest-meta">${escapeHTML(formatDate(p.date))} · ${readingMinutes(p.content)} min de lectura</span>
            <h3>${escapeHTML(p.title)}</h3>
            <p>${escapeHTML(p.excerpt)}</p>
            <span class="latest-more">Leer artículo →</span>
          </div>
        </a>`;
    }).join("");
  }

  /* ================= HABILIDADES ================= */

  // Íconos (trazos SVG estilo línea) disponibles para las categorías
  const SKILL_ICONS = {
    warehouse: '<path d="M3 21V9l9-5 9 5v12"/><path d="M7 21v-8h10v8"/><path d="M7 17h10"/>',
    plug: '<path d="M9 7V3M15 7V3"/><path d="M6 7h12v4a6 6 0 0 1-12 0z"/><path d="M12 17v4"/>',
    smartphone: '<rect x="7" y="2" width="10" height="20" rx="2"/><path d="M11 18h2"/>',
    chart: '<path d="M3 3v18h18"/><path d="m7 15 4-4 3 3 5-6"/>',
    code: '<path d="m8 8-4 4 4 4M16 8l4 4-4 4M14 5l-4 14"/>',
    sparkles: '<path d="M12 3l1.8 4.7 4.7 1.8-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8z"/><path d="M19 15l.8 2.2 2.2.8-2.2.8L19 21l-.8-2.2-2.2-.8 2.2-.8z"/>',
    database: '<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5"/><path d="M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/>',
    shield: '<path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z"/><path d="m9 12 2 2 4-4"/>'
  };

  // Colores de acento disponibles (R G B)
  const SKILL_COLORS = {
    blue: "59 130 246", cyan: "6 182 212", violet: "139 92 246",
    emerald: "16 185 129", amber: "245 158 11", pink: "236 72 153"
  };

  function renderSkills(site, fill) {
    // Cifras destacadas
    const statsEl = document.getElementById("skill-stats");
    if (statsEl && Array.isArray(site.skillStats)) {
      statsEl.innerHTML = site.skillStats.map(st => {
        const value = fill(st.value);
        const m = value.match(/^(\D*)(\d+)(.*)$/);
        const num = m ? `<span class="stat-num" data-count="${m[2]}">${escapeHTML(m[2])}</span>` : escapeHTML(value);
        return `
          <div class="stat">
            <div class="stat-value">${m ? escapeHTML(m[1]) + num + escapeHTML(m[3]) : num}</div>
            <div class="stat-label">${escapeHTML(fill(st.label))}</div>
          </div>`;
      }).join("");
      animateCounters(statsEl);
    }

    // Categorías
    const bento = document.getElementById("skills-bento");
    if (bento && Array.isArray(site.skillGroups)) {
      bento.innerHTML = site.skillGroups.map((g, gi) => {
        const rgb = SKILL_COLORS[g.color] || SKILL_COLORS.blue;
        const icon = SKILL_ICONS[g.icon] || SKILL_ICONS.sparkles;
        const skills = (g.skills || []).filter(s => s && s.name);
        // Especialidades primero
        skills.sort((a, b) => Number(Boolean(b.core)) - Number(Boolean(a.core)));
        return `
          <article class="skill-group fade-up${g.wide ? " wide" : ""}" style="--accent:${rgb};--i:${gi}">
            <svg class="skill-group-watermark" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1" stroke-linecap="round" stroke-linejoin="round">${icon}</svg>
            <header class="skill-group-head">
              <span class="skill-group-icon" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${icon}</svg>
              </span>
              <div>
                <h3>${escapeHTML(g.name)}</h3>
                ${g.description ? `<p>${escapeHTML(fill(g.description))}</p>` : ""}
              </div>
              <span class="skill-group-count" aria-label="${skills.length} habilidades">${String(skills.length).padStart(2, "0")}</span>
            </header>
            <ul class="chips">
              ${skills.map((s, i) => `
                <li class="chip${s.core ? " core" : ""}" style="--d:${i}">
                  ${s.core ? '<span class="chip-star" aria-label="Especialidad">★</span>' : ""}${escapeHTML(s.name)}
                </li>`).join("")}
            </ul>
          </article>`;
      }).join("");

      // Luz que sigue al mouse en cada tarjeta
      if (!reduceMotion && window.matchMedia("(hover: hover)").matches) {
        bento.querySelectorAll(".skill-group").forEach(card => {
          card.addEventListener("pointermove", e => {
            const r = card.getBoundingClientRect();
            card.style.setProperty("--mx", `${e.clientX - r.left}px`);
            card.style.setProperty("--my", `${e.clientY - r.top}px`);
          });
        });
      }
    }
  }

  // Cuenta de 0 al valor cuando la franja de cifras entra en pantalla
  function animateCounters(root) {
    const nums = root.querySelectorAll("[data-count]");
    if (reduceMotion || !("IntersectionObserver" in window)) return;

    nums.forEach(el => { el.textContent = "0"; });
    const io = new IntersectionObserver(entries => {
      if (!entries.some(e => e.isIntersecting)) return;
      io.disconnect();
      const start = performance.now();
      const dur = 1400;
      (function tick(now) {
        const t = Math.min(1, (now - start) / dur);
        const ease = 1 - Math.pow(1 - t, 3);
        nums.forEach(el => { el.textContent = Math.round(Number(el.dataset.count) * ease); });
        if (t < 1) requestAnimationFrame(tick);
      })(start);
    }, { threshold: 0.4 });
    io.observe(root);
  }

  /* ================= PROYECTOS ================= */
  function renderProjects(projects) {
    const grid = document.getElementById("projects-grid");
    const featuredBox = document.getElementById("project-featured");
    const modal = document.getElementById("project-modal");
    if (!grid || !modal) return;

    const titleEl = document.getElementById("project-title");
    const descEl = document.getElementById("project-description");
    const psrEl = document.getElementById("project-psr");
    const techsEl = document.getElementById("project-techs");
    const linkEl = document.getElementById("project-link");
    const carouselEl = modal.querySelector(".carousel");

    const shorten = (text, max = 120) =>
      text.length > max ? text.slice(0, text.lastIndexOf(" ", max)) + "…" : text;

    // Bloque Problema / Solución / Resultado (si el proyecto lo tiene)
    const psrHTML = p => {
      const rows = [["Problema", p.problem], ["Solución", p.solution], ["Resultado", p.result]]
        .filter(([, v]) => v);
      return rows.map(([k, v]) => `
        <div class="psr-item psr-${k.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "")}">
          <span class="psr-label">${k}</span>
          <p>${escapeHTML(v)}</p>
        </div>`).join("");
    };

    const openProject = project => {
      titleEl.textContent = project.title;
      descEl.textContent = project.description || "";
      const psr = psrHTML(project);
      psrEl.innerHTML = psr;
      psrEl.hidden = !psr;
      techsEl.innerHTML = (project.technologies || [])
        .map(t => `<span class="tech-tag">${escapeHTML(t)}</span>`)
        .join("");

      linkEl.hidden = !project.demoUrl;
      if (project.demoUrl) linkEl.href = project.demoUrl;

      buildCarousel(carouselEl, toMedia(project), project.title);
      openModal(modal);
    };

    // ----- Proyecto destacado -----
    const featured = projects.find(p => p.featured);
    if (featuredBox) {
      featuredBox.innerHTML = "";
      if (featured) {
        const el = document.createElement("article");
        el.className = "project-featured fade-up";
        el.innerHTML = `
          <div class="pf-media">
            ${featured.image ? `<img src="${escapeHTML(assetUrl(featured.image))}" alt="" loading="lazy" decoding="async">` : ""}
          </div>
          <div class="pf-body">
            <span class="pf-badge">★ Proyecto destacado</span>
            <h3>${escapeHTML(featured.title)}</h3>
            <div class="psr">${psrHTML(featured) || `<p>${escapeHTML(featured.description || "")}</p>`}</div>
            <div class="tech-list">${(featured.technologies || []).slice(0, 6)
              .map(t => `<span class="tech-tag">${escapeHTML(t)}</span>`).join("")}</div>
            <button type="button" class="btn-primary pf-open" aria-haspopup="dialog">Ver el proyecto completo</button>
          </div>`;
        el.querySelector(".pf-open").addEventListener("click", () => openProject(featured));
        el.querySelector(".pf-media").addEventListener("click", () => openProject(featured));
        featuredBox.appendChild(el);
      }
    }

    // ----- Resto de proyectos -----
    grid.innerHTML = "";
    projects.filter(p => p !== featured).forEach(project => {
      const card = document.createElement("button");
      card.type = "button";
      card.className = "project-card fade-up";
      card.setAttribute("aria-haspopup", "dialog");

      card.innerHTML = `
        ${project.image ? `<img src="${escapeHTML(assetUrl(project.image))}" alt="" loading="lazy" decoding="async" width="560" height="200">` : ""}
        <span class="project-content">
          <span class="project-card-title">${escapeHTML(project.title)}</span>
          <span class="project-card-desc">${escapeHTML(shorten(project.description || ""))}</span>
          <span class="project-more">Ver detalles →</span>
        </span>
      `;

      card.addEventListener("click", () => openProject(project));
      grid.appendChild(card);
    });
  }

  /* ================= FORMULARIO DE CONTACTO =================
     Si hay clave de Web3Forms en site.json -> envía a tu correo vía Web3Forms.
     Si no -> usa enviar.php (para cuando tengas servidor con PHP). */
  function setupContactForm(site) {
    const form = document.getElementById("contactForm");
    if (!form) return;

    const successBox = document.querySelector(".contact-success");
    const resetBtn = document.getElementById("resetForm");
    const statusEl = form.querySelector(".form-status");
    const submitBtn = form.querySelector("button[type=submit]");
    const submitText = submitBtn.textContent.trim();
    const web3Key = String(site?.contact?.web3formsKey || "").trim();
    const subject = site?.contact?.emailSubject || "Nuevo mensaje desde el sitio";

    const showError = msg => {
      statusEl.textContent = msg;
      statusEl.hidden = false;
    };

    // Se envía como FormData (sin cabeceras extra) para evitar la consulta
    // previa CORS (preflight), que Web3Forms puede rechazar.
    const sendWeb3Forms = async () => {
      const payload = new FormData();
      payload.append("access_key", web3Key);
      const servicio = form.servicio?.value || "";
      payload.append("subject", servicio ? `${subject} – ${servicio}` : subject);
      payload.append("from_name", "Sitio ANTOL DEV");
      payload.append("name", form.nombre.value.trim());
      payload.append("email", form.email.value.trim());
      payload.append("replyto", form.email.value.trim());
      if (servicio) payload.append("servicio", servicio);
      payload.append("message", form.mensaje.value.trim());

      const res = await fetch("https://api.web3forms.com/submit", {
        method: "POST",
        body: payload
      });
      const data = await res.json().catch(() => null);
      return { ok: res.ok && data?.success, error: data?.message };
    };

    const sendPHP = async () => {
      const res = await fetch("enviar.php", { method: "POST", body: new FormData(form) });
      const data = await res.json().catch(() => null);
      return { ok: res.ok && data?.ok, error: data?.error };
    };

    form.addEventListener("submit", async e => {
      e.preventDefault();
      statusEl.hidden = true;

      const nombre = form.nombre.value.trim();
      const email = form.email.value.trim();
      const mensaje = form.mensaje.value.trim();

      if (!nombre || !email || !mensaje) {
        showError("Por favor completa todos los campos.");
        return;
      }
      if (!form.email.checkValidity()) {
        showError("El correo electrónico no parece válido.");
        form.email.focus();
        return;
      }

      // Casilla trampa marcada = bot: fingimos éxito sin enviar nada
      if (form.botcheck?.checked) {
        console.warn("Formulario: casilla anti-spam marcada, no se envió.");
        form.hidden = true;
        successBox.hidden = false;
        return;
      }

      submitBtn.disabled = true;
      submitBtn.textContent = "Enviando…";

      try {
        const result = web3Key ? await sendWeb3Forms() : await sendPHP();

        if (result.ok) {
          console.info(`Formulario enviado correctamente vía ${web3Key ? "Web3Forms" : "enviar.php"}.`);
          form.hidden = true;
          successBox.hidden = false;
          if (!reduceMotion) launchConfetti();
        } else {
          console.error("Error del servicio de correo:", result.error);
          showError("No se pudo enviar el mensaje. Intenta nuevamente o escríbeme por WhatsApp.");
        }
      } catch (err) {
        console.error("Error de conexión:", err);
        showError("Error de conexión. Revisa tu internet e intenta nuevamente.");
      } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = submitText;
      }
    });

    resetBtn?.addEventListener("click", () => {
      successBox.hidden = true;
      form.reset();
      form.hidden = false;
      form.nombre.focus();
    });
  }

  /* ================= CONFETTI ================= */
  function launchConfetti() {
    const canvas = document.getElementById("confetti");
    if (!canvas) return;

    const ctx = canvas.getContext("2d");
    canvas.width = canvas.offsetWidth;
    canvas.height = canvas.offsetHeight;

    const colors = ["#3b82f6", "#60a5fa", "#93c5fd", "#ffffff"];
    let particles = Array.from({ length: 120 }, () => ({
      x: canvas.width / 2,
      y: canvas.height / 2,
      vx: (Math.random() - 0.5) * 8,
      vy: (Math.random() - 0.8) * 8,
      size: Math.random() * 4 + 2,
      color: colors[Math.floor(Math.random() * colors.length)],
      life: 70
    }));

    (function animate() {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      particles.forEach(p => {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.12;
        p.life--;
        ctx.fillStyle = p.color;
        ctx.fillRect(p.x, p.y, p.size, p.size);
      });
      particles = particles.filter(p => p.life > 0);
      if (particles.length) requestAnimationFrame(animate);
      else ctx.clearRect(0, 0, canvas.width, canvas.height);
    })();
  }

  /* ================= MENU MOVIL ================= */
  const navToggle = document.querySelector(".nav-toggle");
  const nav = document.getElementById("main-nav");

  const setMenu = open => {
    if (!navToggle || !nav) return;
    nav.classList.toggle("open", open);
    navToggle.classList.toggle("open", open);
    navToggle.setAttribute("aria-expanded", String(open));
    navToggle.setAttribute("aria-label", open ? "Cerrar menú" : "Abrir menú");
  };

  navToggle?.addEventListener("click", () => setMenu(!nav.classList.contains("open")));
  nav?.querySelectorAll("a").forEach(link => link.addEventListener("click", () => setMenu(false)));
  document.addEventListener("keydown", e => { if (e.key === "Escape") setMenu(false); });
  document.addEventListener("click", e => {
    if (nav?.classList.contains("open") && !e.target.closest(".header")) setMenu(false);
  });

  /* ================= AÑO FOOTER ================= */
  const yearEl = document.getElementById("year");
  if (yearEl) yearEl.textContent = currentYear;

  /* ================= ARRANQUE ================= */
  observeReveals();

  // site.json se comparte con blog.js mediante esta promesa
  const siteReady = loadJSON("data/site.json")
    .then(site => {
      applySite(site);
      observeReveals();
      return site;
    })
    .catch(err => {
      console.error("No se pudo cargar data/site.json:", err);
      return {};
    });

  siteReady.then(setupContactForm);

  if (document.getElementById("projects-grid")) {
    loadJSON("data/projects.json")
      .then(projects => {
        renderProjects(Array.isArray(projects) ? projects : []);
        observeReveals();
      })
      .catch(err => {
        console.error(err);
        document.getElementById("projects-grid").innerHTML =
          `<p class="blog-empty">No se pudieron cargar los proyectos.</p>`;
      });
  }

  if (document.getElementById("latest-posts")) {
    loadJSON("data/posts.json")
      .then(posts => {
        renderLatestPosts(posts);
        observeReveals();
      })
      .catch(err => console.error(err));
  }

  window.ANTOL = {
    openModal, closeModal, buildCarousel, escapeHTML,
    loadJSON, toMedia, assetUrl, observeReveals, siteReady,
    slugify, articleUrl, formatDate, readingMinutes, visiblePosts, BASE
  };
})();
