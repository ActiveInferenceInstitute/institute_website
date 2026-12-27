import { escapeHtml } from "../lib/text.mjs";
import { siteData } from "../data.mjs";

// The site's only embedded third party: YouTube's privacy-enhanced player, on the
// detail pages of videos that are public on YouTube. check_static_security.py
// refuses any other frame, and refuses this one on any other page.
export const PLAYER_ORIGIN = "https://www.youtube-nocookie.com";

/**
 * The published copy of a session's video, or null when the video is not listed as
 * public. The list records what the publisher's catalog says. Never derive a date
 * from the session, or an entry from the video ID alone.
 */
export function publishedVideo(record) {
  const id = record?.youtubeId;
  if (typeof id !== "string" || !Object.hasOwn(siteData.youtubePublication.videos, id)) return null;
  if (!matchesWatchUrl(record.youtubeUrl, id)) return null;
  return { ...siteData.youtubePublication.videos[id], embedUrl: `${PLAYER_ORIGIN}/embed/${id}` };
}

function matchesWatchUrl(value, id) {
  if (!URL.canParse(value)) return false;
  const url = new URL(value);
  if (url.protocol !== "https:" || url.username || url.password || url.port) return false;
  const route = url.pathname.replace(/\/$/, "");
  if (url.hostname === "youtu.be") return route === "/" + id;
  if (!["youtube.com", "www.youtube.com", "m.youtube.com"].includes(url.hostname)) return false;
  const videos = url.searchParams.getAll("v");
  if (route === "/watch") return videos.length === 1 && videos[0] === id;
  return ["live", "shorts", "embed"].some(kind => route === "/" + kind + "/" + id);
}

/** Mirror only videos with a public player and title on the canonical watch page. */
export function videoSitemapEntry(record, description) {
  const published = publishedVideo(record);
  const title = record?.title?.trim();
  if (!published || !title || !description?.trim()) return "";
  return `  <video:video>
    <video:thumbnail_loc>${escapeHtml(published.thumbnailUrl)}</video:thumbnail_loc>
    <video:title>${escapeHtml(title)}</video:title>
    <video:description>${escapeHtml(description)}</video:description>
    <video:player_loc>${escapeHtml(published.embedUrl)}</video:player_loc>
  </video:video>\n`;
}
