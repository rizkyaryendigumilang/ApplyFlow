const helpers = require(
  (typeof __hooks !== "undefined" ? __hooks : ".") + "/lib/helpers.js"
);

const junctionUserScopedCollections = [
  "applications",
  "interviews",
  "cv_artifacts",
  "applyflow_drafts",
  "candidate_profiles",
  "job_leads",
  "gmail_connections",
  "application_events",
  "recruitment_notifications",
  "offers",
  "professional_contacts",
  "scraped_jobs",
  "team_members",
];

function junctionRefreshCvMetrics(dao, cvId, overrides) {
  if (!cvId) return;
  try {
    const artifact = dao.findRecordById("cv_artifacts", cvId);
    if (!artifact) return;
    const apps = dao.findRecordsByFilter("applications", "cvArtifact = {:id}", "", 0, 0, { id: cvId });
    let applicationCount = overrides && overrides.addStatus ? 1 : 0;
    let responseCount =
      overrides && overrides.addStatus && ["Screening", "Interview", "Offer"].indexOf(overrides.addStatus) >= 0
        ? 1
        : 0;
    let offerCount = overrides && overrides.addStatus === "Offer" ? 1 : 0;

    for (let i = 0; apps && i < apps.length; i++) {
      const record = apps[i];
      if (overrides && overrides.skipAppId && record.id === overrides.skipAppId) continue;
      const status =
        overrides && overrides.replaceAppId === record.id && overrides.replaceStatus
          ? overrides.replaceStatus
          : record.getString("status");
      applicationCount += 1;
      if (["Screening", "Interview", "Offer"].indexOf(status) >= 0) responseCount += 1;
      if (status === "Offer") offerCount += 1;
    }

    artifact.set("applications", applicationCount);
    artifact.set("responses", responseCount);
    artifact.set("offers", offerCount);
    dao.saveRecord(artifact);
  } catch (_) {}
}

const SHA256_K = [
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
];

function junctionRotr(val, bits) {
  return (val >>> bits) | (val << (32 - bits));
}

function junctionUtf8Bytes(str) {
  const out = [];
  for (let i = 0; i < str.length; i++) {
    let c = str.charCodeAt(i);
    if (c < 0x80) {
      out.push(c);
    } else if (c < 0x800) {
      out.push(0xc0 | (c >> 6), 0x80 | (c & 0x3f));
    } else if (c >= 0xd800 && c <= 0xdbff && i + 1 < str.length) {
      const next = str.charCodeAt(++i);
      c = 0x10000 + (((c - 0xd800) << 10) | (next - 0xdc00));
      out.push(
        0xf0 | (c >> 18),
        0x80 | ((c >> 12) & 0x3f),
        0x80 | ((c >> 6) & 0x3f),
        0x80 | (c & 0x3f)
      );
    } else {
      out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 0x3f), 0x80 | (c & 0x3f));
    }
  }
  return out;
}

function junctionBytesToUtf8(bytes) {
  let out = "";
  for (let i = 0; i < bytes.length; i++) {
    const b0 = bytes[i];
    if (b0 < 0x80) {
      out += String.fromCharCode(b0);
    } else if ((b0 & 0xe0) === 0xc0 && i + 1 < bytes.length) {
      const code = ((b0 & 0x1f) << 6) | (bytes[++i] & 0x3f);
      out += String.fromCharCode(code);
    } else if ((b0 & 0xf0) === 0xe0 && i + 2 < bytes.length) {
      const code = ((b0 & 0x0f) << 12) | ((bytes[++i] & 0x3f) << 6) | (bytes[++i] & 0x3f);
      out += String.fromCharCode(code);
    } else if ((b0 & 0xf8) === 0xf0 && i + 3 < bytes.length) {
      const cp =
        (((b0 & 0x07) << 18) |
          ((bytes[++i] & 0x3f) << 12) |
          ((bytes[++i] & 0x3f) << 6) |
          (bytes[++i] & 0x3f)) -
        0x10000;
      out += String.fromCharCode(0xd800 + (cp >> 10), 0xdc00 + (cp & 0x3ff));
    }
  }
  return out;
}

