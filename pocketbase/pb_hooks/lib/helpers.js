/**
 * Pure, Goja-compatible backend helpers shared between PocketBase pb_hooks
 * and automated Node verification tests.
 */

function sanitizeText(val, maxLen) {
  const s = String(val === undefined || val === null ? "" : val).replace(/\r\n/g, "\n").trim();
  return maxLen && maxLen > 0 ? s.slice(0, maxLen) : s;
}

function isPrivateOrDisallowedHost(hostLower) {
  if (!hostLower) return true;
  if (
    hostLower === "localhost" ||
    hostLower === "localhost." ||
    hostLower === "0.0.0.0" ||
    hostLower === "::1" ||
    hostLower === "[::1]" ||
    hostLower.endsWith(".local") ||
    hostLower.endsWith(".internal") ||
    hostLower.endsWith(".localhost") ||
    hostLower === "metadata.google.internal"
  ) {
    return true;
  }

  // Strip IPv6 brackets if present
  const bare = hostLower.replace(/^\[|\]$/g, "");
  if (bare.indexOf(":") >= 0) {
    // Disallow raw IPv6 addresses (fc00::/7, fe80::/10, ::1, etc.)
    return true;
  }

  const ipv4Match = bare.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4Match) {
    const o1 = Number(ipv4Match[1]);
    const o2 = Number(ipv4Match[2]);
    if (
      o1 === 0 ||
      o1 === 10 ||
      o1 === 127 ||
      (o1 === 169 && o2 === 254) ||
      (o1 === 172 && o2 >= 16 && o2 <= 31) ||
      (o1 === 192 && o2 === 168) ||
      (o1 === 100 && o2 >= 64 && o2 <= 127)
    ) {
      return true;
    }
    // Block raw public IP literals for custom feed URLs too
    return true;
  }

  return hostLower.indexOf(".") < 0;
}

function isSafePublicHttpsUrl(rawUrl) {
  const s = sanitizeText(rawUrl, 1024);
  if (!s) return false;
  const m = s.match(/^https:\/\/([^/?#:]+)(?::(\d+))?(\/[^\s]*)?$/i);
  if (!m) return false;
  const host = m[1].toLowerCase();
  const port = m[2] ? Number(m[2]) : 443;
  if (port !== 443) return false;
  if (s.indexOf("@") >= 0 && s.indexOf("@") < s.indexOf("/", 8)) return false;
  return !isPrivateOrDisallowedHost(host);
}

function escapeIcsText(val) {
  return String(val || "")
    .replace(/\\/g, "\\\\")
    .replace(/\r\n|\r|\n/g, "\\n")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,");
}

function pad2(n) {
  return n < 10 ? "0" + String(n) : String(n);
}

function formatIcsUtc(dateInput) {
  const raw = String(dateInput || "").trim();
  const normalized = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}/.test(raw)
    ? raw.replace(" ", "T").replace(/\.\d+Z?$/, "") + "Z"
    : raw;
  const parsed = normalized ? new Date(normalized) : new Date();
  const d = Number.isNaN(parsed.getTime()) ? new Date() : parsed;
  return (
    String(d.getUTCFullYear()) +
    pad2(d.getUTCMonth() + 1) +
    pad2(d.getUTCDate()) +
    "T" +
    pad2(d.getUTCHours()) +
    pad2(d.getUTCMinutes()) +
    pad2(d.getUTCSeconds()) +
    "Z"
  );
}

function buildInterviewsIcs(interviews, calendarName) {
  const calTitle = escapeIcsText(calendarName || "ApplyFlow Interviews");
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//ApplyFlow//Career CRM Feed//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "X-WR-CALNAME:" + calTitle,
  ];
  const nowStamp = formatIcsUtc(new Date().toISOString());

  for (let i = 0; interviews && i < interviews.length; i++) {
    const iv = interviews[i];
    if (!iv || !iv.scheduledAt) continue;
    const startMs = Date.parse(
      /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}/.test(String(iv.scheduledAt))
        ? String(iv.scheduledAt).replace(" ", "T").replace(/\.\d+Z?$/, "") + "Z"
        : String(iv.scheduledAt)
    );
    if (Number.isNaN(startMs)) continue;
    const endMs = startMs + 60 * 60 * 1000;

    const summary =
      "Interview " +
      sanitizeText(iv.round || "Stage", 60) +
      " - " +
      sanitizeText(iv.company || "Company", 80) +
      (iv.position ? " (" + sanitizeText(iv.position, 60) + ")" : "");

    const descParts = [];
    if (iv.interviewType) descParts.push("Tahap: " + iv.interviewType);
    if (iv.interviewerName) descParts.push("Interviewer: " + iv.interviewerName);
    if (iv.meetingLink) descParts.push("Link: " + iv.meetingLink);
    if (iv.prepNotes) descParts.push("Catatan: " + sanitizeText(iv.prepNotes, 400));

    lines.push("BEGIN:VEVENT");
    lines.push("UID:applyflow-interview-" + sanitizeText(iv.id || i, 64) + "@applyflow.app");
    lines.push("DTSTAMP:" + nowStamp);
    lines.push("DTSTART:" + formatIcsUtc(new Date(startMs).toISOString()));
    lines.push("DTEND:" + formatIcsUtc(new Date(endMs).toISOString()));
    lines.push("SUMMARY:" + escapeIcsText(summary));
    if (iv.meetingPlatform || iv.meetingLink) {
      lines.push("LOCATION:" + escapeIcsText(iv.meetingLink || iv.meetingPlatform));
    }
    if (descParts.length > 0) {
      lines.push("DESCRIPTION:" + escapeIcsText(descParts.join("\n")));
    }
    lines.push("STATUS:CONFIRMED");
    lines.push("END:VEVENT");
  }

  lines.push("END:VCALENDAR");
  return lines.join("\r\n") + "\r\n";
}

