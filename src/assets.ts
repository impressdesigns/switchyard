/** The stylesheet and the browser scripts, each served as a file the browser keeps. */

import boardDrag from "./client/board-drag.js?raw";
import filter from "./client/filter.js?raw";
import itemEdit from "./client/item-edit.js?raw";
import mentions from "./client/mentions.js?raw";
import menus from "./client/menus.js?raw";
import preview from "./client/preview.js?raw";
import viewFields from "./client/view-fields.js?raw";
import { stylesheet as styles } from "./styles";

export interface Asset {
  /** Its address, which changes whenever its text does. */
  path: string;
  body: string;
  type: string;
}

const assets = new Map<string, Asset>();

/** A short mark of a text (FNV-1a), so a changed file gets a new address. */
function mark(text: string): string {
  let hash = 0x811c9dc5;
  for (let index = 0; index < text.length; index++) {
    hash = Math.imul(hash ^ text.charCodeAt(index), 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

function asset(name: string, extension: "css" | "js", body: string): Asset {
  const made = {
    path: `/assets/${name}.${mark(body)}.${extension}`,
    body,
    type: extension === "css" ? "text/css; charset=utf-8" : "text/javascript; charset=utf-8",
  };
  assets.set(made.path, made);
  return made;
}

/** The asset at an address, when there is one. */
export function assetAt(path: string): Asset | undefined {
  return assets.get(path);
}

export const stylesheet = asset("site", "css", styles);

/** The scripts in src/client. A page passes the ones it needs to Layout. */
export const scripts = {
  boardDrag: asset("board-drag", "js", boardDrag),
  filter: asset("filter", "js", filter),
  itemEdit: asset("item-edit", "js", itemEdit),
  mentions: asset("mentions", "js", mentions),
  menus: asset("menus", "js", menus),
  preview: asset("preview", "js", preview),
  viewFields: asset("view-fields", "js", viewFields),
};
