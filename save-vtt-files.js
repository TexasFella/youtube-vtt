// Reads the transcript that YouTube shows beside a video. The caption links in
// the page data (captionTracks[].baseUrl) now return empty bodies, so this opens
// the transcript panel and reads its rows. It runs inside the page: pasted in the
// console, through the CLI, or through any remote browser's page.evaluate().

async function getTranscript(options) {
  var timeout = (options && options.timeout) || 20000;
  var deadline = Date.now() + timeout;
  var urlId = new URL(location.href).searchParams.get('v');

  function sleep(ms) {
    return new Promise(function(resolve) {
      setTimeout(resolve, ms);
    });
  }

  function fail(code, message) {
    return { ok: false, code: code, error: message };
  }

  function toSeconds(stamp) {
    return stamp
      .trim()
      .split(':')
      .reduce(function(total, part) {
        return total * 60 + Number(part);
      }, 0);
  }

  function readRows() {
    // The first selector is the current layout, the second is the older one.
    var layouts = [
      ['transcript-segment-view-model', '[class*="SegmentViewModelTimestamp"]', '[role="text"]'],
      ['ytd-transcript-segment-renderer', '.segment-timestamp', '.segment-text']
    ];
    for (var i = 0; i < layouts.length; i++) {
      var rows = Array.from(document.querySelectorAll(layouts[i][0]));
      var parsed = rows
        .map(function(row) {
          var stamp = row.querySelector(layouts[i][1]);
          var text = row.querySelector(layouts[i][2]);
          return stamp && text
            ? { start: toSeconds(stamp.textContent), text: text.textContent.trim() }
            : null;
        })
        .filter(function(row) {
          return row && row.text && !isNaN(row.start);
        });
      if (parsed.length) return parsed;
    }
    return [];
  }

  function openPanel() {
    var button =
      document.querySelector('ytd-video-description-transcript-section-renderer button') ||
      Array.from(document.querySelectorAll('button')).find(function(b) {
        return /show transcript/i.test(b.innerText + ' ' + b.getAttribute('aria-label'));
      });
    if (button) button.click();
    return Boolean(button);
  }

  var response = null;
  var begun = Date.now();
  var pageDataVisible = true;
  while (Date.now() < deadline) {
    var player = document.querySelector('#movie_player');
    var candidate = player && player.getPlayerResponse && player.getPlayerResponse();
    if (!candidate) candidate = window.ytInitialPlayerResponse;
    if (candidate && candidate.playabilityStatus) {
      var id = candidate.videoDetails && candidate.videoDetails.videoId;
      if (!urlId || !id || id === urlId) {
        response = candidate;
        break;
      }
    }
    // Some remote browsers hide the page's own variables from scripts. The
    // transcript panel is still readable there.
    if (!candidate && Date.now() - begun > 5000 && document.querySelector('ytd-watch-metadata')) {
      pageDataVisible = false;
      response = { playabilityStatus: { status: 'OK' } };
      break;
    }
    await sleep(250);
  }
  if (!response) return fail('NO_PLAYER', 'The YouTube player did not load');

  var status = response.playabilityStatus;
  if (status.status !== 'OK') {
    return fail(status.status, status.reason || 'Video is not playable');
  }
  var renderer = response.captions && response.captions.playerCaptionsTracklistRenderer;
  var tracks = (renderer && renderer.captionTracks) || [];
  if (pageDataVisible && !tracks.length) return fail('NO_CAPTIONS', 'This video has no captions');

  var rows = [];
  var previousCount = -1;
  var clickedAt = 0;
  while (Date.now() < deadline) {
    rows = readRows();
    if (rows.length && rows.length === previousCount) break;
    previousCount = rows.length;
    if (!rows.length && Date.now() - clickedAt > 4000 && openPanel()) {
      clickedAt = Date.now();
    }
    await sleep(500);
  }
  if (!rows.length) {
    return fail(
      'NO_PANEL',
      clickedAt ? 'The transcript panel stayed empty' : 'No "Show transcript" button found'
    );
  }

  var details = response.videoDetails || {};
  var micro =
    (response.microformat && response.microformat.playerMicroformatRenderer) || {};
  return {
    ok: true,
    id: details.videoId || urlId,
    title: details.title || document.title.replace(/ - YouTube$/, ''),
    channel: details.author || '',
    duration: Number(details.lengthSeconds) || null,
    uploadDate: (micro.publishDate || micro.uploadDate || '').slice(0, 10),
    tracks: tracks.map(function(t) {
      return { languageCode: t.languageCode, automatic: t.kind === 'asr' };
    }),
    segments: rows
  };
}

function toVtt(transcript) {
  function pad(number, width) {
    return String(number).padStart(width, '0');
  }
  function stamp(seconds) {
    return (
      pad(Math.floor(seconds / 3600), 2) + ':' +
      pad(Math.floor(seconds / 60) % 60, 2) + ':' +
      pad(Math.floor(seconds) % 60, 2) + '.000'
    );
  }
  var segments = transcript.segments;
  var cues = segments.map(function(segment, index) {
    var next = segments[index + 1];
    var end = next ? next.start : Math.max(transcript.duration || 0, segment.start + 5);
    // Panel times are whole seconds, so two rows can share one.
    end = Math.max(end, segment.start + 1);
    var text = segment.text
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
    return index + 1 + '\n' + stamp(segment.start) + ' --> ' + stamp(end) + '\n' + text + '\n';
  });
  return (
    'WEBVTT\n\nNOTE generated by youtube-vtt https://github.com/benwiley4000/youtube-vtt\n\n' +
    cues.join('\n')
  );
}

// Browser console entry point.
async function saveVttFiles() {
  var transcript = await getTranscript();
  if (!transcript.ok) {
    console.warn(transcript.error);
    return;
  }
  var link = document.createElement('a');
  link.href = 'data:text/plain;charset=utf-8,' + encodeURIComponent(toVtt(transcript));
  link.download = transcript.title + '.vtt';
  link.click();
}