function junctionSha256Bytes(msgBytes) {
  const h = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
  const padded = msgBytes.slice();
  const bitLen = msgBytes.length * 8;
  padded.push(0x80);
  while ((padded.length + 8) % 64 !== 0) padded.push(0);
  const hi = Math.floor(bitLen / 0x100000000);
  const lo = bitLen >>> 0;
  padded.push((hi >>> 24) & 0xff, (hi >>> 16) & 0xff, (hi >>> 8) & 0xff, hi & 0xff);
  padded.push((lo >>> 24) & 0xff, (lo >>> 16) & 0xff, (lo >>> 8) & 0xff, lo & 0xff);
  const w = new Array(64);
  for (let off = 0; off < padded.length; off += 64) {
    for (let i = 0; i < 16; i++) {
      w[i] =
        ((padded[off + i * 4] << 24) |
          (padded[off + i * 4 + 1] << 16) |
          (padded[off + i * 4 + 2] << 8) |
          padded[off + i * 4 + 3]) >>>
        0;
    }
    for (let i = 16; i < 64; i++) {
      const s0 = junctionRotr(w[i - 15], 7) ^ junctionRotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = junctionRotr(w[i - 2], 17) ^ junctionRotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }
    let a = h[0], b = h[1], c = h[2], d = h[3], ev = h[4], f = h[5], g = h[6], hh = h[7];
    for (let i = 0; i < 64; i++) {
      const S1 = junctionRotr(ev, 6) ^ junctionRotr(ev, 11) ^ junctionRotr(ev, 25);
      const ch = (ev & f) ^ (~ev & g);
      const temp1 = (hh + S1 + ch + SHA256_K[i] + w[i]) >>> 0;
      const S0 = junctionRotr(a, 2) ^ junctionRotr(a, 13) ^ junctionRotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;
      hh = g; g = f; f = ev; ev = (d + temp1) >>> 0; d = c; c = b; b = a; a = (temp1 + temp2) >>> 0;
    }
    h[0] = (h[0] + a) >>> 0; h[1] = (h[1] + b) >>> 0; h[2] = (h[2] + c) >>> 0; h[3] = (h[3] + d) >>> 0;
    h[4] = (h[4] + ev) >>> 0; h[5] = (h[5] + f) >>> 0; h[6] = (h[6] + g) >>> 0; h[7] = (h[7] + hh) >>> 0;
  }
  const out = [];
  for (let i = 0; i < 8; i++) {
    out.push((h[i] >>> 24) & 0xff, (h[i] >>> 16) & 0xff, (h[i] >>> 8) & 0xff, h[i] & 0xff);
  }
  return out;
}

function junctionHmacSha256Hex(msgBytes, keyBytes) {
  const bk = keyBytes.length > 64 ? junctionSha256Bytes(keyBytes) : keyBytes.slice();
  while (bk.length < 64) bk.push(0);
  const oPad = bk.map((b) => b ^ 0x5c);
  const iPad = bk.map((b) => b ^ 0x36);
  const inner = junctionSha256Bytes(iPad.concat(msgBytes));
  return junctionSha256Bytes(oPad.concat(inner))
    .map((b) => ("0" + (b & 0xff).toString(16)).slice(-2))
    .join("");
}

function junctionBase64UrlEncode(str) {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
  const bytes = junctionUtf8Bytes(str);
  let out = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i];
    const hasB1 = i + 1 < bytes.length;
    const hasB2 = i + 2 < bytes.length;
    const b1 = hasB1 ? bytes[i + 1] : 0;
    const b2 = hasB2 ? bytes[i + 2] : 0;
    const triple = (b0 << 16) | (b1 << 8) | b2;
    out += chars[(triple >> 18) & 63];
    out += chars[(triple >> 12) & 63];
    if (hasB1) out += chars[(triple >> 6) & 63];
    if (hasB2) out += chars[triple & 63];
  }
  return out;
}

