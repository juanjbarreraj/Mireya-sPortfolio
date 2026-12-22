/* Mireya Rojas Fenoy — portfolio interactions.
   This file has no dependencies and must keep working on its own:
   menu, videos, photo cycler, illustration viewer and the form.
   All the animation lives in motion.js (joined after this file by the
   build), which hooks in through window.MRF. */
(function () {
  'use strict';
  var root = document.documentElement;
  var $ = function (s, c) { return (c || document).querySelector(s); };
  var $$ = function (s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); };
  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var canHover = window.matchMedia('(hover: hover)').matches;

  // Shared with motion.js. `motion` stays empty unless motion.js fills it in.
  var MRF = window.MRF = {
    reduced: reduced, canHover: canHover, motion: {},
    lock: function () { root.classList.add('lock'); },
    unlock: function () { root.classList.remove('lock'); }
  };

  /* ---------- mobile menu (full-screen sheet) ---------- */
  var toggle = $('.nav-toggle'), menu = $('.hdr-right');
  if (toggle && menu) {
    var setMenu = function (open) {
      menu.classList.toggle('open', open);
      toggle.setAttribute('aria-expanded', String(open));
      if (open) MRF.lock(); else MRF.unlock();
    };
    toggle.addEventListener('click', function () { setMenu(!menu.classList.contains('open')); });
    $$('a', menu).forEach(function (a) { a.addEventListener('click', function () { if (menu.classList.contains('open')) setMenu(false); }); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && menu.classList.contains('open')) { setMenu(false); toggle.focus(); } });
    window.matchMedia('(min-width: 1081px)').addEventListener('change', function (e) { if (e.matches && menu.classList.contains('open')) setMenu(false); });
  }

  /* ---------- the waving avatar is only needed on hover: fetch it once the page is idle ---------- */
  var loadWaves = function () {
    $$('img.g2[data-src]').forEach(function (img) {
      img.addEventListener('load', function () { img.parentNode.closest('.brand, .ftr-avatar').classList.add('has-wave'); }, { once: true });
      img.src = img.dataset.src; img.removeAttribute('data-src');
    });
  };
  if (document.readyState === 'complete') setTimeout(loadWaves, 300);
  else window.addEventListener('load', function () { setTimeout(loadWaves, 300); });

  /* ---------- video players: sound + full screen, paused while off screen ---------- */
  var watchVideo = function (holder, onShow, onHide) {
    if (!('IntersectionObserver' in window)) return;
    new IntersectionObserver(function (en) { en[0].isIntersecting ? onShow() : onHide(); }, { threshold: 0.05 }).observe(holder);
  };
  $$('.player').forEach(function (p) {
    if (p.classList.contains('standin')) return;
    var v = $('video', p); if (!v) return;
    var snd = $('.snd', p), fs = $('.fs', p);
    if (snd) snd.addEventListener('click', function () {
      v.muted = !v.muted;
      if (!v.muted && v.paused) v.play().catch(function () {});
      snd.setAttribute('aria-pressed', String(!v.muted));
      snd.setAttribute('aria-label', v.muted ? snd.dataset.off : snd.dataset.on);
    });
    if (fs) fs.addEventListener('click', function () {
      if (v.requestFullscreen) v.requestFullscreen();
      else if (v.webkitEnterFullscreen) v.webkitEnterFullscreen();
    });
    if (reduced && v.autoplay) { v.pause(); v.controls = true; return; }
    if (v.autoplay) watchVideo(p, function () { if (!document.fullscreenElement) v.play().catch(function () {}); }, function () { if (!document.fullscreenElement) v.pause(); });
  });

  /* ---------- hero stand-in: short clips play one after another ---------- */
  var standin = $('.player.standin');
  if (standin) {
    var clips = (standin.dataset.clips || '').split('|').filter(Boolean);
    var vids = $$('video', standin), front = 0, clip = 0, visible = true;
    var net = navigator.connection || {}, saver = net.saveData || /2g/.test(net.effectiveType || '');   // data saver / very slow network: keep to the first clip
    if (reduced) { vids[0].removeAttribute('autoplay'); vids[0].pause(); }
    else if (clips.length > 1 && vids.length > 1 && !saver) {
      vids[0].loop = false;
      var cue = function () {                                   // get the next clip ready in the hidden <video>
        var back = vids[1 - front], next = clips[(clip + 1) % clips.length];
        if (back.getAttribute('src') !== next) { back.preload = 'auto'; back.src = next; back.load(); }
      };
      var advance = function () {
        var back = vids[1 - front], cur = vids[front];
        clip = (clip + 1) % clips.length;
        back.currentTime = 0;
        var swap = function () { back.classList.add('on'); cur.classList.remove('on'); front = 1 - front; setTimeout(cue, 1200); };
        var p = back.play(); if (p && p.then) p.then(swap).catch(function () { cur.currentTime = 0; cur.play().catch(function () {}); }); else swap();
      };
      vids.forEach(function (v) {
        v.addEventListener('ended', function () { if (v === vids[front]) advance(); });
        v.addEventListener('playing', function () { if (v === vids[front]) cue(); }, { once: true });
      });
      watchVideo(standin, function () { visible = true; vids[front].play().catch(function () {}); }, function () { visible = false; vids[0].pause(); vids[1].pause(); });
    }
  }

  /* ---------- motion design grid: preview plays on hover.
     Touch screens have no hover: there the card in the middle of the screen plays. ---------- */
  var cards = $$('.vcard').filter(function (c) { return $('video', c); });
  var playCard = function (card) {
    var v = $('video', card);
    if (!v.src) v.src = v.dataset.src;
    v.currentTime = 0;
    v.play().then(function () { card.classList.add('playing'); }).catch(function () {});
  };
  var stopCard = function (card) { $('video', card).pause(); card.classList.remove('playing'); };
  var conn = navigator.connection || {};
  if (reduced || !cards.length) { /* posters only */ }
  else if (canHover) cards.forEach(function (card) {
    card.addEventListener('pointerenter', function () { playCard(card); });
    card.addEventListener('pointerleave', function () { stopCard(card); });
  });
  else if ('IntersectionObserver' in window && !conn.saveData && !/2g/.test(conn.effectiveType || '')) {
    var centred = [], nowPlaying = null;
    var middle = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        var card = e.target.closest('.vcard'), k = centred.indexOf(card);
        if (e.isIntersecting && k < 0) centred.push(card);
        if (!e.isIntersecting && k > -1) centred.splice(k, 1);
      });
      var next = cards.filter(function (c) { return centred.indexOf(c) > -1; })[0] || null;
      if (next === nowPlaying) return;
      if (nowPlaying) stopCard(nowPlaying);
      nowPlaying = next;
      if (next) playCard(next);
    }, { rootMargin: '-44% 0px -44% 0px' });                       // a thin band across the middle of the screen
    cards.forEach(function (c) { middle.observe($('.vthumb', c)); });
    window.addEventListener('pagehide', function () { if (nowPlaying) stopCard(nowPlaying); });
  }

  /* ---------- about: a new photo fades in every few seconds ---------- */
  var photos = $('.about-photos');
  if (photos) {
    var imgs = $$('img', photos), i = 0, every = +photos.dataset.interval || 3000, timer = null;
    var load = function (img) { if (img && img.dataset.src && !img.getAttribute('src')) img.src = img.dataset.src; };
    var step = function () {
      var next = (i + 1) % imgs.length;
      load(imgs[next]); load(imgs[(next + 1) % imgs.length]);
      var go = function () { imgs[i].classList.remove('on'); imgs[next].classList.add('on'); i = next; };
      if (imgs[next].complete && imgs[next].naturalWidth) go(); else imgs[next].addEventListener('load', go, { once: true });
    };
    var start = function () { load(imgs[1]); if (!timer && imgs.length > 1 && !reduced) timer = setInterval(step, every); };
    var stop = function () { clearInterval(timer); timer = null; };
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (en) { en[0].isIntersecting ? start() : stop(); }, { threshold: 0.15 }).observe(photos);
    } else start();
  }

  /* ---------- illustration viewer ---------- */
  var viewer = $('.viewer');
  if (viewer) {
    var tiles = $$('.tile');
    var vImg = $('.v-main img', viewer), vTitle = $('.v-title', viewer), vDesc = $('.v-desc', viewer), vMore = $('.v-more', viewer);
    var cur = 0, lastFocus = null, isOpen = false;
    var show = function (n, dir) {
      cur = (n + tiles.length) % tiles.length;
      var t = tiles[cur], thumb = $('img', t), full = t.dataset.full, w = +t.dataset.w, h = +t.dataset.h;
      // Size the frame from the artwork's real proportions, then show the
      // thumbnail (already downloaded) while the full image arrives.
      if (w && h) { vImg.style.aspectRatio = w + ' / ' + h; vImg.style.width = 'min(100%, ' + w + 'px, calc(76vh * ' + (w / h).toFixed(4) + '))'; }
      else { vImg.style.aspectRatio = ''; vImg.style.width = ''; }
      vImg.alt = t.dataset.title;
      vImg.src = (w && h && thumb && thumb.complete && thumb.naturalWidth) ? (thumb.currentSrc || thumb.src) : full;
      if (vImg.getAttribute('src') !== full) {
        var big = new Image(); big.onload = function () { if (tiles[cur] === t && isOpen) vImg.src = full; }; big.src = full;
      }
      vTitle.textContent = t.dataset.title;
      vDesc.textContent = t.dataset.desc || '';
      vDesc.hidden = !t.dataset.desc;
      vMore.innerHTML = '';
      (t.dataset.more || '').split('|').filter(Boolean).forEach(function (src) {
        var im = document.createElement('img'); im.src = src; im.alt = t.dataset.title; im.loading = 'lazy'; vMore.appendChild(im);
      });
      viewer.scrollTop = 0;
      if (dir && MRF.motion.viewerStep) MRF.motion.viewerStep(viewer, dir);
    };
    var open = function (n) {
      lastFocus = document.activeElement; isOpen = true;
      show(n); viewer.hidden = false; MRF.lock();
      $('.v-close', viewer).focus({ preventScroll: true });
      if (MRF.motion.viewerOpen) MRF.motion.viewerOpen(viewer, tiles[cur]);
    };
    var close = function () {
      if (!isOpen) return; isOpen = false;
      var finish = function () { viewer.hidden = true; MRF.unlock(); if (lastFocus) lastFocus.focus({ preventScroll: true }); };
      if (MRF.motion.viewerClose) MRF.motion.viewerClose(viewer, tiles[cur], finish); else finish();
    };
    tiles.forEach(function (t, n) { t.addEventListener('click', function () { open(n); }); });
    $('.v-close', viewer).addEventListener('click', close);
    $('.v-arrow.prev', viewer).addEventListener('click', function () { show(cur - 1, -1); });
    $('.v-arrow.next', viewer).addEventListener('click', function () { show(cur + 1, 1); });
    viewer.addEventListener('click', function (e) { if (e.target === viewer) close(); });
    document.addEventListener('keydown', function (e) {
      if (!isOpen) return;
      if (e.key === 'Escape') close();
      if (e.key === 'ArrowLeft') show(cur - 1, -1);
      if (e.key === 'ArrowRight') show(cur + 1, 1);
    });
    // swipe left / right on touch screens
    var sx = 0, sy = 0;
    viewer.addEventListener('touchstart', function (e) { sx = e.touches[0].clientX; sy = e.touches[0].clientY; }, { passive: true });
    viewer.addEventListener('touchend', function (e) {
      var dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy;
      if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) show(cur + (dx < 0 ? 1 : -1), dx < 0 ? 1 : -1);
    }, { passive: true });
  }

  /* ---------- contact form: the button answers while the message is sent ---------- */
  var form = $('form.form');
  if (form) form.addEventListener('submit', function () { var b = $('button[type="submit"]', form); if (b) b.classList.add('is-sending'); });
  window.addEventListener('pageshow', function (e) { if (e.persisted) $$('.is-sending').forEach(function (b) { b.classList.remove('is-sending'); }); });
})();
