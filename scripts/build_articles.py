#!/usr/bin/env python3
"""
Genera una página por artículo del blog: articulos/<slug>/index.html

- Cada página tiene su propia URL, título y vista previa (Open Graph) para
  compartir en LinkedIn/WhatsApp y para que Google la indexe.
- También regenera sitemap.xml con todas las páginas.
- GitHub Actions lo ejecuta en cada publicación (.github/workflows/pages.yml).

Uso local (opcional, para previsualizar):
    python3 scripts/build_articles.py

Si la librería "markdown" está instalada (pip install markdown), el contenido
se convierte a HTML aquí. Si no, la página lo convierte en el navegador.
"""

import html
import json
import re
import shutil
import unicodedata
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = ROOT / "articulos"

try:
    import markdown as md_lib
except ImportError:  # sin la librería, se renderiza en el navegador
    md_lib = None

try:
    from PIL import Image
except ImportError:  # sin Pillow se usa la imagen general del sitio
    Image = None


def make_og_image(cover: str, target: Path) -> bool:
    """Crea una imagen JPG 1200x630 (formato ideal para LinkedIn/WhatsApp)
    a partir de la portada del artículo. Devuelve True si se creó."""
    if not Image or not cover or re.match(r"^https?://", cover):
        return False
    src = ROOT / cover.lstrip("/")
    if not src.is_file():
        return False
    W, H = 1200, 630
    im = Image.open(src).convert("RGB")
    canvas = Image.new("RGB", (W, H), (2, 6, 23))
    im.thumbnail((W, H), Image.LANCZOS)
    canvas.paste(im, ((W - im.width) // 2, (H - im.height) // 2))
    canvas.save(target, "JPEG", quality=85, optimize=True)
    return True


def slugify(text: str) -> str:
    """Misma regla que slugify() en js/main.js."""
    s = unicodedata.normalize("NFD", str(text or ""))
    s = "".join(c for c in s if unicodedata.category(c) != "Mn").lower()
    s = re.sub(r"[^a-z0-9]+", "-", s).strip("-")
    return s[:80].rstrip("-")


def esc(value) -> str:
    return html.escape(str(value or ""), quote=True)


def asset(path: str, base: str) -> str:
    p = str(path or "").strip()
    if not p or re.match(r"^([a-z]+:|//|#)", p, re.I):
        return p
    return base + p.lstrip("/")


def absolute(path: str, site_url: str) -> str:
    p = str(path or "").strip()
    if re.match(r"^https?://", p):
        return p
    return site_url.rstrip("/") + "/" + p.lstrip("/")


def youtube_embed(url: str) -> str:
    m = re.search(r"(?:youtube\.com/(?:watch\?v=|embed/|shorts/)|youtu\.be/)([\w-]{11})", url or "")
    return f"https://www.youtube.com/embed/{m.group(1)}" if m else (url or "")


def format_date(iso: str) -> str:
    meses = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio",
             "agosto", "septiembre", "octubre", "noviembre", "diciembre"]
    try:
        d = date.fromisoformat(str(iso)[:10])
        return f"{d.day} de {meses[d.month - 1]} de {d.year}"
    except ValueError:
        return str(iso or "")


def reading_minutes(text: str) -> int:
    return max(1, round(len(str(text or "").split()) / 200))


def render_body(markdown_text: str) -> str:
    if md_lib:
        return md_lib.markdown(markdown_text or "", extensions=["tables", "fenced_code", "sane_lists"])
    # Sin librería: el navegador lo convierte (ver script al final de la página)
    return f'<div data-markdown hidden>{esc(markdown_text)}</div>'


def header(base: str) -> str:
    return f'''<a href="#contenido" class="skip-link">Saltar al contenido</a>

<header class="header">
  <div class="container">
    <a href="{base}index.html" class="logo" aria-label="ANTOL DEV – Inicio">ANTOL<span>DEV</span></a>
    <button class="nav-toggle" aria-label="Abrir menú" aria-expanded="false" aria-controls="main-nav">
      <span></span><span></span><span></span>
    </button>
    <nav id="main-nav" aria-label="Principal">
      <a href="{base}index.html#servicios">Servicios</a>
      <a href="{base}index.html#proyectos">Proyectos</a>
      <a href="{base}index.html#sobre">Sobre mí</a>
      <a href="{base}blog.html" aria-current="page">Blog</a>
      <a href="{base}index.html#contacto" class="nav-cta">Conversemos</a>
    </nav>
  </div>
</header>'''


def footer() -> str:
    return '''<footer class="footer">
  <p class="footer-copy">© <span id="year">2026</span> <span data-text="footer.text">ANTOL DEV – Luis Jaramillo</span></p>
</footer>'''


def build_page(post, prev_post, next_post, site_url, author):
    base = "../../"
    slug = slugify(post["title"])
    url = f"{site_url.rstrip('/')}/articulos/{slug}/"
    images = [i for i in (post.get("images") or []) if i]
    cover = images[0] if images else ""
    og_file = OUT_DIR / slug / "og.jpg"
    og_file.parent.mkdir(parents=True, exist_ok=True)
    if make_og_image(cover, og_file):
        og_image = f"{url}og.jpg"
    else:
        og_image = absolute("assets/img/og-image.jpg", site_url)
    minutes = reading_minutes(post.get("content"))

    gallery = ""
    if len(images) > 1:
        gallery = '<div class="article-gallery">' + "".join(
            f'<a href="{esc(asset(i, base))}" target="_blank" rel="noopener"><img src="{esc(asset(i, base))}" alt="" loading="lazy" decoding="async"></a>'
            for i in images[1:]) + "</div>"

    video = ""
    if post.get("video"):
        video = (f'<div class="article-video"><iframe src="{esc(youtube_embed(post["video"]))}" '
                 f'title="{esc(post["title"])}" loading="lazy" allowfullscreen '
                 f'allow="accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture"></iframe></div>')

    def nav_link(p, label, cls):
        if not p:
            return f'<span class="{cls}"></span>'
        return (f'<a class="{cls}" href="{base}articulos/{slugify(p["title"])}/">'
                f'<span>{label}</span><strong>{esc(p["title"])}</strong></a>')

    json_ld = json.dumps({
        "@context": "https://schema.org",
        "@type": "BlogPosting",
        "headline": post["title"],
        "description": post.get("excerpt", ""),
        "datePublished": str(post.get("date", ""))[:10],
        "image": og_image,
        "url": url,
        "author": {"@type": "Person", "name": author},
        "publisher": {"@type": "Organization", "name": "ANTOL DEV"},
        "inLanguage": "es",
    }, ensure_ascii=False)

    share_text = f'{post["title"]} {url}'
    needs_md = md_lib is None

    return f'''<!DOCTYPE html>
<!-- Página generada automáticamente por scripts/build_articles.py. No editar a mano:
     el contenido se edita desde el panel (/admin → Blog). -->
<html lang="es" data-base="{base}">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>{esc(post["title"])} – ANTOL DEV</title>
  <meta name="description" content="{esc(post.get("excerpt"))}">
  <meta name="author" content="{esc(author)}">
  <meta name="theme-color" content="#020617">
  <link rel="icon" href="{base}favicon.svg" type="image/svg+xml">
  <link rel="canonical" href="{esc(url)}">

  <meta property="og:type" content="article">
  <meta property="og:locale" content="es_CL">
  <meta property="og:site_name" content="ANTOL DEV">
  <meta property="og:url" content="{esc(url)}">
  <meta property="og:title" content="{esc(post["title"])}">
  <meta property="og:description" content="{esc(post.get("excerpt"))}">
  <meta property="og:image" content="{esc(og_image)}">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta property="article:published_time" content="{esc(str(post.get("date", ""))[:10])}">
  <meta name="twitter:card" content="summary_large_image">
  <script type="application/ld+json">{json_ld}</script>

  <script>document.documentElement.classList.add("js");</script>
  <link rel="stylesheet" href="{base}css/styles.css">
</head>
<body>

{header(base)}

<main id="contenido" class="article-page">
  <article class="article">
    <nav class="article-crumbs" aria-label="Ruta"><a href="{base}blog.html">Blog</a> <span aria-hidden="true">/</span> <span>{esc(post["title"])}</span></nav>

    <header class="article-head">
      <p class="article-meta">{esc(format_date(post.get("date")))} · {minutes} min de lectura</p>
      <h1>{esc(post["title"])}</h1>
      <p class="article-lead">{esc(post.get("excerpt"))}</p>
    </header>

    {f'<figure class="article-cover"><img src="{esc(asset(cover, base))}" alt="" decoding="async"></figure>' if cover else ""}

    <div class="article-content" id="article-content">
{render_body(post.get("content", ""))}
    </div>

    {video}
    {gallery}

    <div class="article-share">
      <span>Compartir:</span>
      <a href="https://www.linkedin.com/sharing/share-offsite/?url={esc(url)}" target="_blank" rel="noopener">LinkedIn</a>
      <a href="https://wa.me/?text={esc(share_text)}" target="_blank" rel="noopener">WhatsApp</a>
      <button type="button" class="copy-link" data-url="{esc(url)}">Copiar enlace</button>
    </div>

    <aside class="article-cta">
      <h2>¿Tienes un desafío parecido en tu operación?</h2>
      <p>Cuéntame qué está pasando y vemos juntos cómo resolverlo.</p>
      <a href="{base}index.html#contacto" class="btn-primary">Conversemos</a>
    </aside>

    <nav class="article-nav" aria-label="Más artículos">
      {nav_link(next_post, "← Más reciente", "article-nav-prev")}
      {nav_link(prev_post, "Anterior →", "article-nav-next")}
    </nav>
  </article>
</main>

{footer()}

{'<script src="https://cdn.jsdelivr.net/npm/marked@12.0.2/marked.min.js"></script>' if needs_md else ""}
{'<script src="https://cdn.jsdelivr.net/npm/dompurify@3.1.6/dist/purify.min.js"></script>' if needs_md else ""}
<script src="{base}js/main.js"></script>
<script>
  // Contenido Markdown (solo si no se convirtió al generar la página)
  document.querySelectorAll("[data-markdown]").forEach(function (el) {{
    if (window.marked && window.DOMPurify) {{
      el.outerHTML = DOMPurify.sanitize(marked.parse(el.textContent));
    }} else {{
      el.hidden = false;
      el.style.whiteSpace = "pre-wrap";
    }}
  }});
  // Copiar enlace
  document.querySelectorAll(".copy-link").forEach(function (btn) {{
    btn.addEventListener("click", function () {{
      navigator.clipboard.writeText(btn.dataset.url).then(function () {{
        btn.textContent = "¡Enlace copiado!";
        setTimeout(function () {{ btn.textContent = "Copiar enlace"; }}, 2000);
      }});
    }});
  }});
</script>
</body>
</html>
'''


def main():
    site = json.loads((ROOT / "data/site.json").read_text(encoding="utf-8"))
    posts = json.loads((ROOT / "data/posts.json").read_text(encoding="utf-8"))
    site_url = site.get("siteUrl") or "https://luisjaramilloalvear.github.io"
    author = (site.get("about") or {}).get("name") or "Luis Jaramillo"

    posts = [p for p in posts if p.get("title") and not p.get("draft")]
    posts.sort(key=lambda p: str(p.get("date", "")), reverse=True)

    # Se reconstruye la carpeta completa (borra artículos eliminados o renombrados)
    if OUT_DIR.exists():
        shutil.rmtree(OUT_DIR)
    OUT_DIR.mkdir()

    seen = set()
    for i, post in enumerate(posts):
        slug = slugify(post["title"])
        if slug in seen:
            print(f"AVISO: título repetido, se omite: {post['title']}")
            continue
        seen.add(slug)
        newer = posts[i - 1] if i > 0 else None
        older = posts[i + 1] if i + 1 < len(posts) else None
        page = build_page(post, older, newer, site_url, author)
        target = OUT_DIR / slug / "index.html"
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text(page, encoding="utf-8")

    # Sitemap con todas las páginas
    base = site_url.rstrip("/")
    urls = [(f"{base}/", "1.0", None), (f"{base}/blog.html", "0.8", None)]
    urls += [(f"{base}/articulos/{slugify(p['title'])}/", "0.7", str(p.get("date", ""))[:10]) for p in posts]
    entries = "\n".join(
        f"  <url><loc>{esc(u)}</loc>{f'<lastmod>{d}</lastmod>' if d else ''}<priority>{pr}</priority></url>"
        for u, pr, d in urls)
    (ROOT / "sitemap.xml").write_text(
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
        f"{entries}\n</urlset>\n", encoding="utf-8")

    print(f"{len(seen)} artículos generados en articulos/ "
          f"({'Markdown convertido aquí' if md_lib else 'Markdown se convertirá en el navegador'})")


if __name__ == "__main__":
    main()