function junctionBase64UrlDecode(b64u) {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
  const clean = String(b64u || "").replace(/=+$/, "");
  const bytes = [];
  for (let i = 0; i < clean.length; i += 4) {
    const c0 = chars.indexOf(clean[i]);
    const c1 = chars.indexOf(clean[i + 1]);
    const c2 = i + 2 < clean.length ? chars.indexOf(clean[i + 2]) : -1;
    const c3 = i + 3 < clean.length ? chars.indexOf(clean[i + 3]) : -1;
    if (c0 < 0 || c1 < 0) return "";
    const n = (c0 << 18) | (c1 << 12) | ((c2 >= 0 ? c2 : 0) << 6) | (c3 >= 0 ? c3 : 0);
    bytes.push((n >> 16) & 0xff);
    if (c2 >= 0) bytes.push((n >> 8) & 0xff);
    if (c3 >= 0) bytes.push(n & 0xff);
  }
  return junctionBytesToUtf8(bytes);
}

function junctionEscapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function junctionGetActor(e) {
  const ctx = e && e.httpContext ? e.httpContext : e;
  if (!ctx) {
    return { isAdmin: false, authRecord: null };
  }
  try {
    const info = $apis.requestInfo(ctx);
    return {
      isAdmin: Boolean(info && info.admin),
      authRecord: (info && info.authRecord) || null,
    };
  } catch (_) {
    return { isAdmin: false, authRecord: null };
  }
}

function junctionGetEncryptionKey() {
  const rawKey = ($os.getenv("ENCRYPTION_KEY") || "").trim();
  const isPlaceholder = rawKey === "replace_with_64_char_random_hex_from_openssl_rand_hex_32";
  if (rawKey && !isPlaceholder) {
    return $security.sha256(rawKey).slice(0, 32);
  }

  const env = ($os.getenv("PB_ENV") || $os.getenv("NODE_ENV") || "").toLowerCase();
  if (env === "production" || env === "prod") {
    throw new Error("FATAL [SECURITY]: ENCRYPTION_KEY environment variable is mandatory in production.");
  }

  if (!globalThis.__junctionWarnedNoKey) {
    console.log("[SECURITY WARNING] No ENCRYPTION_KEY configured. Running with local development key. Set ENCRYPTION_KEY in production.");
    globalThis.__junctionWarnedNoKey = true;
  }
  return $security.sha256("junction-dev-local-secret-do-not-use-in-production").slice(0, 32);
}

function junctionEncryptToken(token) {
  if (!token || token.startsWith("enc:")) return token;
  return "enc:" + $security.encrypt(token, junctionGetEncryptionKey());
}

function junctionDecryptToken(stored) {
  if (!stored) return "";
  if (stored.startsWith("enc:")) {
    try {
      return $security.decrypt(stored.slice(4), junctionGetEncryptionKey());
    } catch (_) {
      return "";
    }
  }
  return stored;
}

function junctionMaskUserSecrets(record) {
  if (!record) return;
  const tg = record.getString("telegramBotToken");
  record.set("telegramBotToken", tg ? "[CONFIGURED]" : "");
  const cal = record.getString("calendarFeedToken");
  record.set("calendarFeedToken", cal ? "[CONFIGURED]" : "");
}

function junctionMaskGmailSecrets(record) {
  if (!record) return;
  record.set("accessToken", "");
  record.set("refreshToken", "");
}

function junctionForEachRecordPaged(dao, collectionName, baseFilter, batchSize, baseParams, handler) {
  let cursorId = "";
  const pageSize = batchSize > 0 ? batchSize : 50;
  for (let page = 0; page < 500; page++) {
    const params = Object.assign({}, baseParams || {}, { __cursorId: cursorId });
    const filter = baseFilter ? "(" + baseFilter + ") && id > {:__cursorId}" : "id > {:__cursorId}";
    const rows = dao.findRecordsByFilter(collectionName, filter, "id", pageSize, 0, params);
    if (!rows || rows.length === 0) break;
    for (let i = 0; i < rows.length; i++) {
      if (rows[i]) handler(rows[i]);
    }
    const nextCursor = rows[rows.length - 1].id;
    if (!nextCursor || nextCursor === cursorId || rows.length < pageSize) break;
    cursorId = nextCursor;
  }
}

