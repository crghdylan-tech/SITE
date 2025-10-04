// Small utilities
(function () {
  const y = document.getElementById('year');
  if (y) y.textContent = new Date().getFullYear();
})();

// Sticky header shrink on scroll
(function () {
  const header = document.querySelector('header.container');
  if (!header) return;
  function onScroll() {
    if (window.scrollY > 10) header.classList.add('scrolled');
    else header.classList.remove('scrolled');
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();
})();

// Local video controls (for tilted mockup)
(function () {
  const video = document.getElementById('ns-video');
  if (!video) return;
  const overlay = document.querySelector('.vid-overlay');
  // Ensure video loops forever – attribute already set, but enforce in code too
  video.loop = true;
  // Autoplay policies require muted start
  video.muted = true;
  video.play().catch(() => {/* ignored */});

  function enableLowVolume() {
    try {
      video.muted = false;
      video.volume = 0.02; // ~2% volume
      overlay && overlay.classList.add('hidden');
    } catch {}
  }

  (overlay || video).addEventListener('click', enableLowVolume);
})();

// YouTube mockup embed
(function () {
  const wrap = document.getElementById('yt-mockup');
  if (!wrap) return;

  const vid = wrap.getAttribute('data-video');
  let player;
  let usedFallback = false;

  // Load IFrame API
  const tag = document.createElement('script');
  tag.src = 'https://www.youtube.com/iframe_api';
  const firstScriptTag = document.getElementsByTagName('script')[0];
  firstScriptTag.parentNode.insertBefore(tag, firstScriptTag);

  function mountFallback() {
    if (usedFallback) return;
    usedFallback = true;
    // Plain embed (no API) – works better under file:// and restricted origins
    const src = `https://www.youtube-nocookie.com/embed/${vid}?autoplay=1&mute=1&controls=0&loop=1&playlist=${vid}&modestbranding=1&rel=0`;
    wrap.innerHTML = `<iframe src="${src}" title="YouTube video" frameborder="0" allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen></iframe><div class="yt-overlay">Ouvrir avec son</div>`;
  }

  window.onYouTubeIframeAPIReady = function () {
    player = new YT.Player('yt-mockup', {
      width: '100%',
      height: '100%',
      videoId: vid,
      playerVars: {
        autoplay: 1,
        controls: 0,
        disablekb: 1,
        loop: 1,
        mute: 1,
        playlist: vid,
        modestbranding: 1,
        rel: 0
      },
      events: {
        onReady: (e) => {
          e.target.mute();
          e.target.setLoop(true);
          e.target.playVideo();
        },
        onError: () => {
          // Typical when running from file:// or when embedding is restricted
          mountFallback();
        }
      }
    });
  };

  // Click to unmute at low volume
  const overlay = wrap.querySelector('.yt-overlay');
  wrap.addEventListener('click', () => {
    if (usedFallback || !player) {
      // Open the YouTube page with sound as we cannot control volume without API reliably
      window.open(`https://www.youtube.com/watch?v=${vid}`, '_blank');
      return;
    }
    try {
      player.unMute();
      player.setVolume(2);
      overlay && overlay.classList.add('hidden');
    } catch {}
  });
})();

// Global confirmation modal for external links and downloads
(function () {
  // Disable confirmations entirely
  const ENABLE_CONFIRM = false;
  if (!ENABLE_CONFIRM) return;
  // Utility: determine if link is external
  function isExternal(url) {
    try {
      const u = new URL(url, window.location.href);
      return u.origin !== window.location.origin;
    } catch {
      return false;
    }
  }

  // Utility: determine if link is a download of risky/installer types
  function isDownload(url) {
    return /\.(exe|msi|zip|rar|7z)([?#].*)?$/i.test(url);
  }

  // Create modal lazily once
  let modal, titleEl, textEl, continueBtn, cancelBtn;
  function ensureModal() {
    if (modal) return;
    modal = document.createElement('div');
    modal.className = 'confirm-modal hidden';
    modal.innerHTML = `
      <div class="cm-backdrop" data-close></div>
      <div class="cm-dialog" role="dialog" aria-modal="true" aria-labelledby="cm-title" aria-describedby="cm-text">
        <h3 id="cm-title" class="cm-title">Confirmer l'ouverture</h3>
        <p id="cm-text" class="cm-text">Vous êtes sur le point d'ouvrir un lien externe.</p>
        <div class="cm-actions">
          <button type="button" class="btn-cancel" data-cancel>Annuler</button>
          <button type="button" class="btn-continue" data-continue>Continuer</button>
        </div>
      </div>`;
    document.body.appendChild(modal);
    titleEl = modal.querySelector('#cm-title');
    textEl = modal.querySelector('#cm-text');
    continueBtn = modal.querySelector('[data-continue]');
    cancelBtn = modal.querySelector('[data-cancel]');
  }

  let pendingNav = null; // { href, target }

  function showModal(kind, href) {
    ensureModal();
    if (kind === 'download') {
      titleEl.textContent = 'Confirmer le téléchargement';
      textEl.textContent = 'Vous êtes sur le point de télécharger un fichier. Êtes-vous sûr de vouloir continuer ?';
    } else {
      titleEl.textContent = 'Confirmer l\'ouverture';
      textEl.textContent = 'Vous êtes sur le point d\'ouvrir un lien externe. Êtes-vous sûr de vouloir continuer ?';
    }
    modal.classList.remove('hidden');

    const onKey = (e) => { if (e.key === 'Escape') hideModal(); };
    document.addEventListener('keydown', onKey, { once: true });

    function hideModal() {
      modal.classList.add('hidden');
      modal.removeEventListener('click', onClickInside);
    }

    function onClickInside(e) {
      if (e.target && (e.target.hasAttribute('data-cancel') || e.target.hasAttribute('data-close'))) {
        pendingNav = null;
        hideModal();
      } else if (e.target && e.target.hasAttribute('data-continue')) {
        const nav = pendingNav; hideModal();
        if (nav) {
          if (nav.target && nav.target !== '_self') {
            window.open(nav.href, nav.target);
          } else {
            window.location.href = nav.href;
          }
          pendingNav = null;
        }
      }
    }
    modal.addEventListener('click', onClickInside);
  }

  // Intercept clicks on anchors
  document.addEventListener('click', (e) => {
    const a = e.target.closest && e.target.closest('a[href]');
    if (!a) return;
    const href = a.getAttribute('href');
    if (!href || href.startsWith('#') || href.startsWith('mailto:') || href.startsWith('tel:')) return;

    const absolute = new URL(href, window.location.href).toString();
    const ext = isExternal(absolute);
    const dl = isDownload(absolute);

    // Only prompt for external links or downloads
    if (ext || dl) {
      e.preventDefault();
      pendingNav = { href: absolute, target: a.getAttribute('target') || '_self' };
      showModal(dl ? 'download' : 'external', absolute);
    }
  }, true);
})();
