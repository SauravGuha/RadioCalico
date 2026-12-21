    (function () {
      var STREAM_URL = 'https://d3d4yli4hf5bmh.cloudfront.net/hls/live.m3u8';

      var audio = document.getElementById('audio');
      var playBtn = document.getElementById('play');
      var statusEl = document.getElementById('status');
      var volumeEl = document.getElementById('volume');
      var qualityEl = document.getElementById('quality');
      var levelEl = document.getElementById('level');

      var hls = null;
      var lastRecovery = 0;

      function setStatus(text, isError) {
        statusEl.textContent = text;
        statusEl.className = 'status' + (isError ? ' error' : '');
      }

      var ICON_PLAY = '<svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 4.5v15l12-7.5z"/></svg>';
      var ICON_PAUSE = '<svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M8 5v14M16 5v14"/></svg>';

      function setPlaying(isPlaying) {
        playBtn.innerHTML = isPlaying ? ICON_PAUSE : ICON_PLAY;
        playBtn.setAttribute('aria-label', isPlaying ? 'Pause' : 'Play');
      }

      function describeLevel(level) {
        if (!level) return '';
        var codec = (level.codecs || '').toLowerCase();
        var kind = codec.indexOf('flac') !== -1 ? 'Lossless FLAC' : 'AAC';
        var kbps = level.bitrate ? Math.round(level.bitrate / 1000) + ' kbps' : '';
        return kind + (kbps ? ' · ' + kbps : '');
      }

      function populateQualities(levels) {
        qualityEl.innerHTML = '<option value="-1">Auto</option>';
        levels.forEach(function (level, index) {
          var opt = document.createElement('option');
          opt.value = String(index);
          opt.textContent = describeLevel(level) || ('Level ' + index);
          qualityEl.appendChild(opt);
        });
        qualityEl.disabled = levels.length < 2;
      }

      function startHls() {
        if (window.Hls && Hls.isSupported()) {
          hls = new Hls({ enableWorker: true, lowLatencyMode: false });

          hls.on(Hls.Events.MANIFEST_PARSED, function (_event, data) {
            populateQualities(data.levels);
            playBtn.disabled = false;
            setStatus('Ready');
          });

          hls.on(Hls.Events.LEVEL_SWITCHED, function (_event, data) {
            var level = hls.levels[data.level];
            levelEl.textContent = 'Now playing: ' + describeLevel(level);
          });

          hls.on(Hls.Events.ERROR, function (_event, data) {
            if (!data.fatal) return;
            if (data.type === Hls.ErrorTypes.NETWORK_ERROR) {
              setStatus('Network error, retrying…', true);
              hls.startLoad();
            } else if (data.type === Hls.ErrorTypes.MEDIA_ERROR) {
              var now = Date.now();
              if (now - lastRecovery > 5000) {
                lastRecovery = now;
                setStatus('Media error, recovering…', true);
                hls.recoverMediaError();
              } else {
                setStatus('Playback error. Press play to retry.', true);
              }
            } else {
              setStatus('Stream unavailable. Press play to retry.', true);
              hls.destroy();
              hls = null;
            }
          });

          hls.loadSource(STREAM_URL);
          hls.attachMedia(audio);
        } else if (audio.canPlayType('application/vnd.apple.mpegurl')) {
          // Native HLS (Safari/iOS). Quality selection is not available here.
          audio.src = STREAM_URL;
          playBtn.disabled = false;
          setStatus('Ready');
        } else {
          setStatus('This browser cannot play HLS streams.', true);
        }
      }

      playBtn.addEventListener('click', function () {
        if (audio.paused) {
          // Live streams: jump to the live edge on each fresh start.
          if (hls && hls.liveSyncPosition) {
            audio.currentTime = hls.liveSyncPosition;
          }
          audio.play().catch(function (err) {
            setStatus('Playback blocked: ' + err.message, true);
          });
        } else {
          audio.pause();
        }
      });

      audio.addEventListener('play', function () { setPlaying(true); setStatus('Live'); });
      audio.addEventListener('pause', function () { setPlaying(false); setStatus('Paused'); });
      audio.addEventListener('waiting', function () { setStatus('Buffering…'); });
      audio.addEventListener('playing', function () { setStatus('Live'); });

      var volumeValueEl = document.getElementById('volume-value');

      function applyVolume() {
        var v = parseFloat(volumeEl.value);
        audio.volume = v;
        volumeEl.style.setProperty('--fill', Math.round(v * 100) + '%');
        volumeValueEl.textContent = Math.round(v * 100) + '%';
      }

      volumeEl.addEventListener('input', applyVolume);
      applyVolume();

      qualityEl.addEventListener('change', function () {
        if (hls) hls.currentLevel = parseInt(qualityEl.value, 10);
      });

      // ---- Now playing panel ----
      var META_URL = 'https://d3d4yli4hf5bmh.cloudfront.net/metadatav2.json';
      var META_POLL_MS = 10000;
      var BADGES = [
        ['is_new', 'New'],
        ['is_summer', 'Summer'],
        ['is_vidgames', 'Video games']
      ];

      var npTitle = document.getElementById('np-title');
      var npArtist = document.getElementById('np-artist');
      var npMeta = document.getElementById('np-meta');
      var npBadges = document.getElementById('np-badges');
      var npHistory = document.getElementById('np-history');
      var npArt = document.getElementById('np-art');

      // Stream host serves current cover art at /cover.jpg. Only reload it when
      // the track changes, so we don't re-download the image on every poll.
      var COVER_URL = 'https://d3d4yli4hf5bmh.cloudfront.net/cover.jpg';
      var lastTrackKey = null;

      function updateCover(meta) {
        var key = [meta.artist, meta.title, meta.album].join('|');
        if (key === lastTrackKey) return;
        lastTrackKey = key;
        npArt.alt = (meta.title ? meta.title + ' cover art' : 'Cover art');
        npArt.src = COVER_URL + '?t=' + Date.now();
      }

      // ---- Song voting (stored on our server, keyed by artist + title) ----
      var upBtn = document.getElementById('vote-up');
      var downBtn = document.getElementById('vote-down');
      var upCount = document.getElementById('vote-up-count');
      var downCount = document.getElementById('vote-down-count');
      var voteStatus = document.getElementById('vote-status');
      var currentTrack = null;   // track key currently shown in the panel
      var voteRequestId = 0;     // ignores responses for a track we've left

      function getVoterId() {
        var id = null;
        try { id = localStorage.getItem('rc-voter-id'); } catch (e) { /* storage blocked */ }
        if (!id || id.length < 8) {
          id = (window.crypto && crypto.randomUUID)
            ? crypto.randomUUID()
            : Array.prototype.map.call(crypto.getRandomValues(new Uint8Array(16)),
                function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
          try { localStorage.setItem('rc-voter-id', id); } catch (e) { /* not persisted */ }
        }
        return id;
      }
      var voterId = getVoterId();

      function renderVotes(up, down, mine) {
        upCount.textContent = up;
        downCount.textContent = down;
        upBtn.setAttribute('aria-pressed', mine === 1 ? 'true' : 'false');
        downBtn.setAttribute('aria-pressed', mine === -1 ? 'true' : 'false');
      }

      function setVoteButtonsEnabled(enabled) {
        upBtn.disabled = !enabled;
        downBtn.disabled = !enabled;
      }

      function setVoteStatus(text, isError) {
        voteStatus.textContent = text || '';
        voteStatus.className = 'vote-status' + (isError ? ' error' : '');
      }

      function setTrack(track) {
        if (track === currentTrack) return;
        currentTrack = track;
        voteRequestId++;
        renderVotes(0, 0, 0);
        setVoteStatus('');
        setVoteButtonsEnabled(false);
        if (!track) return;

        var requestId = voteRequestId;
        fetch('/api/votes?track=' + encodeURIComponent(track) +
              '&voter=' + encodeURIComponent(voterId), { cache: 'no-store' })
          .then(function (res) {
            if (!res.ok) throw new Error('HTTP ' + res.status);
            return res.json();
          })
          .then(function (data) {
            if (requestId !== voteRequestId) return;
            renderVotes(data.up, data.down, data.mine);
            setVoteButtonsEnabled(true);
          })
          .catch(function () {
            if (requestId !== voteRequestId) return;
            setVoteStatus('Votes unavailable', true);
          });
      }

      function castVote(value) {
        if (!currentTrack) return;
        var track = currentTrack;
        var requestId = ++voteRequestId;
        setVoteButtonsEnabled(false);
        setVoteStatus('');

        // Pressing the active vote again clears it.
        var current = upBtn.getAttribute('aria-pressed') === 'true' ? 1
                    : downBtn.getAttribute('aria-pressed') === 'true' ? -1 : 0;
        var next = current === value ? 0 : value;

        fetch('/api/votes', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ track: track, voter: voterId, value: next })
        })
          .then(function (res) {
            if (!res.ok) throw new Error('HTTP ' + res.status);
            return res.json();
          })
          .then(function (data) {
            if (requestId !== voteRequestId) return;
            renderVotes(data.up, data.down, data.mine);
          })
          .catch(function () {
            if (requestId !== voteRequestId) return;
            setVoteStatus('Vote failed, try again', true);
          })
          .then(function () {
            if (requestId === voteRequestId) setVoteButtonsEnabled(true);
          });
      }

      upBtn.addEventListener('click', function () { castVote(1); });
      downBtn.addEventListener('click', function () { castVote(-1); });

      npArt.addEventListener('load', function () { npArt.hidden = false; });
      npArt.addEventListener('error', function () { npArt.hidden = true; });

      // Build text nodes only (no innerHTML) so metadata can never inject markup.
      function el(tag, className, text) {
        var node = document.createElement(tag);
        if (className) node.className = className;
        if (text !== undefined && text !== null && text !== '') node.textContent = text;
        return node;
      }

      function formatFormat(meta) {
        var parts = [];
        if (meta.bit_depth) parts.push(meta.bit_depth + '-bit');
        if (meta.sample_rate) parts.push((meta.sample_rate / 1000).toFixed(1) + ' kHz');
        return parts.join(' · ');
      }

      function renderNowPlaying(meta) {
        updateCover(meta);
        var trackKey = (meta.artist && meta.title)
          ? (meta.artist + ' - ' + meta.title).slice(0, 300)
          : null;
        setTrack(trackKey);
        npTitle.textContent = meta.title || 'Unknown title';
        npArtist.textContent = meta.artist || '';

        var metaLine = [meta.album, meta.date].filter(Boolean).join(' · ');
        var fmt = formatFormat(meta);
        npMeta.textContent = [metaLine, fmt].filter(Boolean).join(' · ');

        npBadges.textContent = '';
        BADGES.forEach(function (pair) {
          if (meta[pair[0]] === true) npBadges.appendChild(el('span', 'badge', pair[1]));
        });

        npHistory.textContent = '';
        for (var i = 1; i <= 5; i++) {
          var title = meta['prev_title_' + i];
          var artist = meta['prev_artist_' + i];
          if (!title && !artist) continue;
          var li = el('li', null, null);
          li.appendChild(el('span', 'h-title', title || 'Unknown title'));
          li.appendChild(el('span', 'h-artist', artist || ''));
          npHistory.appendChild(li);
        }
      }

      function fetchNowPlaying() {
        // Cache-bust so the browser never serves a stale snapshot.
        fetch(META_URL + '?t=' + Date.now(), { cache: 'no-store' })
          .then(function (res) {
            if (!res.ok) throw new Error('HTTP ' + res.status);
            return res.text();
          })
          .then(function (text) {
            renderNowPlaying(JSON.parse(text));
          })
          .catch(function () {
            // Keep the last good data on screen; the next poll will retry.
            if (npTitle.textContent === 'Waiting for track info…') {
              npTitle.textContent = 'Track info unavailable';
            }
          })
          .then(function () {
            setTimeout(fetchNowPlaying, META_POLL_MS);
          });
      }

      fetchNowPlaying();
      startHls();
    })();