function junctionParseRecruitmentEmail(subject, snippet, fromHeader) {
  const cleanSubject = String(subject || "").trim().slice(0, 500);
  const cleanSnippet = String(snippet || "").trim().slice(0, 1500);
  const fromLower = String(fromHeader || "").toLowerCase();
  const combined = (cleanSubject + "\n" + cleanSnippet).slice(0, 4000);

  let platform = "email";
  if (fromLower.includes("jobstreet") || /jobstreet/i.test(combined)) platform = "jobstreet";
  else if (fromLower.includes("linkedin") || /linkedin/i.test(combined)) platform = "linkedin";
  else if (fromLower.includes("glints") || /glints/i.test(combined)) platform = "glints";
  else if (fromLower.includes("indeed") || /indeed/i.test(combined)) platform = "indeed";
  else if (fromLower.includes("kalibrr") || /kalibrr/i.test(combined)) platform = "kalibrr";

  let m = cleanSubject.match(/^(?:.*?(?:subject|subjek):\s*)?(.*?)\s+telah\s+melihat\s+lamaranmu\s+untuk\s+(.*?)$/i);
  if (m) {
    return { platform, company: m[1].trim(), position: m[2].trim(), eventType: "employer_viewed", confidence: 95 };
  }

  m = cleanSubject.match(/^(?:.*?(?:subject|subjek):\s*)?(.*?)\s+viewed\s+your\s+application\s+for\s+(.*?)$/i);
  if (m) {
    return { platform, company: m[1].trim(), position: m[2].trim(), eventType: "employer_viewed", confidence: 95 };
  }

  m = cleanSubject.match(/application\s+for\s+(.*?)\s+at\s+(.*?)\s+(?:was|has\s+been)\s+viewed/i);
  if (m) {
    return { platform, company: m[2].trim(), position: m[1].trim(), eventType: "employer_viewed", confidence: 95 };
  }

  m =
    cleanSubject.match(/undangan\s+(?:interview|wawancara).*?di\s+(.*?)\s+untuk\s+(.*?)$/i) ||
    cleanSubject.match(/(?:interview\s+invitation|undangan\s+interview)\s*[-:]?\s*(.*?)\s*[-–]\s*(.*?)$/i);
  if (m) {
    return { platform, company: m[1].trim(), position: m[2].trim(), eventType: "interview_invited", confidence: 90 };
  }

  m = cleanSubject.match(
    /(?:lamaranmu\s+untuk\s+(.*?)\s+di\s+(.*?)\s+berhasil\s+dikirim|application\s+received\s+for\s+(.*?)\s+at\s+(.*?))$/i
  );
  if (m) {
    return {
      platform,
      company: (m[2] || m[4]).trim(),
      position: (m[1] || m[3]).trim(),
      eventType: "application_submitted",
      confidence: 90,
    };
  }

  let eventType = "recruiter_contacted";
  if (/interview|wawancara/i.test(combined)) eventType = "interview_invited";
  else if (/tidak\s*lolos|regret\s*to\s*inform|unsuccessful|rejected/i.test(combined)) eventType = "rejection_received";
  else if (/offer\s+letter|offering|penawaran\s+kerja/i.test(combined)) eventType = "offer_received";
  else if (/viewed|dilihat|melihat\s+lamaran/i.test(combined)) eventType = "employer_viewed";
  else if (/screening|psikotes|assessment|technical\s+test/i.test(combined)) eventType = "assessment_received";

  let company = "";
  let position = "";
  const atMatch = cleanSubject.match(/(?:for|untuk)\s+(.*?)\s+(?:at|di)\s+(.*?)$/i);
  if (atMatch) {
    position = atMatch[1].trim().slice(0, 120);
    company = atMatch[2].trim().slice(0, 120);
  }
  if (!company) {
    const dashParts = cleanSubject.split(/\s+[-|]\s+/).map((s) => s.trim()).filter(Boolean);
    if (dashParts.length >= 2) {
      company = dashParts[0].slice(0, 120);
      position = dashParts[1].slice(0, 120);
    }
  }
  const usedFallback = !company || !position;
  if (!company) company = platform !== "email" ? platform.toUpperCase() + " Alert" : "Recruitment Email";
  if (!position) position = cleanSubject.slice(0, 120) || "Posisi Rekrutmen";

  return { platform, company, position, eventType, confidence: 65, usedFallback };
}

