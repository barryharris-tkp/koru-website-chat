import knowledge from "./knowledge.json" with { type: "json" };

const brand = { forest: "#0F5B43", night: "#071E16", ink: "#10271E", moss: "#3F5A4D", mint: "#EEF4EE", cream: "#FBF1DF" };
const site = "https://thekoruproject.com";
const sections = {
  snapshot: {
    body: "Get a first look at where the aid setup is most likely to cause trouble. Leave with ranked findings, supporting evidence, a walkthrough, and a plan for what to fix first.",
    next: "Bring one process that keeps causing trouble, such as packaging, verification, or disbursement.",
  },
  aid: {
    body: "Review, fix, and document your aid system. A full review can cover all seven aid areas and give your team a ranked gap list, a test checklist, and a plan it can follow.",
    next: "Bring the system name and one configuration issue, workflow, or upgrade your team wants to address.",
  },
  strategy: {
    body: "Set data, access, and approval rules first. Map the work, rank opportunities by value and risk, and choose a workflow your team can test safely.",
    next: "Bring one workflow where your team is considering AI and what you’d like to improve.",
  },
  training: {
    body: "Help staff understand their own system and policies, and use AI safely for tasks such as drafting and summarizing. Your team keeps the training materials.",
    next: "Bring one task your team needs help with and tell us who would use the training.",
  },
};

export function summaryTopic(sourceIds) {
  return sourceIds.find((id) => Object.hasOwn(sections, id)) ?? null;
}

export function buildSummary(ids = []) {
  const topics = [...new Set(ids)].filter((id) => Object.hasOwn(sections, id)).slice(0, 3);
  const title = "Your Koru AI conversation summary";
  const intro = "Koru AI helps financial aid teams review, fix, and document their systems. We help you decide where AI can support the work and train your team to use it safely.";
  const approach = "Your team approves every system change. Koru is vendor-neutral and provides implementation guidance.";
  const next = topics.length ? sections[topics[0]].next : "Bring one process your team wants to improve. Barry Harris can help you decide where to start.";
  const cards = topics.length ? topics.map((id) => ({
    title: knowledge.sources[id].title, url: knowledge.sources[id].url, body: sections[id].body,
  })) : [{ title: "Explore Koru’s services", url: knowledge.sources.services.url, body: "Choose from the Aid Year Readiness Snapshot, Aid System Review and Fixes, AI Strategic Planning, and Training for Financial Aid Staff." }];
  const text = [
    title, intro, ...cards.map((card) => card.title + "\n" + card.body + "\n" + card.url),
    "How we work\n" + approach, "Your next step\n" + next,
    "Book an introductory call: " + knowledge.sources.booking.url,
    "Reply to this email or contact hello@thekoruproject.com.",
    "You requested this one-time email in the Koru website chat.",
  ].join("\n\n");

  const swatches = [
    ["#0F5B43", "#286B56", "#43806D", "#5F9485", "#7AA89B", "#96BCB1", "#B2D0C6"],
    ["#43806D", "#5F9485", "#7AA89B", "#96BCB1", "#B2D0C6", "#CBDDD4", "#DBE8DF"],
    ["#7AA89B", "#96BCB1", "#B2D0C6", "#CBDDD4", "#DBE8DF", "#E5EEE6", "#EEF4EE"],
  ];
  const motif = '<table role="presentation" aria-hidden="true" cellspacing="2" cellpadding="0" align="right">' +
    swatches.map((row) => "<tr>" + row.map((color) => `<td width="7" height="7" bgcolor="${color}" style="font-size:0;line-height:7px">&nbsp;</td>`).join("") + "</tr>").join("") + "</table>";
  const label = 'font:500 12px Geist Mono,Courier New,monospace;letter-spacing:.12em;text-transform:uppercase';
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title></head><body style="margin:0;background:${brand.mint};color:${brand.ink};font:400 16px/1.55 Geist,Arial,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:20px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#fff;border:1px solid #d9e7dd;border-radius:12px">
<tr><td bgcolor="#ffffff" style="padding:29px 26px"><img src="${site}/brand/koru-ai-lockup.png" width="146" alt="Koru AI" style="display:block;width:146px;max-width:100%;height:auto;border:0"></td></tr>
<tr><td bgcolor="${brand.mint}" style="padding:23px 26px 26px">${motif}<p style="margin:0 95px 6px 0;color:${brand.forest};${label}">Conversation summary</p>
<h1 style="clear:both;margin:6px 0 10px;font:700 30px/1.13 Geist,Arial,sans-serif;letter-spacing:-.03em">A starting point for your aid team</h1>
<p style="margin:0;color:${brand.moss}">${intro}</p></td></tr>
${cards.map((card) => `<tr><td style="padding:22px 26px 18px;border-bottom:1px solid #deebe2"><h2 style="margin:0 0 5px;font:700 20px/1.25 Geist,Arial,sans-serif;letter-spacing:-.03em"><a href="${card.url}" style="color:${brand.forest}">${card.title}</a></h2><p style="margin:0;color:${brand.moss}">${card.body}</p></td></tr>`).join("")}
<tr><td bgcolor="${brand.cream}" style="padding:20px 26px"><h2 style="margin:0 0 5px;font:700 20px/1.25 Geist,Arial,sans-serif">How we work</h2><p style="margin:0">${approach}</p></td></tr>
<tr><td bgcolor="${brand.night}" style="padding:23px 26px 28px;color:#fff"><h2 style="margin:0 0 5px;font:700 22px/1.25 Geist,Arial,sans-serif">Your next step</h2><p style="margin:0 0 17px;color:${brand.mint}">${next}</p>
<a href="${knowledge.sources.booking.url}" style="display:inline-block;padding:10px 16px;border:1px solid #91b7a7;border-radius:8px;background:${brand.forest};color:#fff;font-weight:700;text-decoration:none">Book an introductory call</a>
<p style="margin:16px 0 0">Or reply to this email.</p></td></tr>
<tr><td style="padding:18px 26px;color:${brand.moss};font-size:13px">Koru AI LLC<br>You requested this one-time email in the Koru website chat.<br><a href="${site}/privacy/" style="color:${brand.forest}">Privacy</a></td></tr>
</table></td></tr></table></body></html>`;
  return { title, text, html };
}
