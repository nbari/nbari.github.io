(function () {
  "use strict";

  /* ------------------------------------------------------------------------
     Theme Toggle
     ------------------------------------------------------------------------ */
  var themeToggle = document.getElementById("theme-toggle");
  if (themeToggle) {
    themeToggle.addEventListener("click", function () {
      var current = document.documentElement.getAttribute("data-theme") || "light";
      var next = current === "dark" ? "light" : "dark";
      if (typeof window.__setSiteTheme === "function") {
        window.__setSiteTheme(next);
      } else {
        document.documentElement.setAttribute("data-theme", next);
      }
    });
  }

  /* ------------------------------------------------------------------------
     Back to Top
     ------------------------------------------------------------------------ */
  var backToTop = document.getElementById("back-to-top");
  if (backToTop) {
    backToTop.addEventListener("click", function (e) {
      e.preventDefault();
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  }

  /* ------------------------------------------------------------------------
     Code Block Language Detection, Highlighting, Header & Copy Buttons
     ------------------------------------------------------------------------ */
  function escapeCodeHtml(str) {
    return str
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
  }

  function normalizeLang(raw) {
    if (!raw) return "plain";
    var l = raw.toLowerCase();
    var map = {
      shellscript: "bash",
      shell: "bash",
      zsh: "bash",
      sh: "bash",
      console: "bash",
      yml: "yaml",
      py: "python",
      js: "javascript",
      ts: "typescript",
      tf: "hcl",
      terraform: "hcl",
      plain_text: "plain",
      text: "plain"
    };
    return map[l] || l;
  }

  function detectLangFromContent(text) {
    var trimmed = text.trim();
    if (!trimmed) return "text";

    // Diff
    if (/^(--- |\+\+\+ |@@ -\d+)/m.test(trimmed)) {
      return "diff";
    }

    // JSON
    if (/^[\[{][\s\S]*[\]}]$/.test(trimmed)) {
      try {
        JSON.parse(trimmed);
        return "json";
      } catch (e) {}
    }

    // SQL
    if (
      /^\s*(SELECT|INSERT|UPDATE|DELETE|CREATE|ALTER|DROP|SHOW|GRANT|REVOKE|FLUSH|EXPLAIN|USE|SET\s+GLOBAL|START\s+SLAVE|STOP\s+SLAVE|CHANGE\s+MASTER|TRUNCATE)\b/im.test(
        trimmed
      ) &&
      (/\b(FROM|TABLE|INTO|WHERE|VALUES|DATABASES|TABLES|VARIABLES|STATUS|PRIVILEGES|USER|INDEX|DATABASE|SLAVE|MASTER|SET)\b/i.test(
        trimmed
      ) ||
        /;\s*$/m.test(trimmed))
    ) {
      return "sql";
    }

    // Nginx
    if (/\b(server|location|upstream|http)\s*\{/.test(trimmed) && /;\s*$/m.test(trimmed)) {
      return "nginx";
    }

    // Bash / Shell commands
    if (
      /^#!\/.*(sh|bash|zsh)/m.test(trimmed) ||
      /^\s*[\$#]\s+\S+/m.test(trimmed) ||
      /^\s*(sudo|zfs|zpool|ssh|scp|rsync|git|curl|wget|docker|podman|kubectl|helm|aws|vault|terraform|ansible|ansible-playbook|pkg|apt|apt-get|yum|dnf|brew|portmaster|freebsd-update|systemctl|service|sysctl|pfctl|iptables|ip|ifconfig|route|netstat|sockstat|tcpdump|mtr|dig|nslookup|nc|nmap|openssl|gpg|certbot|tar|gzip|zip|unzip|find|grep|egrep|awk|sed|cut|sort|uniq|xargs|chmod|chown|mount|umount|dd|ln|rm|cp|mv|mkdir|ls|cat|head|tail|tee|echo|printf|export|env|kill|pkill|ps|top|htop|strace|dtrace|truss|tmux|vim|vi|npm|npx|cargo|rustc|go|python|python3|pip|pip3|mysql|mysqldump|psql|sqlite3|redis-cli|haproxy|nginx|ethtool|bhyve|vm|iocage|jexec|kldload|kldstat|shasum|sha256sum|md5|base64|jq|ffmpeg|exiftool|ncdu|mosh|stty|nohup)\b/m.test(
        trimmed
      )
    ) {
      return "bash";
    }

    // INI / Config
    if (/^\s*\[[^\]]+\]\s*$/m.test(trimmed) && /^\s*[\w.-]+\s*=\s*.+$/m.test(trimmed)) {
      return "ini";
    }

    // YAML
    if (/^\s*[\w.-]+:\s+\S+/m.test(trimmed) && !/[{};]/.test(trimmed.split("\n")[0])) {
      return "yaml";
    }

    return "text";
  }

  function highlightPlainCode(text, lang) {
    var escaped = escapeCodeHtml(text);

    if (lang === "sql") {
      return escaped.replace(
        /(--[^\n]*|\/\*[\s\S]*?\*\/)|('(?:\\.|[^'])*'|"(?:\\.|[^"])*"|`[^`]*`)|\b(SELECT|FROM|WHERE|AND|OR|NOT|IN|IS|NULL|AS|JOIN|LEFT|RIGHT|INNER|OUTER|ON|GROUP|BY|ORDER|ASC|DESC|LIMIT|OFFSET|INSERT|INTO|VALUES|UPDATE|SET|DELETE|CREATE|ALTER|DROP|TABLE|DATABASE|DATABASES|TABLES|INDEX|VIEW|USER|GRANT|REVOKE|FLUSH|PRIVILEGES|SHOW|VARIABLES|STATUS|GLOBAL|SESSION|SLAVE|MASTER|EXPLAIN|UNION|ALL|DISTINCT|HAVING|CASE|WHEN|THEN|ELSE|END|IF|EXISTS|PRIMARY|KEY|ENGINE|DEFAULT|CHARSET|COLLATE|AUTO_INCREMENT|COUNT|SUM|AVG|MIN|MAX|START|STOP|RESET|CHANGE|TRUNCATE|USE|IDENTIFIED|WITH)\b|\b(\d+(?:\.\d+)?)\b/gi,
        function (m, comment, str, kw, num) {
          if (comment) return '<span class="z-1">' + comment + "</span>";
          if (str) return '<span class="z-7">' + str + "</span>";
          if (kw) return '<span class="z-8">' + kw + "</span>";
          if (num) return '<span class="z-10">' + num + "</span>";
          return m;
        }
      );
    }

    if (lang === "bash") {
      return escaped
        .split("\n")
        .map(function (line) {
          if (/^\s*#(?!!)/.test(line)) {
            return '<span class="z-1">' + line + "</span>";
          }
          var promptMatch = line.match(/^(\s*[\$#]\s+)(.*)$/);
          var prefix = "";
          var body = line;
          if (promptMatch) {
            prefix = '<span class="z-3">' + promptMatch[1] + "</span>";
            body = promptMatch[2];
          }
          var highlighted = body.replace(
            /(#[^\n]*$)|('(?:\\.|[^'])*'|"(?:\\.|[^"])*")|(\$\{?[A-Za-z_][A-Za-z0-9_]*\}?)|(\s--?[A-Za-z0-9][\w-]*)|(\s[|&;><]{1,2}\s)/g,
            function (m, comment, str, v, flag, op) {
              if (comment) return '<span class="z-1">' + comment + "</span>";
              if (str) return '<span class="z-7">' + str + "</span>";
              if (v) return '<span class="z-9">' + v + "</span>";
              if (flag) return '<span class="z-10">' + flag + "</span>";
              if (op) return '<span class="z-3">' + op + "</span>";
              return m;
            }
          );
          if (promptMatch) {
            highlighted = highlighted.replace(
              /^([A-Za-z0-9._/-]+)/,
              '<span class="z-12">$1</span>'
            );
          }
          return prefix + highlighted;
        })
        .join("\n");
    }

    if (lang === "json") {
      return escaped.replace(
        /("(?:\\.|[^"])*")(\s*:)|("(?:\\.|[^"])*")|\b(true|false|null)\b|(-?\b\d+(?:\.\d+)?(?:[eE][+-]?\d+)?\b)/g,
        function (m, key, colon, str, kw, num) {
          if (key) return '<span class="z-2">' + key + "</span>" + colon;
          if (str) return '<span class="z-7">' + str + "</span>";
          if (kw) return '<span class="z-8">' + kw + "</span>";
          if (num) return '<span class="z-10">' + num + "</span>";
          return m;
        }
      );
    }

    if (lang === "diff") {
      return escaped
        .split("\n")
        .map(function (line) {
          if (/^(\+\+\+|---)/.test(line)) return '<span class="z-2">' + line + "</span>";
          if (/^@@/.test(line)) return '<span class="z-8">' + line + "</span>";
          if (/^\+/.test(line)) return '<span class="z-7">' + line + "</span>";
          if (/^-/.test(line)) return '<span class="z-9">' + line + "</span>";
          return line;
        })
        .join("\n");
    }

    if (lang === "yaml" || lang === "ini" || lang === "nginx") {
      return escaped
        .split("\n")
        .map(function (line) {
          if (/^\s*[#;]/.test(line)) return '<span class="z-1">' + line + "</span>";
          if (/^\s*\[[^\]]+\]\s*$/.test(line)) return '<span class="z-8">' + line + "</span>";
          return line.replace(
            /^(\s*[\w.-]+)(\s*[:=]\s*)(.*)$/,
            '<span class="z-2">$1</span><span class="z-3">$2</span><span class="z-7">$3</span>'
          );
        })
        .join("\n");
    }

    return null;
  }

  var postContent = document.querySelector(".post-content");
  if (postContent) {
    var pres = postContent.querySelectorAll("pre");
    pres.forEach(function (pre) {
      if (pre.parentElement && pre.parentElement.classList.contains("code-block-wrap")) {
        return;
      }

      var codeEl = pre.querySelector("code");
      var rawLang = codeEl ? codeEl.getAttribute("data-lang") : "";
      var lang = normalizeLang(rawLang);
      var rawText = codeEl ? codeEl.innerText : pre.innerText;

      if (lang === "plain" || !lang) {
        lang = detectLangFromContent(rawText);
        if (codeEl && lang !== "text") {
          var highlighted = highlightPlainCode(rawText, lang);
          if (highlighted !== null) {
            codeEl.innerHTML = highlighted;
          }
        }
      }

      var wrap = document.createElement("div");
      wrap.className = "code-block-wrap";
      wrap.setAttribute("data-code-lang", lang);
      pre.parentNode.insertBefore(wrap, pre);

      var header = document.createElement("div");
      header.className = "code-block-header";

      var langLabel = document.createElement("span");
      langLabel.className = "code-block-lang";
      langLabel.textContent = lang;
      header.appendChild(langLabel);

      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "copy-code-btn";
      btn.textContent = "Copy";
      btn.setAttribute("aria-label", "Copy code to clipboard");

      btn.addEventListener("click", function () {
        var text = rawText;

        function markCopied() {
          btn.textContent = "Copied";
          btn.classList.add("is-copied");
          setTimeout(function () {
            btn.textContent = "Copy";
            btn.classList.remove("is-copied");
          }, 1800);
        }

        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(text).then(markCopied).catch(fallbackCopy);
        } else {
          fallbackCopy();
        }

        function fallbackCopy() {
          var ta = document.createElement("textarea");
          ta.value = text;
          ta.style.position = "fixed";
          ta.style.opacity = "0";
          document.body.appendChild(ta);
          ta.select();
          try {
            document.execCommand("copy");
            markCopied();
          } catch (err) {}
          document.body.removeChild(ta);
        }
      });

      header.appendChild(btn);
      wrap.appendChild(header);
      wrap.appendChild(pre);
    });

    var tables = postContent.querySelectorAll("table");
    tables.forEach(function (table) {
      if (table.parentElement && table.parentElement.classList.contains("table-wrap")) {
        return;
      }
      var wrap = document.createElement("div");
      wrap.className = "table-wrap";
      table.parentNode.insertBefore(wrap, table);
      wrap.appendChild(table);
    });
  }

  /* ------------------------------------------------------------------------
     Tags Page Live Filter
     ------------------------------------------------------------------------ */
  var tagFilter = document.getElementById("tag-filter");
  var tagCloud = document.getElementById("tag-cloud");
  if (tagFilter && tagCloud) {
    var tagItems = Array.prototype.slice.call(tagCloud.querySelectorAll("li[data-tag]"));
    tagFilter.addEventListener("input", function () {
      var q = tagFilter.value.trim().toLowerCase();
      tagItems.forEach(function (li) {
        var name = li.getAttribute("data-tag") || "";
        li.hidden = q.length > 0 && name.indexOf(q) === -1;
      });
    });
  }

  /* ------------------------------------------------------------------------
     Instant Client-Side Search Modal
     ------------------------------------------------------------------------ */
  var searchModal = document.getElementById("search-modal");
  var searchTrigger = document.getElementById("search-trigger");
  var searchBackdrop = document.getElementById("search-backdrop");
  var searchClose = document.getElementById("search-close");
  var searchInput = document.getElementById("search-input");
  var searchResults = document.getElementById("search-results");

  if (!searchModal || !searchInput || !searchResults) {
    return;
  }

  var scriptTag = document.querySelector("script[data-search-index]");
  var indexUrl = scriptTag ? scriptTag.getAttribute("data-search-index") : "/search_index.en.json";
  var searchIndex = null;
  var loadingIndex = false;
  var activeIdx = -1;
  var lastFocus = null;

  function escapeHtml(str) {
    return str
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function highlightTerms(text, terms) {
    var safe = escapeHtml(text);
    if (!terms.length) return safe;
    var pattern = terms
      .map(function (t) {
        return t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      })
      .join("|");
    return safe.replace(new RegExp("(" + pattern + ")", "gi"), "<mark>$1</mark>");
  }

  function loadIndex() {
    if (searchIndex || loadingIndex) return;
    loadingIndex = true;
    searchResults.innerHTML = '<div class="search-status">Loading notes...</div>';
    fetch(indexUrl)
      .then(function (res) {
        if (!res.ok) throw new Error("Failed to load search index");
        return res.json();
      })
      .then(function (data) {
        searchIndex = (Array.isArray(data) ? data : []).filter(function (item) {
          return item && item.title && item.title.trim().length > 0;
        });
        loadingIndex = false;
        renderResults(searchInput.value);
      })
      .catch(function () {
        loadingIndex = false;
        searchResults.innerHTML = '<div class="search-status">Could not load search index.</div>';
      });
  }

  function openSearch() {
    lastFocus = document.activeElement;
    searchModal.hidden = false;
    document.body.style.overflow = "hidden";
    searchInput.focus();
    searchInput.select();
    loadIndex();
    if (searchIndex) {
      renderResults(searchInput.value);
    }
  }

  function closeSearch() {
    searchModal.hidden = true;
    document.body.style.overflow = "";
    activeIdx = -1;
    if (lastFocus && typeof lastFocus.focus === "function") {
      lastFocus.focus();
    }
  }

  function updateActive(items) {
    items.forEach(function (el, idx) {
      var active = idx === activeIdx;
      el.classList.toggle("is-active", active);
      el.setAttribute("aria-selected", active ? "true" : "false");
      if (active) {
        el.scrollIntoView({ block: "nearest" });
      }
    });
  }

  function renderResults(rawQuery) {
    if (!searchIndex) return;
    var query = rawQuery.trim().toLowerCase();
    activeIdx = -1;

    if (!query) {
      searchResults.innerHTML =
        '<div class="search-status">Type to search ' + searchIndex.length + " notes...</div>";
      return;
    }

    var terms = query.split(/\s+/).filter(Boolean);
    var scored = [];

    for (var i = 0; i < searchIndex.length; i++) {
      var item = searchIndex[i];
      var titleLower = item.title.toLowerCase();
      var pathLower = (item.path || "").toLowerCase();
      var bodyLower = (item.body || "").toLowerCase();

      var allMatch = true;
      var score = 0;

      for (var j = 0; j < terms.length; j++) {
        var t = terms[j];
        var inTitle = titleLower.indexOf(t);
        var inPath = pathLower.indexOf(t);
        var inBody = bodyLower.indexOf(t);

        if (inTitle === -1 && inPath === -1 && inBody === -1) {
          allMatch = false;
          break;
        }

        if (titleLower === query) score += 100;
        if (inTitle === 0) score += 40;
        else if (inTitle !== -1) score += 20;
        if (inPath !== -1) score += 10;
        if (inBody !== -1) score += 5;
      }

      if (allMatch) {
        scored.push({ item: item, score: score });
      }
    }

    scored.sort(function (a, b) {
      return b.score - a.score;
    });

    var top = scored.slice(0, 15);
    if (!top.length) {
      searchResults.innerHTML =
        '<div class="search-status">No notes matching &ldquo;' + escapeHtml(rawQuery.trim()) + "&rdquo;</div>";
      return;
    }

    var html = top
      .map(function (entry) {
        var item = entry.item;
        var snippet = (item.body || "").replace(/\s+/g, " ").trim();
        var href = item.path || item.url;
        return (
          '<a class="search-result-item" role="option" href="' +
          escapeHtml(href) +
          '">' +
          '<span class="search-result-title">' +
          highlightTerms(item.title, terms) +
          "</span>" +
          (snippet
            ? '<span class="search-result-snippet">' + highlightTerms(snippet, terms) + "</span>"
            : "") +
          "</a>"
        );
      })
      .join("");

    searchResults.innerHTML = html;
    activeIdx = 0;
    updateActive(Array.prototype.slice.call(searchResults.querySelectorAll(".search-result-item")));
  }

  if (searchTrigger) {
    searchTrigger.addEventListener("click", openSearch);
  }
  if (searchBackdrop) {
    searchBackdrop.addEventListener("click", closeSearch);
  }
  if (searchClose) {
    searchClose.addEventListener("click", closeSearch);
  }

  searchInput.addEventListener("input", function () {
    renderResults(searchInput.value);
  });

  searchInput.addEventListener("keydown", function (e) {
    var items = Array.prototype.slice.call(searchResults.querySelectorAll(".search-result-item"));
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (items.length) {
        activeIdx = (activeIdx + 1) % items.length;
        updateActive(items);
      }
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (items.length) {
        activeIdx = (activeIdx - 1 + items.length) % items.length;
        updateActive(items);
      }
    } else if (e.key === "Enter") {
      if (items.length && activeIdx >= 0 && items[activeIdx]) {
        e.preventDefault();
        window.location.href = items[activeIdx].getAttribute("href");
      }
    } else if (e.key === "Escape") {
      e.preventDefault();
      closeSearch();
    }
  });

  document.addEventListener("keydown", function (e) {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
      e.preventDefault();
      if (searchModal.hidden) openSearch();
      else closeSearch();
      return;
    }

    if (e.key === "/" && searchModal.hidden) {
      var tag = (document.activeElement && document.activeElement.tagName) || "";
      if (tag !== "INPUT" && tag !== "TEXTAREA" && !document.activeElement.isContentEditable) {
        e.preventDefault();
        openSearch();
      }
    } else if (e.key === "Escape" && !searchModal.hidden) {
      closeSearch();
    }
  });
})();