function junctionRefreshGmailAccessToken(dao, conn) {
  const existingAccess = junctionDecryptToken(conn.getString("accessToken"));
  const expiryStr = (conn.getString("tokenExpiry") || "").trim();
  const normalizedExpiry = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}/.test(expiryStr)
    ? expiryStr.replace(" ", "T").replace(/\.\d+Z?$/, "") + "Z"
    : expiryStr;
  const expiryMs = normalizedExpiry ? Date.parse(normalizedExpiry) : NaN;
  const isExpired = !Number.isNaN(expiryMs) && expiryMs <= Date.now() + 60000;
  if (existingAccess && !isExpired) {
    return existingAccess;
  }

  const refreshToken = junctionDecryptToken(conn.getString("refreshToken"));
  const clientId = $os.getenv("GOOGLE_OAUTH_CLIENT_ID");
  const clientSecret = $os.getenv("GOOGLE_OAUTH_CLIENT_SECRET");
  if (!refreshToken || !clientId || !clientSecret) {
    return existingAccess;
  }

  try {
    const formBody =
      "client_id=" + encodeURIComponent(clientId) +
      "&client_secret=" + encodeURIComponent(clientSecret) +
      "&refresh_token=" + encodeURIComponent(refreshToken) +
      "&grant_type=refresh_token";
    const res = $http.send({
      method: "POST",
      url: "https://oauth2.googleapis.com/token",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: formBody,
      timeout: 15,
    });
    if (res.statusCode >= 200 && res.statusCode < 300 && res.json && res.json.access_token) {
      const nextAccess = String(res.json.access_token);
      const expiresIn = Number(res.json.expires_in || 3500);
      conn.set("accessToken", junctionEncryptToken(nextAccess));
      conn.set("tokenExpiry", new Date(Date.now() + expiresIn * 1000).toISOString());
      dao.saveRecord(conn);
      return nextAccess;
    }
  } catch (err) {
    console.log("gmail-token-refresh-error", String(err));
  }
  return existingAccess;
}