function stripHtmlAndDecodeEntities(raw) {
  return String(raw || "")
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function extractXmlTag(block, tagName) {
  const re = new RegExp("<" + tagName + "(?:\\s[^>]*)?>([\\s\\S]*?)<\\/" + tagName + ">", "i");
  const m = block.match(re);
  return m ? stripHtmlAndDecodeEntities(m[1]) : "";
}

function inferWorkMode(text) {
  const lower = String(text || "").toLowerCase();
  if (lower.indexOf("remote") >= 0 || lower.indexOf("wfh") >= 0 || lower.indexOf("anywhere") >= 0) {
    return "Remote";
  }
  if (lower.indexOf("hybrid") >= 0) return "Hybrid";
  return "On-site";
}

function parseJobFeedPayload(rawBody, sourceName, sourceUrl, limit) {
  const maxItems = limit > 0 ? Math.min(limit, 30) : 15;
  const text = String(rawBody || "").trim();
  if (!text) return [];

  const vacancies = [];
  // 1. Try JSON feeds (Remotive `{ jobs: [...] }`, Arbeitnow `{ data: [...] }`, or array)
  if (text.charAt(0) === "{" || text.charAt(0) === "[") {
    try {
      const parsed = JSON.parse(text);
      const list = Array.isArray(parsed)
        ? parsed
        : Array.isArray(parsed.jobs)
        ? parsed.jobs
        : Array.isArray(parsed.data)
        ? parsed.data
        : [];
      for (let i = 0; i < list.length && vacancies.length < maxItems; i++) {
        const item = list[i];
        if (!item || typeof item !== "object") continue;
        const title = sanitizeText(item.title || item.position || "", 120);
        const company = sanitizeText(item.company_name || item.company || sourceName || "Employer", 100);
        const url = sanitizeText(item.url || sourceUrl || "", 500);
        if (!title || !/^https?:\/\//i.test(url)) continue;
        const desc = stripHtmlAndDecodeEntities(item.description || "").slice(0, 1200);
        const tags = Array.isArray(item.tags) ? item.tags.map((t) => sanitizeText(t, 40)).filter(Boolean).slice(0, 8) : [];
        const loc = sanitizeText(item.candidate_required_location || item.location || "Remote", 80);
        vacancies.push({
          id: sanitizeText("feed-" + (sourceName || "json").toLowerCase().replace(/[^a-z0-9]/g, "") + "-" + (item.id || item.slug || i), 64),
          title: title,
          company: company,
          location: loc || "Remote",
          workMode: item.remote === true ? "Remote" : inferWorkMode(title + " " + loc + " " + desc),
          platform: sourceName || "Feed RSS/API",
          url: url,
          skills: tags,
          description: desc || title,
          postedDate: sanitizeText(item.publication_date || item.created_at || new Date().toISOString(), 10).slice(0, 10),
        });
      }
      return vacancies;
    } catch (_) {}
  }

  // 2. Fallback: RSS <item> or Atom <entry> XML parser
  const blocks = text.match(/<(item|entry)\b[\s\S]*?<\/\1>/gi) || [];
  for (let i = 0; i < blocks.length && vacancies.length < maxItems; i++) {
    const b = blocks[i];
    const title = extractXmlTag(b, "title").slice(0, 120);
    let link = extractXmlTag(b, "link");
    if (!link) {
      const atomLink = b.match(/<link[^>]+href=["']([^"']+)["']/i);
      if (atomLink) link = atomLink[1].trim();
    }
    if (!title || !/^https?:\/\//i.test(link)) continue;
    const desc = (extractXmlTag(b, "description") || extractXmlTag(b, "summary") || extractXmlTag(b, "content")).slice(0, 1200);
    const pubDateRaw = extractXmlTag(b, "pubDate") || extractXmlTag(b, "updated") || extractXmlTag(b, "published");
    const pubDateMs = pubDateRaw ? Date.parse(pubDateRaw) : NaN;
    const postedDate = Number.isNaN(pubDateMs) ? new Date().toISOString().slice(0, 10) : new Date(pubDateMs).toISOString().slice(0, 10);

    let company = sanitizeText(sourceName || "Job Feed", 100);
    const colonSplit = title.match(/^([^:]{2,50}):\s+(.+)$/);
    const atSplit = title.match(/^(.+?)\s+at\s+([^|(-]{2,50})/i);
    let cleanTitle = title;
    if (colonSplit) {
      company = colonSplit[1].trim();
      cleanTitle = colonSplit[2].trim();
    } else if (atSplit) {
      cleanTitle = atSplit[1].trim();
      company = atSplit[2].trim();
    }

    vacancies.push({
      id: "feed-xml-" + String(i) + "-" + String(cleanTitle.length),
      title: cleanTitle,
      company: company,
      location: "Remote / Global",
      workMode: inferWorkMode(cleanTitle + " " + desc),
      platform: sourceName || "RSS Feed",
      url: link,
      skills: [],
      description: desc || cleanTitle,
      postedDate: postedDate,
    });
  }

  return vacancies;
}

function parseLlmJsonFromResponse(rawContent) {
  const s = String(rawContent || "").trim();
  if (!s) return null;
  const fenced = s.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : s;
  try {
    return JSON.parse(candidate);
  } catch (_) {
    const start = candidate.indexOf("{");
    const end = candidate.lastIndexOf("}");
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(candidate.slice(start, end + 1));
      } catch (_) {
        return null;
      }
    }
    return null;
  }
}

function buildDeterministicAiAssist(task, input, profileCtx) {
  const skills = Array.isArray(profileCtx && profileCtx.skills) ? profileCtx.skills : [];
  const headline = sanitizeText(profileCtx && profileCtx.headline, 120) || "Software Engineer";
  const experience = sanitizeText(profileCtx && profileCtx.experienceSummary, 500) || "pengalaman membangun sistem web terukur";
  const title = sanitizeText(input && input.title, 120) || "Software Engineer";
  const company = sanitizeText(input && input.company, 100) || "Perusahaan Target";
  const rawJd = sanitizeText(input && input.rawJd, 6000);
  const jdLower = rawJd.toLowerCase();

  const matchedSkills = skills.filter((sk) => jdLower.indexOf(String(sk).toLowerCase()) >= 0);
  const missingHints = [];
  ["typescript", "react", "go", "postgresql", "docker", "kubernetes", "aws", "python"].forEach((kw) => {
    if (jdLower.indexOf(kw) >= 0 && skills.map((s) => String(s).toLowerCase()).indexOf(kw) < 0) {
      missingHints.push(kw);
    }
  });

  if (task === "draft_cover_letter") {
    const skillHighlight = matchedSkills.length > 0 ? matchedSkills.slice(0, 5).join(", ") : skills.slice(0, 5).join(", ") || "pengembangan aplikasi produksi";
    return {
      subject: "Lamaran Posisi " + title + " - " + company,
      draft:
        "Yth. Tim Rekrutmen " + company + ",\n\n" +
        "Saya tertarik melamar untuk peran " + title + " di " + company + ". Sebagai " + headline + " dengan fokus pada " + skillHighlight + ", saya terbiasa menangani tantangan " + experience + ".\n\n" +
        (missingHints.length > 0
          ? "Catatan kesiapan: pastikan menyorot pengalaman terkait " + missingHints.slice(0, 3).join(", ") + " dengan bukti metrik terukur saat wawancara.\n\n"
          : "") +
        "Terima kasih atas waktu dan kesempatannya.\n\nHormat saya,",
      highlights: matchedSkills.slice(0, 6),
      gaps: missingHints.slice(0, 4),
    };
  }

  if (task === "star_coach") {
    const question = sanitizeText(input && input.question, 300) || "Ceritakan tantangan teknis tersulit yang pernah Anda selesaikan untuk peran " + title + ".";
    return {
      question: question,
      situation: "Pada proyek produksi sebelumnya (" + headline + "), tim menghadapi lonjakan beban trafik dan latensi tinggi di layanan inti.",
      task: "Memetakan bottleneck dan menurunkan waktu respons tanpa downtime bagi pengguna aktif.",
      action: "Melakukan profiling query & alur kerja dengan " + (matchedSkills.slice(0, 3).join(", ") || "tooling observability & caching") + " serta merilis perbaikan bertahap dengan test otomatis.",
      result: "Isi angka dampak terukur Anda di sini (mis. latensi turun X%, deployment lebih cepat Y%).",
      coachingTips: [
        "Ganti hasil placeholder dengan metrik nyata dari CV Anda.",
        "Jelaskan keputusan arsitektur spesifik dibanding sekadar menyebut tools.",
      ],
    };
  }

  const baseScore = Math.max(30, Math.min(95, 45 + matchedSkills.length * 10 - missingHints.length * 4));
  return {
    score: baseScore,
    summary: matchedSkills.length > 0
      ? "Cocok pada skill: " + matchedSkills.slice(0, 6).join(", ") + "."
      : "Belum ada irisan langsung dengan daftar skill profil saat ini.",
    matchedSkills: matchedSkills,
    gaps: missingHints,
    recommendations: missingHints.length > 0
      ? ["Tonjolkan proyek terkait " + missingHints.slice(0, 3).join(", ") + " di CV sebelum mengirim lamaran."]
      : ["Profil sudah relevan; tekankan metrik dampak terukur di ringkasan CV."],
  };
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    isSafePublicHttpsUrl: isSafePublicHttpsUrl,
    escapeIcsText: escapeIcsText,
    formatIcsUtc: formatIcsUtc,
    buildInterviewsIcs: buildInterviewsIcs,
    stripHtmlAndDecodeEntities: stripHtmlAndDecodeEntities,
    parseJobFeedPayload: parseJobFeedPayload,
    parseLlmJsonFromResponse: parseLlmJsonFromResponse,
    buildDeterministicAiAssist: buildDeterministicAiAssist,
  };
}
