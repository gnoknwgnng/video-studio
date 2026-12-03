// Status of one video run, and the finished MP4 once it is released.
// PostCraft calls this (with the service token) to know when the video for an
// approved post is ready, so it can publish the post and the video together.
const { send, requireUserOrService, gh, OWNER, REPO } = require("../lib/core");

module.exports = async (req, res) => {
  if (req.method !== "GET") return send(res, 405, { error: "Use GET" });
  const user = requireUserOrService(req, res);
  if (!user) return;

  const url = new URL(req.url, "http://localhost");
  const runId = String(url.searchParams.get("run_id") || "");
  if (!/^\d{1,20}$/.test(runId)) return send(res, 400, { error: "run_id must be a number" });

  try {
    const run = await gh(`/repos/${OWNER}/${REPO}/actions/runs/${runId}`);
    const out = { ok: true, status: run.status, conclusion: run.conclusion || null, video: null };

    // The workflow tags each release "<video>-v<run_number>".
    if (run.status === "completed" && run.conclusion === "success") {
      const releases = await gh(`/repos/${OWNER}/${REPO}/releases?per_page=30`);
      const suffix = `-v${run.run_number}`;
      const release = (releases || []).find((r) => String(r.tag_name || "").endsWith(suffix));
      if (release) {
        const mp4s = (release.assets || []).filter((a) => /\.mp4$/i.test(a.name));
        const main = mp4s.find((a) => !/-(16x9|1x1|4x5)\.mp4$/i.test(a.name)) || mp4s[0];
        if (main) out.video = { url: main.browser_download_url, size: main.size, tag: release.tag_name };
      }
    }
    return send(res, 200, out);
  } catch (e) {
    return send(res, e.status === 404 ? 404 : 502, { error: e.message });
  }
};