function junctionSyncGmailConnection(dao, conn) {
  const ownerId = conn.getString("owner");
  const accessToken = junctionRefreshGmailAccessToken(dao, conn);
  if (!accessToken) {
    return { syncedCount: 0, matchedCount: 0, createdCount: 0, skippedReason: "missing_access_token" };
  }

  const query = encodeURIComponent(
    "from:(jobstreet OR linkedin OR glints OR indeed OR kalibrr OR greenhouse OR lever) newer_than:14d"
  );
  const listRes = $http.send({
    method: "GET",
    url: "https://gmail.googleapis.com/gmail/v1/users/me/messages?q=" + query + "&maxResults=15",
    headers: { Authorization: "Bearer " + accessToken },
    timeout: 20,
  });

  if (listRes.statusCode === 401 || listRes.statusCode === 403) {
    conn.set("syncStatus", "failed");
    dao.saveRecord(conn);
    throw new BadRequestError(
      "Gmail OAuth token kedaluwarsa atau kurang izin gmail.readonly (HTTP " +
        listRes.statusCode +
        "). Silakan hubungkan ulang Gmail."
    );
  }
  if (listRes.statusCode < 200 || listRes.statusCode >= 300) {
    throw new BadRequestError("Gmail API error HTTP " + listRes.statusCode);
  }

  const messages = listRes.json && Array.isArray(listRes.json.messages) ? listRes.json.messages : [];
  const autoCreate = conn.getBool("autoCreateApplication");
  const userApps = dao.findRecordsByFilter("applications", "owner = {:owner}", "-updated", 200, 0, {
    owner: ownerId,
  });
  const notifsCol = dao.findCollectionByNameOrId("recruitment_notifications");
  const eventsCol = dao.findCollectionByNameOrId("application_events");
  const appsCol = dao.findCollectionByNameOrId("applications");

  let syncedCount = 0;
  let matchedCount = 0;
  let createdCount = 0;
  let latestId = conn.getString("lastHistoryId");

  messages.forEach((m) => {
    if (!m || !m.id) return;
    const msgId = String(m.id);
    const exists = dao.findRecordsByFilter(
      "recruitment_notifications",
      "owner = {:owner} && gmailMessageId = {:msgId}",
      "",
      1,
      0,
      { owner: ownerId, msgId: msgId }
    );
    if (exists.length > 0) return;

    const msgRes = $http.send({
      method: "GET",
      url:
        "https://gmail.googleapis.com/gmail/v1/users/me/messages/" +
        encodeURIComponent(msgId) +
        "?format=metadata&metadataHeaders=Subject&metadataHeaders=From&metadataHeaders=Date",
      headers: { Authorization: "Bearer " + accessToken },
      timeout: 15,
    });
    if (msgRes.statusCode < 200 || msgRes.statusCode >= 300 || !msgRes.json) return;

    const payloadHeaders =
      msgRes.json.payload && Array.isArray(msgRes.json.payload.headers) ? msgRes.json.payload.headers : [];
    const headerMap = {};
    payloadHeaders.forEach((hdr) => {
      if (hdr && hdr.name) headerMap[String(hdr.name).toLowerCase()] = String(hdr.value || "");
    });
    const subject = headerMap["subject"] || "";
    const fromHeader = headerMap["from"] || "";
    const snippet = String(msgRes.json.snippet || "").slice(0, 500);
    if (!subject && !snippet) return;

    const parsed = junctionParseRecruitmentEmail(subject, snippet, fromHeader);
    const normComp = parsed.company.toLowerCase().replace(/^(pt|cv)\b\s*/i, "").trim();
    const normPos = parsed.position.toLowerCase().trim();

    let matchedApp = null;
    if (!parsed.usedFallback && normComp.length >= 2 && normPos.length >= 2) {
      for (let i = 0; i < userApps.length; i++) {
        const a = userApps[i];
        const ac = a.getString("company").toLowerCase().replace(/^(pt|cv)\b\s*/i, "").trim();
        const ap = a.getString("position").toLowerCase().trim();
        if (ac && ap && (ac.includes(normComp) || normComp.includes(ac)) && (ap.includes(normPos) || normPos.includes(ap))) {
          matchedApp = a;
          break;
        }
      }
    }

    let matchStatus = matchedApp ? "matched" : "unmatched";
    let matchedAppId = matchedApp ? matchedApp.id : "";
    let createdApp = null;
    let deltaMatched = matchedApp ? 1 : 0;
    let deltaCreated = 0;

    dao.runInTransaction((txDao) => {
      if (!matchedApp && autoCreate && parsed.confidence >= 80) {
        const newApp = new Record(appsCol);
        newApp.set("owner", ownerId);
        newApp.set("company", parsed.company.slice(0, 120));
        newApp.set("position", parsed.position.slice(0, 160));
        newApp.set("location", "");
        newApp.set("type", "In-house");
        newApp.set("mode", "Hybrid");
        newApp.set("salaryMin", 0);
        newApp.set("salaryMax", 0);
        newApp.set("salaryPeriod", "monthly");
        newApp.set(
          "status",
          parsed.eventType === "interview_invited"
            ? "Interview"
            : parsed.eventType === "employer_viewed"
            ? "Viewed"
            : "Applied"
        );
        newApp.set("sentAt", new Date().toISOString().slice(0, 10));
        newApp.set(
          "jobSource",
          parsed.platform === "jobstreet" ? "JobStreet" : parsed.platform === "linkedin" ? "LinkedIn" : "Other"
        );
        newApp.set("applicationMethod", "Email");
        newApp.set("autoCreated", true);
        newApp.set("needsReview", true);
        newApp.set("notes", "Auto-synced from Gmail: " + subject.slice(0, 200));
        txDao.saveRecord(newApp);
        createdApp = newApp;
        matchedAppId = newApp.id;
        matchStatus = "auto_created";
        deltaCreated = 1;
      }

      const targetApp = createdApp || matchedApp;
      if (matchedAppId) {
        const ev = new Record(eventsCol);
        ev.set("owner", ownerId);
        ev.set("application", matchedAppId);
        ev.set("eventType", parsed.eventType);
        ev.set("eventAt", new Date().toISOString());
        ev.set("receivedAt", new Date().toISOString());
        ev.set("sourcePlatform", parsed.platform);
        ev.set("gmailMessageId", msgId);
        ev.set("gmailThreadId", String(msgRes.json.threadId || ""));
        ev.set("rawSubject", subject.slice(0, 240));
        ev.set("evidenceSnippet", snippet);
        txDao.saveRecord(ev);

        if (targetApp) {
          const rank = { Wishlist: 0, Applied: 1, Viewed: 2, Screening: 3, Interview: 4, Offer: 5 };
          const curStatus = targetApp.getString("status");
          const curRank = rank[curStatus] !== undefined ? rank[curStatus] : -1;
          let nextStatus = null;
          if (parsed.eventType === "employer_viewed" && curRank <= 1) nextStatus = "Viewed";
          else if (
            (parsed.eventType === "recruiter_contacted" ||
              parsed.eventType === "screening_started" ||
              parsed.eventType === "assessment_received") &&
            curRank < 3
          ) {
            nextStatus = "Screening";
          } else if (parsed.eventType === "interview_invited" && curRank < 4) nextStatus = "Interview";
          else if (parsed.eventType === "offer_received") nextStatus = "Offer";
          else if (parsed.eventType === "rejection_received" && curStatus !== "Offer") nextStatus = "Rejected";
          if (nextStatus && nextStatus !== curStatus) {
            targetApp.set("status", nextStatus);
            txDao.saveRecord(targetApp);
          }
        }
      }

      const notif = new Record(notifsCol);
      notif.set("owner", ownerId);
      notif.set("gmailMessageId", msgId);
      notif.set("platform", parsed.platform);
      notif.set("extractedCompany", parsed.company);
      notif.set("extractedPosition", parsed.position);
      notif.set("extractedEventType", parsed.eventType);
      notif.set("rawSubject", subject.slice(0, 240));
      notif.set("evidenceSnippet", snippet || subject);
      notif.set("matchStatus", matchStatus);
      if (matchedAppId) notif.set("matchedApplication", matchedAppId);
      notif.set("confidence", parsed.confidence);
      notif.set("isRead", false);
      txDao.saveRecord(notif);
    });

    if (createdApp) userApps.unshift(createdApp);
    matchedCount += deltaMatched;
    createdCount += deltaCreated;
    syncedCount += 1;
    latestId = msgId;
  });

  conn.set("syncStatus", "idle");
  conn.set("lastSyncedAt", new Date().toISOString());
  if (latestId) conn.set("lastHistoryId", latestId);
  dao.saveRecord(conn);

  return { syncedCount, matchedCount, createdCount };
}

