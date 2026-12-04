import { storage } from "wxt/utils/storage";

/** Token de emparejamiento con la app (Ajustes → Extensión del navegador). */
export const pairingToken = storage.defineItem<string>("local:pairingToken", { fallback: "" });
