import assert from "node:assert/strict";
import { test } from "node:test";
import { siteData } from "../src/data.mjs";
import { DEFAULT_LOCALE, setActiveLocale } from "../src/i18n/index.mjs";
import { videoDetailPage } from "../src/pages/video-detail.mjs";

// The fixture is listed in this test process only. No publisher request.
const youtubeId = "synthetic01";
const entry = {
  uploadDate: "2024-04-06",
  thumbnailUrl: "https://i.ytimg.com/vi/synthetic01/hqdefault.jpg",
};
const embedUrl = "https://www.youtube-nocookie.com/embed/synthetic01";
const record = {
  id: "publication-test", title: "A <session> </script>", date: "2024-04-05",
  youtubeId, youtubeUrl: "https://youtu.be/synthetic01",
};

function render(projected, listed = entry) {
  const videos = siteData.youtubePublication.videos;
  if (listed) videos[youtubeId] = listed;
  try {
    const html = videoDetailPage(projected);
    const scripts = [...html.matchAll(/<script type="application\/ld\+json">([^<]+)<\/script>/g)];
    assert.ok(scripts.length);
    return {
      html,
      frames: html.match(/<iframe\b[^>]*>/g) || [],
      opensFrames: html.includes("; frame-src https://www.youtube-nocookie.com;"),
      nodes: scripts.flatMap(([, data]) => JSON.parse(data)["@graph"] || [])
        .filter(node => node["@type"] === "VideoObject"),
    };
  } finally {
    delete videos[youtubeId];
  }
}

test("a listed video plays on its page and is described in both locales", () => {
  try {
    for (const locale of [DEFAULT_LOCALE, "es"]) {
      setActiveLocale(locale);
      const { frames, opensFrames, nodes } = render(record);
      assert.equal(frames.length, 1);
      assert.ok(frames[0].includes(`src="${embedUrl}"`));
      assert.ok(frames[0].includes("A &lt;session&gt;"));
      assert.ok(opensFrames);
      assert.equal(nodes.length, 1);
      const [node] = nodes;
      assert.equal(node.name, record.title);
      assert.equal(node.url, "https://activeinference.institute/video/publication-test/");
      assert.equal(node.sameAs, record.youtubeUrl);
      assert.equal(node.embedUrl, embedUrl);
      assert.equal(node.uploadDate, entry.uploadDate);
      assert.equal(node.thumbnailUrl, entry.thumbnailUrl);
      assert.ok(node.description.length);
    }
  } finally {
    setActiveLocale(DEFAULT_LOCALE);
  }
});

test("a video that is not listed, or whose link does not match, gets no player and no frame source", () => {
  for (const [projected, listed] of [
    [record, null],
    [{ ...record, youtubeId: "" }, entry],
    [{ ...record, youtubeId: "toString" }, entry],
    [{ ...record, youtubeUrl: "https://youtu.be/synthetic02" }, entry],
    [{ ...record, youtubeUrl: "https://www.youtube.com/watch?v=synthetic01&v=synthetic02" }, entry],
    [{ ...record, youtubeUrl: "https://www.youtube.com/watch?v=synthetic01&v=" }, entry],
    [{ ...record, youtubeUrl: "http://youtu.be/synthetic01" }, entry],
  ]) {
    const { frames, html, nodes } = render(projected, listed);
    assert.deepEqual([frames, nodes], [[], []]);
    assert.ok(!html.includes("frame-src"));
  }
});

test("a listed video without a title plays but claims no VideoObject", () => {
  const { frames, nodes } = render({ ...record, title: " ", series: "MorphStream" });
  assert.equal(frames.length, 1);
  assert.deepEqual(nodes, []);
});

test("Chinese watch links keep their URL and never display an unrestored translation mask", () => {
  try {
    setActiveLocale("zh");
    const { html } = render(record);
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