function junctionResolveBackendBaseUrl(e, bodyBaseUrl) {
  const envUrl = ($os.getenv("PUBLIC_PB_URL") || "").trim().replace(/\/+$/, "");
  if (envUrl) return envUrl;

  const candidate = String(bodyBaseUrl || "").trim().replace(/\/+$/, "");
  if (candidate && /^https?:\/\/[a-zA-Z0-9.-]+(:\d+)?(\/[a-zA-Z0-9._~/-]*)?$/.test(candidate)) {
    return candidate;
  }

  const req = e && typeof e.request === "function" ? e.request() : null;
  const protoHeader = req && req.header ? String(req.header.get("X-Forwarded-Proto") || "") : "";
  const hostHeader = req && req.header ? String(req.header.get("X-Forwarded-Host") || req.host || "") : "";
  const proto = protoHeader || (e && typeof e.scheme === "function" ? e.scheme() : "http") || "http";
  return hostHeader ? proto + "://" + hostHeader : "http://127.0.0.1:8090";
}

function junctionResolvePublicAppUrl() {
  const envUrl = ($os.getenv("PUBLIC_APP_URL") || $os.getenv("APP_URL") || "").trim().replace(/\/+$/, "");
  if (envUrl) return envUrl;
  const settings = $app.settings();
  const appUrl =
    settings && settings.meta && settings.meta.appUrl
      ? String(settings.meta.appUrl).trim().replace(/\/+$/, "")
      : "";
  return appUrl || "http://127.0.0.1:4173";
}

