import assert from "node:assert/strict";
import { test } from "node:test";
import { siteData } from "../src/data.mjs";
import { DEFAULT_LOCALE, setActiveLocale } from "../src/i18n/index.mjs";
import { videoDetailPage } from "../src/pages/video-detail.mjs";

// The fixture is registered in this test process only. No publisher request.
const youtubeId = "synthetic01";
const publication = {
  youtubeId,
  uploadDate: "2024-04-06T12:30:00+02:00",
  thumbnailUrl: "https://i.ytimg.com/vi/synthetic01/hqdefault.jpg",
};
const record = {
  id: "publication-test", title: "A <session> </script>", date: "2024-04-05",
  youtubeId, youtubeUrl: "https://youtu.be/synthetic01", youtubePublication: publication,
};

function render(projected, registry = projected) {
  const rows = siteData.instituteos.videos.videos;
  if (registry) rows.push(registry);
  try {
    const html = videoDetailPage(projected);
    assert.doesNotMatch(html, /<iframe\b/i);
    const scripts = [...html.matchAll(/<script type="application\/ld\+json">([^<]+)<\/script>/g)];
    assert.ok(scripts.length);
    return scripts.flatMap(([, data]) => JSON.parse(data)["@graph"] || [])
      .filter(node => node["@type"] === "VideoObject");
  } finally {
    if (registry) rows.pop();
  }
}

test("a reviewed video keeps its publication timestamp, title and external watch URL in both locales", () => {
  try {
    for (const locale of [DEFAULT_LOCALE, "es"]) {
      setActiveLocale(locale);
      const nodes = render(record);
      assert.equal(nodes.length, 1);
      const [node] = nodes;
      assert.equal(node.name, record.title);
      assert.equal(node.url, record.youtubeUrl);
      assert.equal(node.uploadDate, publication.uploadDate);
      assert.equal(node.thumbnailUrl, publication.thumbnailUrl);
      assert.ok(node.description.length);
      assert.ok(!("embedUrl" in node || "contentUrl" in node));
    }
  } finally {
    setActiveLocale(DEFAULT_LOCALE);
  }
});

test("neither an archive date nor a stale projection can establish publication", () => {
  assert.deepEqual(render(record, null), []);
  assert.deepEqual(render({ ...record, youtubePublication: undefined }, record), []);
  assert.deepEqual(render(record, { ...record, youtubePublication: undefined }), []);
  assert.deepEqual(render(record, { ...record, id: "elsewhere" }), []);
  assert.deepEqual(render(record, { ...record, youtubePublication: { ...publication, uploadDate: "2024-03-01T00:00:00Z" } }), []);
  assert.deepEqual(render({ ...record, youtubeUrl: "https://youtu.be/synthetic02" }), []);
  assert.deepEqual(render({ ...record, youtubeUrl: "https://www.youtube.com/watch?v=synthetic01&v=synthetic02" }), []);
  assert.deepEqual(render({ ...record, youtubeUrl: "https://www.youtube.com/watch?v=synthetic01&v=" }), []);
  assert.deepEqual(render({ ...record, youtubeUrl: "http://youtu.be/synthetic01" }), []);
  assert.deepEqual(render({ ...record, title: " " }), []);
});

test("incomplete or inconsistent pairs never appear in the graph", () => {
  for (const changes of [
    { uploadDate: record.date }, { uploadDate: "2024-04-06T14:30:00" },
    { uploadDate: "2024-02-30T12:30:00Z" }, { uploadDate: "2024-04-01T24:00:00Z" },
    { uploadDate: "2024-04-05T10:10:00+01:61" }, { thumbnailUrl: undefined },
    { thumbnailUrl: "https://i.ytimg.com/vi/synthetic02/default.jpg" },
    { thumbnailUrl: publication.thumbnailUrl + "?test=true" },
    { youtubeId: "synthetic02" }, { extra: "unreviewed" },
  ]) {
    assert.deepEqual(render({ ...record, youtubePublication: { ...publication, ...changes } }), []);
  }
});

test("Chinese watch links keep their URL and never display an unrestored translation mask", () => {
  try {
    setActiveLocale("zh");
    const html = videoDetailPage(record);
    const labels = [...html.matchAll(/<a [^>]*href="https:\/\/youtu\.be\/synthetic01"[^>]*>([^<]*)<\/a>/gu)];
    assert.equal(labels.length, 2);
    for (const [, label] of labels) {
      assert.ok(label.trim());
      assert.doesNotMatch(label, /\{[A-Za-z]\w*\}/u);
    }
  } finally {
    setActiveLocale(DEFAULT_LOCALE);
  }
});
