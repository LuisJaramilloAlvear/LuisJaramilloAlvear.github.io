/********************************************************
 * MAIN.JS – ANTOL DEV
 * - Carga el contenido desde data/site.json (editable en /admin)
 * - Utilidades compartidas (modal + carrusel) en window.ANTOL
 * - Menú móvil, animaciones, proyectos y formulario de contacto
 ********************************************************/

(() => {
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const currentYear = new Date().getFullYear();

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
    fetch(url, { cache: "no-cache" }).then(res => {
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
    return /^(https?:)?\/\//.test(s) ? s : s.replace(/^\/+/, "");
  };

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

    // Habilidades
    const skills = document.getElementById("skills-grid");
    if (skills && Array.isArray(site.skills)) {
      skills.innerHTML = site.skills.map(s => {
        const level = Math.max(0, Math.min(100, Number(s.level) || 0));
        return `
          <div class="skill-card fade-up">
            <div class="skill-header">
              <span class="skill-icon" aria-hidden="true">${escapeHTML(s.icon)}</span>
              <span class="skill-title">${escapeHTML(s.name)}</span>
            </div>
            <div class="skill-bar" role="img" aria-label="Nivel ${level}%"><span style="width:${level}%"></span></div>
          </div>
        `;
      }).join("");
    }
  }

  /* ================= PROYECTOS ================= */
  function renderProjects(projects) {
    const grid = document.getElementById("projects-grid");
    const modal = document.getElementById("project-modal");
    if (!grid || !modal) return;

    const titleEl = document.getElementById("project-title");
    const descEl = document.getElementById("project-description");
    const techsEl = document.getElementById("project-techs");
    const linkEl = document.getElementById("project-link");
    const carouselEl = modal.querySelector(".carousel");

    const shorten = (text, max = 120) =>
      text.length > max ? text.slice(0, text.lastIndexOf(" ", max)) + "…" : text;

    const openProject = project => {
      titleEl.textContent = project.title;
      descEl.textContent = project.description || "";
      techsEl.innerHTML = (project.technologies || [])
        .map(t => `<span class="tech-tag">${escapeHTML(t)}</span>`)
        .join("");

      linkEl.hidden = !project.demoUrl;
      if (project.demoUrl) linkEl.href = project.demoUrl;

      buildCarousel(carouselEl, toMedia(project), project.title);
      openModal(modal);
    };

    grid.innerHTML = "";
    projects.forEach(project => {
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
      payload.append("subject", subject);
      payload.append("from_name", "Sitio ANTOL DEV");
      payload.append("name", form.nombre.value.trim());
      payload.append("email", form.email.value.trim());
      payload.append("replyto", form.email.value.trim());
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

  window.ANTOL = {
    openModal, closeModal, buildCarousel, escapeHTML,
    loadJSON, toMedia, assetUrl, observeReveals, siteReady
  };
})();