function junctionSignGmailState(payloadObj) {
  const encoded = junctionBase64UrlEncode(JSON.stringify(payloadObj));
  const sig = junctionHmacSha256Hex(
    junctionUtf8Bytes(encoded),
    junctionUtf8Bytes(junctionGetEncryptionKey())
  );
  return encoded + "." + sig;
}

function junctionVerifyGmailState(stateStr) {
  const parts = String(stateStr || "").split(".");
  if (parts.length !== 2 || !parts[0] || !parts[1]) return null;
  const expectedSig = junctionHmacSha256Hex(
    junctionUtf8Bytes(parts[0]),
    junctionUtf8Bytes(junctionGetEncryptionKey())
  );
  if (!$security.equal(expectedSig, parts[1].toLowerCase())) return null;
  try {
    const parsed = JSON.parse(junctionBase64UrlDecode(parts[0]));
    if (!parsed || !parsed.uid || !parsed.exp || Number(parsed.exp) < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return parsed;
  } catch (_) {
    return null;
  }
}

function junctionCallServerLlm(systemPrompt, userPrompt) {
  const apiKey = ($os.getenv("LLM_API_KEY") || "").trim();
  if (!apiKey) return null;
  const apiUrl = ($os.getenv("LLM_API_URL") || "").trim() || "https://api.openai.com/v1/chat/completions";
  const model = ($os.getenv("LLM_MODEL") || "").trim() || "gpt-4o-mini";
  try {
    const res = $http.send({
      method: "POST",
      url: apiUrl,
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + apiKey,
      },
      body: JSON.stringify({
        model: model,
        temperature: 0.2,
        max_tokens: 800,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
      }),
      timeout: 20,
    });
    if (res.statusCode < 200 || res.statusCode >= 300 || !res.json) return null;
    const msg =
      res.json.choices &&
      res.json.choices[0] &&
      res.json.choices[0].message &&
      res.json.choices[0].message.content;
    const parsed = helpers.parseLlmJsonFromResponse(msg);
    if (!parsed || typeof parsed !== "object") return null;
    return { model: model, data: parsed };
  } catch (err) {
    console.log("llm-assist-error", String(err));
    return null;
  }
}

module.exports = {
  helpers: helpers,
  junctionUserScopedCollections: junctionUserScopedCollections,
  junctionRefreshCvMetrics: junctionRefreshCvMetrics,
  junctionUtf8Bytes: junctionUtf8Bytes,
  junctionBytesToUtf8: junctionBytesToUtf8,
  junctionSha256Bytes: junctionSha256Bytes,
  junctionHmacSha256Hex: junctionHmacSha256Hex,
  junctionBase64UrlEncode: junctionBase64UrlEncode,
  junctionBase64UrlDecode: junctionBase64UrlDecode,
  junctionEscapeHtml: junctionEscapeHtml,
  junctionGetActor: junctionGetActor,
  junctionGetEncryptionKey: junctionGetEncryptionKey,
  junctionEncryptToken: junctionEncryptToken,
  junctionDecryptToken: junctionDecryptToken,
  junctionMaskUserSecrets: junctionMaskUserSecrets,
  junctionMaskGmailSecrets: junctionMaskGmailSecrets,
  junctionForEachRecordPaged: junctionForEachRecordPaged,
  junctionParseRecruitmentEmail: junctionParseRecruitmentEmail,
  junctionRefreshGmailAccessToken: junctionRefreshGmailAccessToken,
  junctionSyncGmailConnection: junctionSyncGmailConnection,
  junctionResolveBackendBaseUrl: junctionResolveBackendBaseUrl,
  junctionResolvePublicAppUrl: junctionResolvePublicAppUrl,
  junctionSignGmailState: junctionSignGmailState,
  junctionVerifyGmailState: junctionVerifyGmailState,
  junctionCallServerLlm: junctionCallServerLlm,
};
