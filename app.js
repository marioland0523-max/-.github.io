/* わたしのVRCアルバム: 表示と、オーナー専用の編集・保存 */
(function () {
  'use strict';

  var TITLE = 'わたしのVRCアルバム';
  var SEARCH = 'VRChatで撮った写真を並べた、水色基調のやさしい雰囲気の個人用プロフィールページ。自己紹介、フォトアルバム(タップで拡大)、よく行くワールド、リンク集を1ページにまとめています。オーナーだけがページ上で文章や写真を編集できます。';
  var FONT_HREF = 'https://fonts.googleapis.com/css2?family=Mochiy+Pop+One&amp;family=Zen+Maru+Gothic:wght@400;500;700&amp;display=swap';
  var RESET_FALLBACK = ':root{color-scheme:light;padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px)}body{margin:0;font:14px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif}img{max-width:100%}[hidden]{display:none!important}';
  var PLACEHOLDER_NAME = 'あなたの名前';

  var state = readState();
  var draft = null;
  var artifactNS = null;
  var assetsNS = null;
  var fab = null;
  var busy = false;

  /* ---------- 共通ヘルパー ---------- */
  function readState() {
    try { return JSON.parse(document.getElementById('state').textContent); }
    catch (e) { return { name: PLACEHOLDER_NAME, tagline: '', avatar: '', about: [], profile: [], worlds: [], links: [], photos: [] }; }
  }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function el(tag, props, kids) {
    var e = document.createElement(tag);
    if (props) {
      Object.keys(props).forEach(function (k) {
        var v = props[k];
        if (v == null || v === false) return;
        if (k === 'class') e.className = v;
        else if (k === 'text') e.textContent = v;
        else if (k === 'value') e.value = v;
        else if (k.slice(0, 2) === 'on') e.addEventListener(k.slice(2), v);
        else e.setAttribute(k, v === true ? '' : v);
      });
    }
    (kids || []).forEach(function (c) {
      if (c == null) return;
      e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
    });
    return e;
  }
  function safeSrc(s) {
    return typeof s === 'string' && (/^img\/[\w.\-]+$/.test(s) || /^\/_blob\/[\w\-]+$/.test(s)) ? s : '';
  }
  function safeUrl(u) { return typeof u === 'string' && /^https:\/\/[^\s]+$/.test(u) ? u : ''; }
  function escAttr(s) { return String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
  function firstChar(s) { return Array.from(s || '')[0] || '☆'; }
  function $(id) { return document.getElementById(id); }

  /* ---------- 保存用のHTML(状態から作り直す) ---------- */
  function skeletonReset() {
    var s = document.head && document.head.querySelector('style');
    return s && /safe-area-inset/.test(s.textContent) ? s.textContent : RESET_FALLBACK;
  }
  function buildDoc(st) {
    var json = JSON.stringify(st).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
    return '<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1,viewport-fit=cover"><style>' +
      skeletonReset() + '</style></head><body>' +
      '<title>' + TITLE + '</title>\n' +
      '<meta name="claude:search" content="' + escAttr(SEARCH) + '">\n' +
      '<meta name="claude:viewport-fit-sides" content="cover">\n' +
      '<link rel="stylesheet" href="' + FONT_HREF + '">\n' +
      '<link rel="stylesheet" href="style.css">\n' +
      '<div id="app"></div>\n' +
      '<script type="application/json" id="state">' + json + '</script>\n' +
      '<script src="app.js"></script>' +
      '</body></html>';
  }

  /* ---------- 閲覧画面 ---------- */
  var lb, lbImg;
  function ensureLightbox() {
    if (lb) return;
    lbImg = el('img', { alt: '' });
    lb = el('div', { class: 'lightbox', role: 'dialog', 'aria-label': '写真の拡大表示', hidden: true, onclick: closeLb }, [
      el('button', { class: 'lb-close', type: 'button', text: 'とじる', id: 'lb-close' }), lbImg
    ]);
    document.body.appendChild(lb);
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !lb.hidden) closeLb(); });
  }
  function openLb(src, alt) { ensureLightbox(); lbImg.src = src; lbImg.alt = alt || ''; lb.hidden = false; $('lb-close').focus(); }
  function closeLb() { lb.hidden = true; lbImg.removeAttribute('src'); }

  function photoFigure(p) {
    var src = safeSrc(p.src);
    if (!src) return null;
    var img = el('img', { src: src, alt: p.alt || 'VRChatの写真', width: p.w > 0 ? String(p.w) : null, height: p.h > 0 ? String(p.h) : null, loading: 'lazy' });
    return el('figure', null, [el('button', { class: 'shot', type: 'button', 'aria-label': '写真を大きく見る', onclick: function () { openLb(src, p.alt); } }, [img])]);
  }

  function renderSite() {
    var app = $('app');
    app.textContent = '';
    var st = state;
    var name = st.name || PLACEHOLDER_NAME;

    var av = safeSrc(st.avatar);
    app.appendChild(el('header', { class: 'hero' }, [
      el('span', { class: 'bubble b1' }), el('span', { class: 'bubble b2' }), el('span', { class: 'bubble b3' }),
      el('div', { class: 'wrap hero-inner' }, [
        el('div', { class: 'avatar' }, [av ? el('img', { src: av, alt: '' }) : firstChar(name)]),
        el('div', { class: 'hero-text' }, [
          el('p', { class: 'hello', text: 'ようこそ、わたしのページへ' }),
          el('h1', { text: name }),
          st.tagline ? el('p', { class: 'tagline', text: st.tagline }) : null
        ])
      ])
    ]));

    var main = el('main', { class: 'wrap' });

    var photos = (st.photos || []).filter(function (p) { return safeSrc(p.src); });
    if (photos.length) {
      var gallery = el('div', { class: 'gallery' });
      photos.slice(1).forEach(function (p) { gallery.appendChild(photoFigure(p)); });
      var sec = el('section', { 'aria-labelledby': 'photo-h' }, [
        el('h2', { id: 'photo-h', text: 'フォトアルバム' }),
        el('div', { class: 'featured' }, [photoFigure(photos[0])]),
        photos.length > 1 ? gallery : null,
        el('p', { class: 'note', text: '写真をタップすると大きく見られます。' })
      ]);
      main.appendChild(sec);
    }

    var about = (st.about || []).filter(Boolean);
    var profile = (st.profile || []).filter(function (r) { return r && r.k; });
    if (about.length || profile.length) {
      var left = el('div', null, about.map(function (t) { return el('p', { text: t }); }));
      var dl = el('dl');
      profile.forEach(function (r) { dl.appendChild(el('dt', { text: r.k })); dl.appendChild(el('dd', { text: r.v || '' })); });
      main.appendChild(el('section', { 'aria-labelledby': 'about-h' }, [
        el('h2', { id: 'about-h', text: 'じこしょうかい' }),
        el('div', { class: 'card about' }, [left, profile.length ? dl : null])
      ]));
    }

    var worlds = (st.worlds || []).filter(Boolean);
    if (worlds.length) {
      main.appendChild(el('section', { 'aria-labelledby': 'world-h' }, [
        el('h2', { id: 'world-h', text: 'よく行くワールド' }),
        el('ul', { class: 'tags' }, worlds.map(function (w) { return el('li', { text: w }); }))
      ]));
    }

    var links = (st.links || []).filter(function (l) { return l && l.label && safeUrl(l.url); });
    if (links.length) {
      main.appendChild(el('section', { 'aria-labelledby': 'link-h' }, [
        el('h2', { id: 'link-h', text: 'リンク' }),
        el('div', { class: 'links' }, links.map(function (l) {
          return el('a', { href: l.url, target: '_blank', rel: 'noopener noreferrer', text: l.label });
        }))
      ]));
    }
    app.appendChild(main);
    app.appendChild(el('footer', { class: 'wrap', text: '© ' + name }));
    if (fab) document.body.appendChild(fab);
  }

  /* ---------- 編集画面(オーナーのみ) ---------- */
  function toDraft(st) {
    return {
      name: st.name || '', tagline: st.tagline || '', avatar: st.avatar || '',
      aboutText: (st.about || []).join('\n\n'),
      profile: clone(st.profile || []),
      worldsText: (st.worlds || []).join('、'),
      links: clone(st.links || []),
      photos: clone(st.photos || [])
    };
  }
  function fromDraft(d) {
    var name = d.name.trim();
    if (!name) return { error: '名前を入れてください。' };
    var links = [];
    for (var i = 0; i < d.links.length; i++) {
      var label = (d.links[i].label || '').trim(), url = (d.links[i].url || '').trim();
      if (!label && !url) continue;
      if (!label) return { error: 'リンク' + (i + 1) + 'の表示名を入れてください。' };
      if (!safeUrl(url)) return { error: 'リンク' + (i + 1) + 'のURLは https:// から始まる形で入れてください。' };
      links.push({ label: label, url: url });
    }
    return {
      state: {
        name: name,
        tagline: d.tagline.trim(),
        avatar: safeSrc(d.avatar) || '',
        about: d.aboutText.split(/\n{2,}/).map(function (s) { return s.trim(); }).filter(Boolean),
        profile: d.profile.map(function (r) { return { k: (r.k || '').trim(), v: (r.v || '').trim() }; }).filter(function (r) { return r.k; }),
        worlds: d.worldsText.split(/[、,，\n]/).map(function (s) { return s.trim(); }).filter(Boolean).slice(0, 30),
        links: links,
        photos: d.photos.map(function (p) { return { src: p.src, alt: (p.alt || '').trim(), w: p.w || 0, h: p.h || 0 }; })
      }
    };
  }

  function field(label, control, hint) {
    return el('label', { class: 'field' }, [el('span', { class: 'flabel', text: label }), control, hint ? el('span', { class: 'fhint', text: hint }) : null]);
  }
  function textInput(value, onChange, attrs) {
    var props = { type: 'text', value: value || '' };
    Object.keys(attrs || {}).forEach(function (k) { props[k] = attrs[k]; });
    var i = el('input', props);
    i.addEventListener('input', function () { onChange(i.value); });
    return i;
  }
  function textArea(value, onChange, rows, maxlength) {
    var t = el('textarea', { rows: String(rows), maxlength: String(maxlength) });
    t.value = value || '';
    t.addEventListener('input', function () { onChange(t.value); });
    return t;
  }
  function btn(label, onClick, cls, disabled) {
    return el('button', { type: 'button', class: 'btn' + (cls ? ' ' + cls : ''), text: label, onclick: onClick, disabled: disabled ? true : null });
  }
  function card(title, kids) { return el('section', { class: 'card' }, [el('h2', { text: title })].concat(kids)); }

  var pendingDel = null;
  var discardArmed = false;
  var statusEl = null;
  function setStatus(msg, isErr) {
    if (!statusEl) return;
    statusEl.textContent = msg || '';
    statusEl.className = 'status' + (isErr ? ' err' : '');
  }
  function rerender() { var y = window.scrollY; renderEditor(); window.scrollTo(0, y); }

  function photosCard() {
    var kids = [];
    var inputId = 'photo-input';
    if (assetsNS) {
      var fi = el('input', { type: 'file', id: inputId, accept: 'image/jpeg,image/png,image/webp,image/gif', multiple: true, class: 'sr-only' });
      fi.addEventListener('change', function () { addFiles(Array.prototype.slice.call(fi.files)); fi.value = ''; });
      kids.push(el('div', null, [fi, el('label', { class: 'btn primary', for: inputId, text: '写真を追加する' })]));
      kids.push(el('p', { class: 'fhint', text: '追加した写真は先頭に入り、いちばん上に大きく表示されます。並べ替えは各写真のボタンから。' }));
    } else {
      kids.push(el('p', { class: 'fhint', text: 'この画面では写真を追加できません。' }));
    }
    var grid = el('div', { class: 'pgrid' });
    draft.photos.forEach(function (p, i) {
      var move = function (to) { return function () { var a = draft.photos; var x = a.splice(i, 1)[0]; a.splice(to, 0, x); rerender(); }; };
      var del = pendingDel === p.src;
      grid.appendChild(el('div', { class: 'pcard' }, [
        el('img', { src: safeSrc(p.src), alt: '' }),
        i === 0 ? el('span', { class: 'tag', text: '★ いちばん上に大きく表示' }) : null,
        textInput(p.alt, function (v) { p.alt = v; }, { 'aria-label': '写真の説明(任意)', placeholder: '写真の説明(任意)', maxlength: '120' }),
        el('div', { class: 'pbtns' }, [
          btn('←', move(i - 1), '', i === 0),
          btn('→', move(i + 1), '', i === draft.photos.length - 1),
          i > 0 ? btn('先頭に', move(0)) : null,
          btn(del ? '本当に外す' : '外す', function () {
            if (pendingDel === p.src) { draft.photos.splice(i, 1); if (draft.avatar === p.src) draft.avatar = ''; pendingDel = null; }
            else pendingDel = p.src;
            rerender();
          }, del ? 'warn' : 'ghost')
        ])
      ]));
    });
    if (!draft.photos.length) kids.push(el('p', { class: 'fhint', text: 'まだ写真がありません。' }));
    kids.push(grid);
    return card('写真', kids);
  }

  function avatarCard() {
    var row = el('div', { class: 'avatars' });
    row.appendChild(el('button', { type: 'button', class: 'avpick', 'aria-pressed': draft.avatar ? 'false' : 'true', 'aria-label': 'アイコンなし(名前の1文字目)', text: 'なし', onclick: function () { draft.avatar = ''; rerender(); } }));
    draft.photos.forEach(function (p, i) {
      row.appendChild(el('button', { type: 'button', class: 'avpick', 'aria-pressed': draft.avatar === p.src ? 'true' : 'false', 'aria-label': '写真' + (i + 1) + 'をアイコンにする', onclick: function () { draft.avatar = p.src; rerender(); } }, [el('img', { src: safeSrc(p.src), alt: '' })]));
    });
    return card('アイコン', [el('p', { class: 'fhint', text: 'アルバムの写真から選びます。顔が写るように、写真の上のほうを丸く切り抜きます。' }), row]);
  }

  function profileCard() {
    var rows = el('div', { class: 'rows' });
    draft.profile.forEach(function (r, i) {
      rows.appendChild(el('div', { class: 'row2' }, [
        textInput(r.k, function (v) { r.k = v; }, { 'aria-label': '項目名', placeholder: '項目(例:ゲーム)', maxlength: '20' }),
        textInput(r.v, function (v) { r.v = v; }, { 'aria-label': '内容', placeholder: '内容', maxlength: '80' }),
        btn('削除', function () { draft.profile.splice(i, 1); rerender(); }, 'ghost')
      ]));
    });
    return card('じこしょうかい', [
      field('自己紹介文', textArea(draft.aboutText, function (v) { draft.aboutText = v; }, 6, 1200), '空の行で段落が分かれます。'),
      el('div', { class: 'field' }, [el('span', { class: 'flabel', text: 'プロフィールの項目' }), rows]),
      el('div', null, [btn('項目を追加', function () { draft.profile.push({ k: '', v: '' }); rerender(); })])
    ]);
  }

  function linksCard() {
    var rows = el('div', { class: 'rows' });
    draft.links.forEach(function (l, i) {
      rows.appendChild(el('div', { class: 'row2' }, [
        textInput(l.label, function (v) { l.label = v; }, { 'aria-label': 'リンクの表示名', placeholder: '表示名(例:X)', maxlength: '30' }),
        textInput(l.url, function (v) { l.url = v; }, { 'aria-label': 'リンクのURL', placeholder: 'https://', inputmode: 'url', maxlength: '300' }),
        btn('削除', function () { draft.links.splice(i, 1); rerender(); }, 'ghost')
      ]));
    });
    return card('リンク', [rows, el('div', null, [btn('リンクを追加', function () { draft.links.push({ label: '', url: '' }); rerender(); })])]);
  }

  function renderEditor() {
    var app = $('app');
    app.textContent = '';
    statusEl = el('div', { class: 'status', role: 'status', 'aria-live': 'polite' });
    var saveBtn = btn('保存する', save, 'primary');
    saveBtn.id = 'ed-save';
    var cancelBtn = btn(discardArmed ? '変更を捨てて戻る' : 'やめる', function () {
      if (!discardArmed) { discardArmed = true; rerender(); return; }
      discardArmed = false; pendingDel = null; draft = null; renderSite(); window.scrollTo(0, 0);
    }, discardArmed ? 'warn' : 'ghost');
    cancelBtn.id = 'ed-cancel';

    var editor = el('div', { class: 'wrap editor' }, [
      el('h1', { class: 'ed-title', text: 'ページを編集' }),
      el('p', { class: 'note', text: 'この画面はあなただけに表示されています。「保存する」を押すと、公開中のページが更新されます。' }),
      card('名前とひとこと', [
        field('名前', textInput(draft.name, function (v) { draft.name = v; }, { maxlength: '40', id: 'ed-name' })),
        field('ひとこと(トップに表示)', textArea(draft.tagline, function (v) { draft.tagline = v; }, 3, 200))
      ]),
      avatarCard(),
      photosCard(),
      profileCard(),
      card('よく行くワールド', [field('ワールド名', textInput(draft.worldsText, function (v) { draft.worldsText = v; }, { maxlength: '400' }), '「、」か「,」で区切って入れます。')]),
      linksCard()
    ]);
    app.appendChild(editor);
    app.appendChild(el('div', { class: 'bar' }, [statusEl, el('div', { class: 'bar-btns' }, [cancelBtn, saveBtn])]));
    if (busy) { saveBtn.disabled = true; setStatus('保存中…'); }
    else if (discardArmed) setStatus('もう一度押すと、編集中の内容は捨てられます。');
  }

  function openEditor() {
    draft = toDraft(state);
    pendingDel = null; discardArmed = false;
    if (fab && fab.parentNode) fab.parentNode.removeChild(fab);
    renderEditor();
    window.scrollTo(0, 0);
  }

  async function prepareImage(file) {
    if (!/^image\/(jpeg|png|webp|gif)$/.test(file.type)) throw new Error('JPEG・PNG・WebP・GIFの写真を選んでください。');
    var bmp = await createImageBitmap(file);
    if (file.type === 'image/gif') {
      return { blob: file, type: 'image/gif', w: bmp.width, h: bmp.height };
    }
    var s = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
    var w = Math.max(1, Math.round(bmp.width * s)), h = Math.max(1, Math.round(bmp.height * s));
    var cv = document.createElement('canvas');
    cv.width = w; cv.height = h;
    var ctx = cv.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(bmp, 0, 0, w, h);
    var blob = await new Promise(function (res) { cv.toBlob(res, 'image/jpeg', 0.85); });
    if (!blob) throw new Error('写真を読み込めませんでした。');
    return { blob: blob, type: 'image/jpeg', w: w, h: h };
  }

  async function addFiles(files) {
    if (!files.length || busy) return;
    busy = true;
    var added = [], failed = 0, lastErr = '';
    $('ed-save').disabled = true;
    for (var i = 0; i < files.length; i++) {
      setStatus('写真をアップロード中… (' + (i + 1) + '/' + files.length + ')');
      try {
        var prep = await prepareImage(files[i]);
        var res = await assetsNS.upload(prep.blob, { type: prep.type });
        added.push({ src: '/_blob/' + res.id, alt: '', w: prep.w, h: prep.h });
      } catch (e) {
        failed++;
        lastErr = (e && e.code === 'too_large') ? 'ファイルが大きすぎます。' : (e && e.code === 'quota_or_state') ? '保存できる容量がいっぱいです。' : (e && e.code === 'rate_limited') ? '続けて送りすぎました。少し待ってからやり直してください。' : (e && e.message && !e.code ? e.message : '');
      }
    }
    busy = false;
    draft.photos = added.concat(draft.photos);
    rerender();
    if (failed) setStatus(failed + '枚を追加できませんでした。' + lastErr, true);
    else setStatus(added.length + '枚を追加しました。「保存する」で公開ページに反映されます。');
  }

  async function save() {
    if (busy) return;
    var out = fromDraft(draft);
    if (out.error) { setStatus(out.error, true); return; }
    busy = true;
    $('ed-save').disabled = true;
    setStatus('保存中…');
    try {
      await artifactNS.publish(buildDoc(out.state));
      setStatus('保存しました。表示を更新します…');
    } catch (e) {
      busy = false;
      $('ed-save').disabled = false;
      var code = e && e.code;
      if (code === 'conflict') setStatus('別の更新が先に保存されたため、ページを読み込み直します。もう一度編集してください。', true);
      else if (code === 'not_writer' || code === 'not_granted' || code === 'capability_disabled' || code === 'consent_required') setStatus('この画面からは保存できません。ページの作成者のアカウントで開いてください。', true);
      else if (code === 'too_large') setStatus('内容が大きすぎて保存できません。写真を減らしてください。', true);
      else if (code === 'rate_limited') setStatus('保存の回数が多すぎます。少し待ってからやり直してください。', true);
      else setStatus('保存できませんでした。時間をおいてもう一度試してください。', true);
    }
  }

  /* ---------- 起動 ---------- */
  renderSite();

  (async function init() {
    try {
      var c = window.claude;
      if (!c || !c.use) return;
      var user = await c.use('user');
      var owner = user ? await user.isOwner() : false;
      if (!owner) return;
      artifactNS = await c.use('artifact');
      if (!artifactNS) return;
      try { assetsNS = await c.use('assets'); } catch (e) { assetsNS = null; }
      fab = el('button', { class: 'fab', type: 'button', id: 'ed-open', text: '編集する', onclick: openEditor });
      if (!draft) document.body.appendChild(fab);
    } catch (e) { /* 閲覧だけで動く */ }
  })();
})();
