import { browser } from "wxt/browser";
import type { AddInput, AddedProblem, ApiResult, Lookup } from "./api";

/**
 * Mensajes al service worker. El content script no puede hablar con la API
 * (su origen es leetcode.com y el CORS de la app lo rechaza), así que todo pasa por aquí.
 */
export type Message =
  | { type: "lookup"; slug: string }
  | { type: "add"; input: AddInput }
  | { type: "checkToken"; token: string }
  | { type: "openOptions" };

interface Replies {
  lookup: ApiResult<Lookup>;
  add: ApiResult<AddedProblem>;
  checkToken: ApiResult<void>;
  openOptions: void;
}

export function send<M extends Message>(msg: M): Promise<Replies[M["type"]]> {
  return browser.runtime.sendMessage(msg);
}
