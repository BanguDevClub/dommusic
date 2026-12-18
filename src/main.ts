import "./ui/styles.css";
import { DomMusicApp } from "./ui/playerApp";

const root = document.querySelector<HTMLElement>("#app");
if (!root) {
  throw new Error("Root element #app not found");
}

new DomMusicApp(root);
