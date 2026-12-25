import "@fontsource-variable/instrument-sans";
import { createRoot } from "react-dom/client";
import { start } from "./store";
import { App } from "./ui/App";
import "./style.css";

void start();
createRoot(document.getElementById("app")!).render(<App />);
