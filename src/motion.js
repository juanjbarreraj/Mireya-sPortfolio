/* Mireya Rojas Fenoy — motion layer (GSAP + ScrollTrigger + SplitText + DrawSVG + Lenis).
   Joined after site.js by the build. If the libraries are missing, or the
   visitor prefers reduced motion, this file does nothing and the page stays
   exactly as the HTML and CSS draw it. */
(function () {
  'use strict';
  var root = document.documentElement, MRF = window.MRF || { motion: {}, lock: function () {}, unlock: function () {} };
  var $ = function (s, c) { return (c || document).querySelector(s); };
  var $$ = function (s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); };
  var gsap = window.gsap, ST = window.ScrollTrigger, SplitText = window.SplitText, DrawSVG = window.DrawSVGPlugin, Lenis = window.Lenis;
  var uncover = function () { root.classList.remove('intro', 'arrive', 'lock'); };

  if (MRF.reduced || !gsap || !ST || !SplitText || !DrawSVG) { uncover(); return; }

  var PALETTE = ['#4FA6DF', '#FFC21F', '#FF6BD6', '#AEDD00', '#FF1744', '#AE7CFF', '#FFB000'];
  var fine = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  var CLEAR = 'transform,opacity,visibility';
  var rand = gsap.utils.random;
  var lenis = null, ctx = null;

  // intro  = first visit of the session (home): loader, then the page enters
  // arrive = the color bands are closed over the page and open (every other page load)
  // none   = nothing covers the page (back button): no entrance for what is already on screen
  var mode = root.classList.contains('intro') ? 'intro' : root.classList.contains('arrive') ? 'arrive' : 'none';
  // Arrived too late? The CSS timers are already opening the page by themselves: let them.
  if (mode === 'intro' && performance.now() > 5800) { mode = 'none'; uncover(); }
  if (mode === 'arrive' && performance.now() > 2100) { mode = 'none'; setTimeout(uncover, 1600); }

  // Did we get here through the curtain of the previous page? ('fwd' / 'back')
  var cameFrom = '';
  try { cameFrom = sessionStorage.getItem('mrf-nav') || ''; sessionStorage.removeItem('mrf-nav'); } catch (e) {}

  // Entrances never play behind the closed curtain: they wait here until it opens.
  var opened = true, waiting = [];
  function whenOpen(fn) { if (opened) fn(); else waiting.push(fn); }
  function open() { opened = true; waiting.splice(0).forEach(function (fn) { fn(); }); }
  // A (paused) entrance plays once its trigger has scrolled into view and the curtain is open.
  function see(trigger, start, anim) {
    ST.create({ trigger: trigger, start: start, once: true, onEnter: function () { whenOpen(function () { anim.play(); }); } });
    return anim;
  }

  try {
    gsap.registerPlugin(ST, SplitText, DrawSVG);
    gsap.defaults({ ease: 'expo.out', duration: 0.9 });
    gsap.config({ nullTargetWarn: false });
    root.classList.add('motion');
    smoothScroll();
    ctx = gsap.context(function () {
      interactions();
      transitions();
      if (mode === 'intro') intro();
      else if (mode === 'arrive') { var top = page(true); openCurtain(function () { top.play(); }); }
      else page(false);
    });
    var refresh = function () { ST.refresh(); };
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(refresh);
    window.addEventListener('load', refresh);
  } catch (err) {
    if (ctx) ctx.revert();
    $$('.tile-cover').forEach(function (c) { c.remove(); });
    uncover();
    if (window.console) console.error('[motion]', err);
  }

  /* =====================================================================
     Smooth scroll (mouse wheel / trackpad; touch keeps native scrolling)
     ===================================================================== */
  function smoothScroll() {
    if (!Lenis) return;
    lenis = new Lenis({ lerp: 0.11, anchors: true, autoRaf: false });
    lenis.on('scroll', ST.update);
    gsap.ticker.add(function (t) { lenis.raf(t * 1000); });
    gsap.ticker.lagSmoothing(0);
    var lock = MRF.lock, unlock = MRF.unlock;
    MRF.lock = function () { lock(); lenis.stop(); };
    MRF.unlock = function () { unlock(); lenis.start(); };
  }

  /* =====================================================================
     Small helpers
     ===================================================================== */
  // true when an element may animate in: always under a cover, otherwise only if it is still below the screen
  function fresh(el) { return mode !== 'none' || el.getBoundingClientRect().top > window.innerHeight * 0.92; }

  // Split a title into letters. Screen readers get one hidden copy of the text.
  function letters(st) {
    if (!st) return [];
    var text = st.textContent, sr = document.createElement('span');
    sr.className = 'sr-only'; sr.textContent = text;
    var split = SplitText.create(st, { type: 'words,chars', wordsClass: 'wd', charsClass: 'ch', aria: 'none' });
    st.setAttribute('aria-hidden', 'true');
    st.parentNode.insertBefore(sr, st);
    return split.chars;
  }

  // Hand-drawn arrows: the line traces itself, then starts to wobble (line boil).
  function armPaths(paths) { gsap.set(paths, { opacity: 0 }); return paths; }
  function drawPaths(paths, tl, at, dur) {
    paths.forEach(function (p, i) {
      tl.fromTo(p, { drawSVG: '0%' }, {
        drawSVG: '100%', duration: i ? 0.22 : (dur || 0.5), ease: i ? 'power2.out' : 'power2.inOut', immediateRender: false,
        onStart: function () { gsap.set(p, { opacity: 1 }); }
      }, i ? '>-0.02' : at);
    });
    return tl;
  }
  function armArrow(svg) { armPaths($$('.bf1 path', svg)); }
  function drawArrow(svg, tl, at, dur) {
    drawPaths($$('.bf1 path', svg), tl, at, dur);
    tl.call(function () { svg.classList.add('boil'); }, null, '>');
  }
  function lettersIn(tl, chars, at, stagger) {
    return tl.from(chars, { yPercent: 115, rotation: function () { return rand(-30, 30); }, opacity: 0, duration: 0.7, ease: 'back.out(2.2)', stagger: stagger || 0.028, clearProps: CLEAR }, at);
  }

  function titleIn(h, arrowDur) {
    var st = $('.st', h), arrow = $('.hand-arrow', h);
    if (!st) return;
    if (!fresh(h)) { if (arrow) arrow.classList.add('boil'); return; }
    var ch = letters(st);
    if (arrow) armArrow(arrow);
    var tl = lettersIn(gsap.timeline({ paused: true }), ch, 0);
    if (arrow) drawArrow(arrow, tl, 0.3, arrowDur);
    see(h, 'top 86%', tl);
  }

  // Dashed line: wipes in dash by dash, then slides sideways with the scroll.
  // tl = a timeline to wipe in with · nothing = wipe in when it scrolls into view · false = no entrance
  function lineIn(line, tl, at) {
    var win = $('.hl-win', line), inn = $('.hl-in', line);
    line.classList.add('boil');
    var wipe = function (t, pos) {
      return t.fromTo(win, { xPercent: -100 }, { xPercent: 0, duration: 1.1, ease: 'steps(18)', clearProps: 'transform' }, pos)
              .fromTo(inn, { xPercent: 100 }, { xPercent: 0, duration: 1.1, ease: 'steps(18)', clearProps: 'transform' }, pos);
    };
    if (tl) wipe(tl, at);
    else if (tl !== false && fresh(line)) see(line, 'top 94%', wipe(gsap.timeline({ paused: true }), 0));
    gsap.fromTo($$('i', line), { x: 0 }, { x: 260, ease: 'none', scrollTrigger: { trigger: line, start: 'top bottom', end: 'bottom top', scrub: 0.6 } });
  }

  /* =====================================================================
     The page: every section gets its own moment.
     Returns the (paused) entrance timeline for what is on screen at the top.
     ===================================================================== */
  function page(covered) {
    var top = gsap.timeline({ paused: true });
    var mm = gsap.matchMedia();
    var chrome = covered && !cameFrom;                                // the header only makes an entrance on a fresh visit, not between pages
    if (covered) { opened = false; top.call(open, null, 0.3); setTimeout(open, 3200); }

    var onScreen = function (el) { return el.getBoundingClientRect().top < window.innerHeight * 0.9; };
    // One thing: it comes in with the page if it is on screen as the curtain opens, otherwise when it scrolls into view.
    var enter = function (el, build, at, start) {
      if (!el || !fresh(el)) return;
      var tl = build(el);
      if (covered && onScreen(el)) top.add(tl, at); else see(el, start || 'top 88%', tl.pause());
    };
    // A group (cards, pictures): the ones on screen cascade in with the page, the rest in small cascades while scrolling.
    var cascade = function (items, build, at) {
      var later = [], tls = [], k = 0;
      items.forEach(function (el, i) {
        if (!fresh(el)) return;
        var tl = build(el, i);
        if (covered && onScreen(el)) top.add(tl, at + k++ * 0.09);
        else { later.push(el); tls.push(tl.pause()); }
      });
      if (later.length) ST.batch(later, {
        start: 'top 92%', once: true,
        onEnter: function (batch) { whenOpen(function () { batch.forEach(function (el, j) { tls[later.indexOf(el)].delay(j * 0.09).restart(true); }); }); }
      });
    };
    var playerIn = function (p) {
      return gsap.timeline()
        .from(p, { scale: 0.86, yPercent: 9, opacity: 0, duration: 1.2, clearProps: CLEAR }, 0)
        .from($$('video', p), { scale: 1.35, duration: 1.7, clearProps: 'transform' }, 0)
        .from($$('.vbtn', p), { scale: 0, duration: 0.5, ease: 'back.out(2.4)', stagger: 0.08, clearProps: CLEAR }, 0.6);
    };
    var backIn = function (a, tl, at) { if (a) drawPaths(armPaths($$('path', a)), tl, at, 0.45); };

    if ('IntersectionObserver' in window) {
      var seen = new IntersectionObserver(function (es) { es.forEach(function (e) { e.target.classList.toggle('in-view', e.isIntersecting); }); }, { rootMargin: '60px' });
      $$('.hand-arrow, .hand-line, .wordband').forEach(function (el) { seen.observe(el); });
    } else $$('.hand-arrow, .hand-line, .wordband').forEach(function (el) { el.classList.add('in-view'); });

    /* ---------- header ---------- */
    var hdrLine = $('.site-header .hand-line');
    if (chrome) {
      if (mode === 'arrive') {
        top.from('.brand .avatar', { scale: 0.4, rotation: -20, duration: 0.7, ease: 'back.out(2.2)', clearProps: CLEAR }, 0)
           .from('.brand .wordmark', { xPercent: -8, opacity: 0, duration: 0.7, clearProps: CLEAR }, 0.05);
      }
      top.from('.brand .role', { y: 12, opacity: 0, duration: 0.6, clearProps: CLEAR }, 0.12);
      mm.add('(min-width: 1081px)', function () {
        top.from('.nav > li', { y: -22, opacity: 0, duration: 0.6, ease: 'back.out(2)', stagger: 0.07, clearProps: CLEAR }, 0.1)
           .from('.hdr-top .social a, .hdr-top .contact-pill, .hdr-top .lang', { scale: 0, duration: 0.5, ease: 'back.out(2.4)', stagger: 0.06, clearProps: CLEAR }, 0.2);
      });
      mm.add('(max-width: 1080px)', function () {
        top.from('.nav-toggle', { scale: 0, rotation: -90, duration: 0.6, ease: 'back.out(2.4)', clearProps: CLEAR }, 0.15);
      });
      if (hdrLine) lineIn(hdrLine, top, 0.15);
    } else if (hdrLine) lineIn(hdrLine, false);
    $$('.hand-line').forEach(function (l) { if (l !== hdrLine) lineIn(l); });

    /* ---------- hero: the reel opens up, the label is lettered in, the arrow draws ---------- */
    var hero = $('.hero');
    if (hero) {
      var player = $('.player', hero), label = $('.reel-label', hero), heroPill = $('.hero-foot .pill', hero), heroArrow = $('.hero-foot .hand-arrow', hero);
      var recede = function () {                                       // while scrolling away the reel sinks back a little
        gsap.fromTo(player, { scale: 1 }, { scale: 0.93, ease: 'none', scrollTrigger: { trigger: player, start: 'top 12%', end: 'bottom top', scrub: 0.5 } });
      };
      if (covered) {
        var ch = letters($('.st', label));
        if (heroArrow) armArrow(heroArrow);
        top.from(player, { scale: 0.86, yPercent: 9, opacity: 0, duration: 1.2, clearProps: CLEAR, onComplete: recede }, 0.18)
           .from($$('video', player), { scale: 1.35, duration: 1.7, clearProps: 'transform' }, 0.18)
           .from($('.reel-tag', player), { scale: 0, duration: 0.5, ease: 'back.out(2.4)', clearProps: CLEAR }, 0.9);
        lettersIn(top, ch, 0.55, 0.022)
           .from(heroPill, { scale: 0, rotation: -10, duration: 0.7, ease: 'back.out(2.6)', clearProps: CLEAR }, 0.75);
        if (heroArrow) drawArrow(heroArrow, top, 1.0, 0.55);
      } else { recede(); if (heroArrow) heroArrow.classList.add('boil'); }
    }

    /* ---------- color bands: painted across, one from each side ---------- */
    $$('.band').forEach(function (b, i) {
      if (!fresh(b)) return;
      see(b, 'top 98%', gsap.from(b, { scaleX: 0, transformOrigin: (i % 2 ? '100%' : '0%') + ' 50%', duration: 1.2, ease: 'expo.inOut', clearProps: 'transform', paused: true }));
    });

    /* ---------- section titles ---------- */
    $$('h2.sec-title').forEach(function (h) { titleIn(h, h.querySelector('.loop') ? 1.5 : 0.5); });

    /* ---------- illustration mosaic: tiles are uncovered in a cascade ---------- */
    var tiles = $$('.mosaic .tile').filter(fresh);
    tiles.forEach(function (t, i) {
      var c = document.createElement('span');
      c.className = 'tile-cover'; c.style.background = PALETTE[i % PALETTE.length];
      t.appendChild(c);
    });
    if (tiles.length) ST.batch(tiles, {
      start: 'top 90%', once: true,
      onEnter: function (batch) {
        whenOpen(function () {
          batch.sort(function (a, b) { var ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect(); return (ra.top + ra.left * 0.6) - (rb.top + rb.left * 0.6); });
          batch.forEach(function (t, i) {
            var cover = $('.tile-cover', t), d = i * 0.085;
            gsap.to(cover, { scaleY: 0, duration: 0.85, ease: 'expo.inOut', delay: d, onComplete: function () { cover.remove(); } });
            gsap.from($('img', t), { scale: 1.3, duration: 1.4, delay: d + 0.1, clearProps: 'transform' });
          });
        });
      }
    });
    $$('.illu .center .pill, .thanks .pill').forEach(function (p) {
      if (fresh(p)) see(p, 'top 94%', gsap.from(p, { scale: 0, rotation: 8, duration: 0.7, ease: 'back.out(2.6)', clearProps: CLEAR, paused: true }));
    });

    /* ---------- projects: strips slide in from both sides and drift with the scroll ---------- */
    $$('.banner').forEach(function (b, i) {
      var side = i % 2 ? 1 : -1, bg = $('.banner-bg', b), title = $('.banner-in', b);
      if (fresh(b)) see(b, 'top 90%', gsap.from(b, { xPercent: side * 14, opacity: 0, duration: 1.1, clearProps: CLEAR, paused: true }));
      if (bg) gsap.fromTo(bg, { yPercent: -7 }, { yPercent: 7, ease: 'none', scrollTrigger: { trigger: b, start: 'top bottom', end: 'bottom top', scrub: true } });
      if (title) gsap.fromTo(title, { xPercent: side * 12 }, { xPercent: side * -12, ease: 'none', scrollTrigger: { trigger: b, start: 'top bottom', end: 'bottom top', scrub: 0.6 } });
      // touch screens have no hover: the strip in the middle of the screen takes the hover look
      if (!MRF.canHover) ST.create({ trigger: b, start: 'top 58%', end: 'bottom 42%', toggleClass: 'is-active' });
    });

    /* ---------- word band: runs with the scroll, faster and tilted when you scroll fast ---------- */
    var band = $('.wordband'), track = band && $('.wb-track', band);
    if (track) {
      band.classList.add('is-js');
      var half = track.scrollWidth / 2, x = 0, dir = 1, slow = { v: 1 }, skew = 0;
      var setX = gsap.quickSetter(track, 'x', 'px'), setSkew = gsap.quickSetter(track, 'skewX', 'deg');
      window.addEventListener('resize', function () { half = track.scrollWidth / 2; });
      gsap.ticker.add(function (t, dt) {
        if (!band.classList.contains('in-view')) return;
        var v = lenis ? lenis.velocity : 0;
        if (v > 0.5) dir = 1; else if (v < -0.5) dir = -1;
        x -= (dir * 0.075 * dt + v * 0.55) * slow.v;
        if (half) x = gsap.utils.wrap(-half, 0, x);
        skew += (gsap.utils.clamp(-14, 14, v * -0.35) - skew) * 0.12;
        setX(x); setSkew(skew);
      });
      if (!lenis) ST.create({ trigger: band, start: 'top bottom', end: 'bottom top', onUpdate: function (s) { dir = s.direction; x -= s.getVelocity() * 0.004; } });
      band.addEventListener('pointerenter', function () { gsap.to(slow, { v: 0.18, duration: 0.5, ease: 'power2.out' }); });
      band.addEventListener('pointerleave', function () { gsap.to(slow, { v: 1, duration: 0.6, ease: 'power2.out' }); });
      if (fresh(band)) see(band, 'top 97%', gsap.from(track, { yPercent: 140, duration: 1, paused: true }));
    }

    /* ---------- about: text rises line by line, the photo frame lands ---------- */
    $$('.about-text p').forEach(function (p) {
      if (!fresh(p)) return;
      SplitText.create(p, {
        type: 'lines', linesClass: 'ln', mask: 'lines', autoSplit: true, aria: 'none',
        onSplit: function (self) {
          return gsap.from(self.lines, { yPercent: 108, duration: 1, stagger: 0.07, scrollTrigger: { trigger: p, start: 'top 90%', once: true } });
        }
      });
    });
    var photos = $('.about-photos');
    if (photos && fresh(photos)) see(photos, 'top 85%', gsap.from(photos, { yPercent: 10, scale: 0.9, rotation: 3, opacity: 0, duration: 1.3, clearProps: CLEAR, paused: true }));

    /* ---------- contact: the e-mail sticker is slapped on, the form builds up ---------- */
    var email = $('.email-pill');
    if (email && fresh(email)) see(email, 'top 88%', gsap.from(email, { scale: 1.9, rotation: 18, opacity: 0, duration: 0.55, ease: 'back.out(3)', clearProps: CLEAR, paused: true }));
    var form = $('.form');
    if (form && fresh(form)) see(form, 'top 84%', gsap.from($$('label, .f-send', form), { y: 44, opacity: 0, duration: 0.9, stagger: 0.09, clearProps: CLEAR, paused: true }));

    /* ---------- inner pages: the back arrow is drawn, the title is lettered in ---------- */
    var head = $('.page-head');
    if (head && covered) {
      lettersIn(top, letters($('.st', head)), 0.2);
      backIn($('.back', head), top, 0.5);
    }

    /* ---------- motion design: the video cards are dealt onto the page ---------- */
    cascade($$('.vgrid .vcard'), function (c, i) {
      return gsap.timeline()
        .from(c, { y: 80, rotation: (i % 2 ? 1 : -1) * 4, opacity: 0, duration: 0.95, clearProps: CLEAR }, 0)
        .from($('.vthumb img', c), { scale: 1.35, duration: 1.4, clearProps: 'transform' }, 0)
        .from($('.vcap', c), { x: 28, opacity: 0, duration: 0.6, clearProps: CLEAR }, 0.3);
    }, 0.3);

    /* ---------- one video: the player opens up, the title is lettered in, the text follows ---------- */
    var vd = $('.vdetail');
    if (vd && covered) {
      top.add(playerIn($('.player', vd)), 0.18);
      lettersIn(top, letters($('.vd-text .st', vd)), 0.45)
         .from($$('.vd-text p', vd), { y: 30, opacity: 0, duration: 0.9, stagger: 0.1, clearProps: CLEAR }, 0.7);
      backIn($('.back', vd), top, 0.3);
    }
    var pager = $('.pager');
    enter(pager, function () {
      var links = $$('a', pager), tl = gsap.timeline();
      links.forEach(function (a, i) {
        tl.from(a, { xPercent: i ? 40 : -40, opacity: 0, duration: 0.9, clearProps: CLEAR }, 0);
        drawPaths(armPaths($$('path', a)), tl, 0.35, 0.4);
      });
      return tl;
    }, 0.8, 'top 96%');

    /* ---------- one project: role and intro, then the film (or its "coming soon" stamp), then the stills ---------- */
    var proj = $('.project');
    if (proj) {
      if (covered) top.from($$('.p-role, .p-intro p', proj), { y: 24, opacity: 0, duration: 0.8, stagger: 0.08, clearProps: CLEAR }, 0.5);
      enter($('.soon-card', proj), function (card) {
        return gsap.timeline()
          .from(card, { scale: 0.9, yPercent: 8, opacity: 0, duration: 1.1, clearProps: CLEAR }, 0)
          .from($('.pill', card), { scale: 2.6, rotation: -14, opacity: 0, duration: 0.5, ease: 'back.out(2.5)', clearProps: CLEAR }, 0.6);
      }, 0.45);
      enter($('.project-video', proj), playerIn, 0.45);
      $$('.p-body p', proj).forEach(function (p) { enter(p, function () { return gsap.from(p, { y: 30, opacity: 0, duration: 0.9, clearProps: CLEAR }); }, 0.9); });
      cascade($$('.pgrid > *', proj), function (el, i) {
        return gsap.from(el, { y: 60, scale: 0.92, rotation: (i % 2 ? 1 : -1) * 2, opacity: 0, duration: 0.9, clearProps: CLEAR });
      }, 0.9);
    }

    /* ---------- thanks: the message arrives with a few bursts of stars ---------- */
    var thanks = $('.thanks');
    if (thanks && covered) {
      var th = $('.st', thanks);
      lettersIn(top, letters($('.st', thanks)), 0.2)
        .from($$('p', thanks)[0], { y: 20, opacity: 0, duration: 0.7, clearProps: CLEAR }, 0.5)
        .call(function () {
          var r = th.getBoundingClientRect();
          [0, 0.2, 0.4].forEach(function (d, i) { gsap.delayedCall(d, function () { burst(r.left + r.width * (0.22 + 0.28 * i), r.top + r.height * (i % 2 ? 0.85 : 0.15), 9); }); });
        }, null, 0.75);
    }

    /* ---------- footer: Mireya pops out of the circle and says goodbye ---------- */
    var ftr = $('.site-footer');
    if (ftr && fresh(ftr)) {
      var av = $('.ftr-avatar', ftr), toTop = $('.to-top .hand-arrow', ftr);
      if (toTop) armArrow(toTop);
      var ft = gsap.timeline({ paused: true, onComplete: function () { if (av && av.classList.contains('has-wave')) { av.classList.add('is-waving'); setTimeout(function () { av.classList.remove('is-waving'); }, 2600); } } });
      ft.from($('.ftr-disc', ftr), { scale: 0, duration: 0.7, ease: 'back.out(2)', clearProps: CLEAR }, 0)
        .from($$('img', av), { yPercent: 45, scale: 0.3, duration: 0.8, ease: 'back.out(2.2)', clearProps: 'transform' }, 0.15)
        .from($('.bubble', ftr), { scale: 0, rotation: -14, transformOrigin: '0% 100%', duration: 0.6, ease: 'back.out(2.8)', clearProps: CLEAR }, 0.55)
        .from($$('.social a', ftr), { scale: 0, duration: 0.5, ease: 'back.out(2.6)', stagger: 0.07, clearProps: CLEAR }, 0.5)
        .from($('.copy', ftr), { y: 14, opacity: 0, duration: 0.7, clearProps: CLEAR }, 0.4);
      if (toTop) drawArrow(toTop, ft, 0.6, 0.6);
      see(ftr, 'top 88%', ft);
    } else if (ftr) $$('.hand-arrow', ftr).forEach(function (a) { a.classList.add('boil'); });

    return top;
  }

  /* =====================================================================
     Curtain: her color bands, closed over the page, open one after another
     ===================================================================== */
  function openCurtain(onStart, delay) {
    var bars = $$('.curtain i');
    gsap.set(bars, { scaleX: 1, transformOrigin: (cameFrom === 'back' ? '0%' : '100%') + ' 50%' });   // keeps going the way the last page closed it
    root.classList.remove('arrive');
    return gsap.to(bars, { scaleX: 0, duration: 0.7, ease: 'expo.inOut', stagger: 0.06, delay: delay || 0.05, onStart: onStart, clearProps: 'transform' });
  }

  /* =====================================================================
     Leaving for another page of the site: the bands close over this one,
     then the browser goes. (The next page starts with them closed and opens.)
     ===================================================================== */
  function transitions() {
    var bars = $$('.curtain i'), leaving = false, giveUp = 0;
    if (!bars.length) return;
    var conn = navigator.connection || {};
    // the address of another page of this site, or null (same page, other sites, mailto, files, new tabs)
    var internal = function (a) {
      if (!a || (a.target && a.target !== '_self') || a.hasAttribute('download')) return null;
      var u; try { u = new URL(a.href, location.href); } catch (e) { return null; }
      if (u.origin !== location.origin || (u.pathname === location.pathname && u.search === location.search)) return null;
      return /(\/|\.html)$/.test(u.pathname) ? u : null;
    };
    var reset = function () {
      clearTimeout(giveUp); leaving = false;
      gsap.killTweensOf(bars); gsap.set(bars, { clearProps: 'transform' });
      root.classList.remove('arrive');
    };
    document.addEventListener('click', function (e) {
      if (leaving || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      var a = e.target.closest ? e.target.closest('a[href]') : null, u = internal(a);
      if (!u) return;
      e.preventDefault();
      leaving = true;
      var back = a.classList.contains('back');                        // going back: the bands sweep the other way
      try { sessionStorage.setItem('mrf-nav', back ? 'back' : 'fwd'); } catch (err) {}
      if (MRF.motion.hideCursor) MRF.motion.hideCursor();
      gsap.killTweensOf(bars);
      gsap.set(bars, { transformOrigin: (back ? '100%' : '0%') + ' 50%' });
      gsap.fromTo(bars, { scaleX: 0 }, { scaleX: 1, duration: 0.45, ease: 'expo.inOut', stagger: 0.04, onComplete: function () { location.href = u.href; } });
      giveUp = setTimeout(reset, 6000);                               // the page never came (offline?): give this one back
    });
    // Coming back with the browser's back button to a page kept in memory: it was left covered.
    window.addEventListener('pageshow', function (e) { if (e.persisted) { try { sessionStorage.removeItem('mrf-nav'); } catch (err) {} reset(); } });

    // Pointing at (or touching) a link fetches that page early, so the curtain opens on a page that is already there.
    if (conn.saveData || /2g/.test(conn.effectiveType || '')) return;
    var warmed = {};
    var warm = function (e) {
      var a = e.target && e.target.closest ? e.target.closest('a[href]') : null, u = internal(a);
      if (!u || warmed[u.href]) return;
      warmed[u.href] = 1;
      var l = document.createElement('link'); l.rel = 'prefetch'; l.href = u.href; document.head.appendChild(l);
    };
    document.addEventListener('pointerover', warm, { passive: true });
    document.addEventListener('touchstart', warm, { passive: true });
  }

  /* =====================================================================
     Intro (first visit of the session): Mireya waves, her dashed line is
     drawn as the page loads, her name drops onto it letter by letter. Then
     the color bands sweep across while avatar and name fly up into the header.
     ===================================================================== */
  function intro() {
    var bg = $('.intro-bg'), stage = $('.intro-stage'), av = $('.intro-avatar'), name = $('.intro-name'), ls = $$('i', name);
    var lineB = $('.intro-line b'), lineS = $('.intro-line span'), bars = $$('.curtain i');
    var hAv = $('.brand .avatar'), hName = $('.brand .wordmark'), brand = $('.brand');
    if (!bg || !stage || !hAv || !hName) { uncover(); page(false); return; }

    var done = false, leaving = false, started = performance.now(), top = null;
    var slowNet = started > 1500;                                      // the scripts took a while to arrive: keep the rest brisk
    MRF.lock();
    window.scrollTo(0, 0);
    gsap.set(ls, { opacity: 0 });
    root.classList.add('intro-js');                                    // from here the script owns the overlay
    gsap.set([hAv, hName], { autoAlpha: 0 });

    // letters fall onto the line with a random tilt and settle
    var write = gsap.timeline({ delay: slowNet ? 0.05 : 0.25 });
    write.fromTo(ls, { y: function () { return -rand(90, 170); }, rotation: function () { return rand(-40, 40); }, opacity: 0 },
      { y: 0, rotation: 0, opacity: 1, duration: 0.5, ease: 'bounce.out', stagger: 0.034 }, 0);
    if (slowNet) write.timeScale(1.6);

    // the dashed line is the progress bar: it creeps, then completes when the page is ready
    var prog = { v: 0 };
    var drawLine = function () { gsap.set(lineB, { xPercent: -100 + prog.v * 100 }); gsap.set(lineS, { xPercent: 100 - prog.v * 100 }); };
    gsap.set([lineB, lineS], { x: 0 });
    var creep = gsap.to(prog, { v: 0.82, duration: 2.6, ease: 'power2.out', onUpdate: drawLine });

    var finish = function () {
      if (done) return; done = true;
      gsap.set([hAv, hName], { autoAlpha: 1, clearProps: 'opacity,visibility' });
      gsap.set(bars, { clearProps: 'transform' });
      root.classList.remove('intro', 'intro-js');
      MRF.unlock();
      if (location.hash.length > 1 && lenis) { try { lenis.scrollTo(location.hash, { immediate: true }); } catch (e) {} }
      if (brand.classList.contains('has-wave')) { brand.classList.add('is-waving'); setTimeout(function () { brand.classList.remove('is-waving'); }, 1400); }
      ST.refresh();
    };

    var leave = function () {
      if (leaving) return; leaving = true;
      creep.kill();
      av.style.animation = 'none';                                     // the CSS pop is over; hand the avatar to GSAP
      write.progress(1);
      var a1 = av.getBoundingClientRect(), a2 = hAv.getBoundingClientRect(), n1 = name.getBoundingClientRect(), n2 = hName.getBoundingClientRect();
      var onScreen = a2.bottom > 0 && a2.top < window.innerHeight;
      var tl = gsap.timeline({ onComplete: finish });
      if (slowNet) tl.timeScale(1.25);
      tl.to(prog, { v: 1, duration: 0.22, ease: 'power2.out', onUpdate: drawLine }, 0)
        .set(bars, { transformOrigin: '0% 50%' }, 0.18)
        .to(bars, { scaleX: 1, duration: 0.5, ease: 'expo.inOut', stagger: 0.05 }, 0.18)
        .to('.intro-line', { opacity: 0, duration: 0.2, ease: 'none' }, 0.25)
        .set(bg, { autoAlpha: 0 }, 0.89)
        .call(function () { top = page(true); }, null, 0.9)            // the page gets ready behind the closed bands
        .set(bars, { transformOrigin: '100% 50%' }, 0.92)
        .to(bars, { scaleX: 0, duration: 0.7, ease: 'expo.inOut', stagger: 0.06 }, 0.94)
        .call(function () { if (top) top.play(); }, null, 1.1);
      if (onScreen) {
        var sA = a2.height / a1.height, sN = n2.width / n1.width;
        tl.to(av, { x: (a2.left + a2.width / 2) - (a1.left + a1.width / 2), y: (a2.top + a2.height / 2) - (a1.top + a1.height / 2), scale: sA, transformOrigin: '50% 50%', duration: 1, ease: 'expo.inOut' }, 0.34)
          .to(name, { x: n2.left - n1.left, y: n2.top - n1.top, scale: sN, transformOrigin: '0 0', duration: 1, ease: 'expo.inOut' }, 0.4)
          .set([hAv, hName], { autoAlpha: 1 }, 1.5)
          .set(stage, { autoAlpha: 0 }, 1.52);
      } else {
        tl.to([av, name], { yPercent: -40, opacity: 0, duration: 0.45, ease: 'power2.in', stagger: 0.05 }, 0.4)
          .set([hAv, hName], { autoAlpha: 1 }, 0.9);
      }
    };

    // ready = fonts + the first hero frame, but never sooner than the name has been written
    var MIN = slowNet ? 750 : 1300, MAX = slowNet ? 1800 : 3400;
    var waits = [new Promise(function (r) { setTimeout(r, MIN); })];
    if (document.fonts && document.fonts.ready) waits.push(document.fonts.ready);
    var first = $('.hero video[poster]');
    if (first && first.poster) waits.push(new Promise(function (r) { var im = new Image(); im.onload = im.onerror = r; im.src = first.poster; }));
    Promise.all(waits).then(function () { setTimeout(leave, Math.max(0, MIN - (performance.now() - started))); });
    setTimeout(leave, MAX);
    setTimeout(finish, MAX + 3200);                                    // last resort: never leave the page locked
    // impatient? any click, tap or key skips ahead
    var skip = function () { if (performance.now() - started > 350) leave(); };
    window.addEventListener('pointerdown', skip, { once: true, passive: true });
    window.addEventListener('keydown', skip, { once: true });
  }

  /* =====================================================================
     A burst of stars in her colors (clicks, and the thanks page)
     ===================================================================== */
  var starPool = [];
  function burst(x, y, n) {
    var base = rand(0, 6.28);
    for (var i = 0; i < n; i++) (function (i) {
      var s = starPool.pop(), a = base + (i / n) * 6.283 + rand(-0.3, 0.3), d = rand(34, 78);
      if (!s) { s = document.createElement('span'); s.className = 'burst-star'; s.setAttribute('aria-hidden', 'true'); s.textContent = '★'; }
      s.style.color = PALETTE[(i + (base * 10 | 0)) % PALETTE.length];
      document.body.appendChild(s);
      gsap.fromTo(s, { x: x, y: y, scale: 0, rotation: 0, opacity: 1 },
        { x: x + Math.cos(a) * d, y: y + Math.sin(a) * d, scale: rand(0.5, 1.2), rotation: rand(-200, 200), duration: 0.6, ease: 'power3.out' });
      gsap.to(s, { opacity: 0, duration: 0.25, delay: 0.38, ease: 'none', onComplete: function () { s.remove(); starPool.push(s); } });
    })(i);
  }

  /* =====================================================================
     Hover and click feedback
     ===================================================================== */
  function interactions() {
    /* ---- cursor tag on things you can open (mouse only) ---- */
    if (fine) {
      var cur = document.createElement('div');
      cur.className = 'cursor'; cur.setAttribute('aria-hidden', 'true');
      cur.innerHTML = '<svg class="i-zoom" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>' +
        '<svg class="i-go" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 19 19 5M8 5h11v11"/></svg>' +
        '<svg class="i-play" viewBox="0 0 24 24"><path d="M8 5v14l12-7z" fill="currentColor"/></svg>';
      document.body.appendChild(cur);
      var cx = gsap.quickTo(cur, 'x', { duration: 0.3, ease: 'power3' }), cy = gsap.quickTo(cur, 'y', { duration: 0.3, ease: 'power3' });
      var kind = '', placed = false;
      var setKind = function (k) {
        if (k === kind) return; kind = k;
        if (k) cur.dataset.kind = k;
        gsap.to(cur, { scale: k ? 1 : 0, duration: k ? 0.45 : 0.25, ease: k ? 'back.out(2.4)' : 'power2.in', overwrite: 'auto' });
      };
      window.addEventListener('pointermove', function (e) {
        if (e.pointerType && e.pointerType !== 'mouse') return;
        if (!placed) { gsap.set(cur, { x: e.clientX, y: e.clientY }); placed = true; }
        cx(e.clientX); cy(e.clientY);
        var t = e.target && e.target.closest ? e.target.closest('[data-cursor]') : null;
        setKind(t ? t.dataset.cursor : '');
      }, { passive: true });
      root.addEventListener('mouseleave', function () { setKind(''); });
      MRF.motion.hideCursor = function () { setKind(''); };
      window.addEventListener('pointerdown', function () { if (kind) gsap.fromTo(cur, { scale: 0.7 }, { scale: 1, duration: 0.4, ease: 'back.out(3)', overwrite: 'auto' }); }, { passive: true });
      window.addEventListener('scroll', function () { if (kind && !document.querySelector('[data-cursor]:hover')) setKind(''); }, { passive: true });

      /* ---- magnetic buttons: big pills lean toward the pointer ---- */
      $$('.pill.big, .f-send .pill, .contact-pill, .to-top').forEach(function (el) {
        var pos = { x: 0, y: 0 };
        var apply = function () { el.style.translate = pos.x.toFixed(2) + 'px ' + pos.y.toFixed(2) + 'px'; };
        var xTo = gsap.quickTo(pos, 'x', { duration: 0.5, ease: 'power3', onUpdate: apply }), yTo = gsap.quickTo(pos, 'y', { duration: 0.5, ease: 'power3', onUpdate: apply });
        el.addEventListener('pointermove', function (e) {
          var r = el.getBoundingClientRect();
          xTo((e.clientX - (r.left + r.width / 2)) * 0.32); yTo((e.clientY - (r.top + r.height / 2)) * 0.42);
        });
        el.addEventListener('pointerleave', function () { xTo(0); yTo(0); });
      });
    }

    /* ---- click / tap: a little burst of stars in her colors ---- */
    document.addEventListener('pointerdown', function (e) {
      var t = e.target && e.target.closest ? e.target.closest('a, button, summary') : null;
      if (t && !(e.button && e.button !== 0)) burst(e.clientX, e.clientY, 7);
    }, { passive: true });

    /* ---- illustration viewer: the picture grows out of its tile ---- */
    MRF.motion.viewerOpen = function (viewer, tile) {
      var img = $('.v-main img', viewer), from = $('img', tile);
      if (MRF.motion.hideCursor) MRF.motion.hideCursor();
      gsap.killTweensOf([viewer, img]);
      gsap.set(img, { clearProps: 'transform,opacity' });
      gsap.fromTo(viewer, { opacity: 0 }, { opacity: 1, duration: 0.3, ease: 'power1.out', clearProps: 'opacity' });
      var a = from.getBoundingClientRect(), b = img.getBoundingClientRect();
      if (a.width && b.width) gsap.fromTo(img, { x: a.left - b.left, y: a.top - b.top, scaleX: a.width / b.width, scaleY: a.height / b.height, transformOrigin: '0 0' },
        { x: 0, y: 0, scaleX: 1, scaleY: 1, duration: 0.8, ease: 'expo.out', clearProps: 'transform' });
      gsap.from($$('.v-title, .v-desc', viewer), { y: 26, opacity: 0, duration: 0.7, delay: 0.25, stagger: 0.06, clearProps: CLEAR });
      gsap.from($$('.v-close, .v-arrow', viewer), { scale: 0, duration: 0.5, ease: 'back.out(2.6)', delay: 0.3, stagger: 0.07, clearProps: 'transform' });
    };
    MRF.motion.viewerStep = function (viewer, dir) {
      var img = $('.v-main img', viewer);
      gsap.killTweensOf(img);
      gsap.fromTo(img, { xPercent: dir * 14, opacity: 0 }, { xPercent: 0, opacity: 1, duration: 0.55, ease: 'expo.out', clearProps: 'transform,opacity' });
      gsap.fromTo($('.v-title', viewer), { y: 16, opacity: 0 }, { y: 0, opacity: 1, duration: 0.5, delay: 0.08, clearProps: CLEAR });
    };
    MRF.motion.viewerClose = function (viewer, tile, finish) {
      var img = $('.v-main img', viewer);
      gsap.killTweensOf([viewer, img]);
      gsap.to(img, { scale: 0.92, transformOrigin: '50% 50%', duration: 0.26, ease: 'power2.in' });
      gsap.to(viewer, { opacity: 0, duration: 0.26, ease: 'power1.in', onComplete: function () { finish(); gsap.set(viewer, { clearProps: 'opacity' }); gsap.set(img, { clearProps: 'transform' }); } });
    };
  }
})();
